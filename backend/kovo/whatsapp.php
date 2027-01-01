<?php
namespace Kovo;
defined('ABSPATH') || exit;

// Set the live store's initial recipient once. Later admin changes, including disabling, persist.
add_action('plugins_loaded', function () {
    if (wp_parse_url(home_url(), PHP_URL_HOST) !== 'kovo.hashtagweb.com.np' || get_option('kovo_wa_initialized')) return;
    update_option('kovo_whatsapp', '9779811830921');
    if (get_option('kovo_whatsapp') === '9779811830921') update_option('kovo_wa_initialized', 1);
});

function whatsapp_ready() {
    return defined('KOVO_WA_TOKEN') && KOVO_WA_TOKEN && defined('KOVO_WA_PHONE_ID')
        && ctype_digit((string) KOVO_WA_PHONE_ID) && defined('KOVO_WA_TEMPLATE') && KOVO_WA_TEMPLATE;
}

function order_text($id, $data, $item) {
    $customer = $data['customer'];
    $label = isset($customer['label']) ? $customer['label'] . ': ' : '';
    return [
        "KOVO #$id",
        "{$item['name']} (#{$item['id']}, {$item['color']}, EU {$item['size']}) × {$item['quantity']} at NPR {$item['price']} each",
        $customer['name'], $customer['phone'], $label . $customer['address'] . ', ' . $customer['city'],
        "Subtotal NPR {$data['subtotal']} + delivery NPR {$data['shipping']} = NPR {$data['total']} cash on delivery",
    ];
}

function whatsapp_link($id, $data) {
    $customer = $data['customer'];
    $money = static fn($amount) => 'NPR ' . number_format($amount);
    $lines = ["*KOVO | Order #$id*", '', '*Order items*'];
    $photos = [];
    foreach (array_values($data['items']) as $index => $item) {
        $number = $index + 1;
        $lines[] = "*{$number}. {$item['name']}*";
        $lines[] = "Product ID: {$item['id']}";
        $lines[] = "Size: EU {$item['size']} · Color: {$item['color']}";
        $lines[] = "Quantity: {$item['quantity']} × " . $money($item['price']);
        $lines[] = 'Item total: ' . $money($item['quantity'] * $item['price']);
        $lines[] = '';
        $photos[] = "{$number}. {$item['name']}\n{$item['image']}";
    }

    $lines[] = '*Customer & delivery*';
    $lines[] = 'Name: ' . $customer['name'];
    $lines[] = 'Phone: ' . $customer['phone'];
    $label = isset($customer['label']) ? ' (' . $customer['label'] . ')' : '';
    $lines[] = "Address{$label}: {$customer['address']}, {$customer['city']}";
    $lines[] = '';
    $lines[] = '*Payment summary*';
    $lines[] = 'Subtotal: ' . $money($data['subtotal']);
    $lines[] = 'Delivery: ' . ($data['shipping'] ? $money($data['shipping']) : 'Free');
    $lines[] = '*Total: ' . $money($data['total']) . '*';
    $lines[] = 'Payment: Cash on delivery';
    $lines[] = '';
    $lines[] = '*Product photos*';
    $text = implode("\n", $lines) . "\n" . implode("\n\n", $photos);
    return 'https://wa.me/' . $data['whatsapp']['to'] . '?text=' . rawurlencode($text);
}

// The storefront uses WebP. Generate a JPEG for the template image header.
function whatsapp_photo($attachment) {
    $path = wp_get_original_image_path($attachment);
    if (!$path || !is_file($path)) return false;
    $uploads = wp_upload_dir();
    $file = '/kovo-photos/' . $attachment . '-' . filemtime($path) . '.jpg';
    $target = $uploads['basedir'] . $file;
    if (!is_file($target)) {
        $editor = wp_get_image_editor($path);
        if (is_wp_error($editor) || !wp_mkdir_p(dirname($target))) return false;
        $size = $editor->get_size();
        if (max($size) > 1000) $editor->resize(1000, 1000, false);
        add_filter('image_editor_output_format', '__return_empty_array', 99);
        try {
            $saved = $editor->save($target, 'image/jpeg');
        } finally {
            remove_filter('image_editor_output_format', '__return_empty_array', 99);
        }
        if (is_wp_error($saved) || !is_file($target)) return false;
    }
    return $uploads['baseurl'] . $file;
}

function notify_whatsapp($id, $sku) {
    // Claim the item before sending so overlapping cron runs cannot duplicate it.
    $data = update_whatsapp_state($id, $sku, 'Sending');
    if (!$data) return;
    $wa = $data['whatsapp'];
    $item = $data['items'][$sku];
    $sent = false;
    if (whatsapp_ready() && get_option('kovo_whatsapp') === $wa['to'] && ($photo = whatsapp_photo($item['attachment']))) {
        $params = array_map(static fn($text) => ['type' => 'text', 'text' => preg_replace('/\s+/u', ' ', $text)],
            order_text($id, $data, $item));
        $result = wp_remote_post('https://graph.facebook.com/v24.0/' . KOVO_WA_PHONE_ID . '/messages', [
            'timeout' => 12, 'redirection' => 0,
            'headers' => ['Authorization' => 'Bearer ' . KOVO_WA_TOKEN, 'Content-Type' => 'application/json'],
            'body' => wp_json_encode(['messaging_product' => 'whatsapp', 'to' => $wa['to'], 'type' => 'template',
                'template' => ['name' => KOVO_WA_TEMPLATE, 'language' => ['code' => defined('KOVO_WA_LANGUAGE') ? KOVO_WA_LANGUAGE : 'en_US'],
                    'components' => [
                        ['type' => 'header', 'parameters' => [['type' => 'image', 'image' => ['link' => $photo]]]],
                        ['type' => 'body', 'parameters' => $params],
                    ]]]),
        ]);
        $sent = !is_wp_error($result) && wp_remote_retrieve_response_code($result) === 200
            && !empty(json_decode(wp_remote_retrieve_body($result), true)['messages'][0]['id']);
    }
    update_whatsapp_state($id, $sku, $sent ? 'Accepted by Meta' : 'Failed', 'Sending');
}
add_action('kovo_whatsapp_order', __NAMESPACE__ . '\notify_whatsapp', 10, 2);

function update_whatsapp_state($id, $sku, $state, $expected = 'Queued') {
    global $wpdb;
    $table = orders_table();
    do {
        $raw = $wpdb->get_var($wpdb->prepare("SELECT details FROM $table WHERE id = %d", $id));
        $data = json_decode($raw ?: '{}', true);
        if (($data['whatsapp']['states'][$sku] ?? '') !== $expected) return false;
        $data['whatsapp']['states'][$sku] = $state;
        $changed = $wpdb->update($table, ['details' => wp_json_encode($data)], ['id' => $id, 'details' => $raw]);
    } while ($changed === 0);
    return $changed ? $data : false;
}
