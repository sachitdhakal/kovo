<?php
// Run through WP-CLI on a disposable local WordPress installation with KOVO active.
if (!defined('WP_CLI') || !WP_CLI) exit;
if (!in_array(wp_parse_url(home_url(), PHP_URL_HOST), ['localhost', '127.0.0.1'], true)) {
    WP_CLI::error('Use a local test installation.');
}

function expect_kovo($condition, $message) {
    if (!$condition) throw new RuntimeException($message);
}

function order_request($body) {
    $request = new WP_REST_Request('POST', '/kovo/v1/checkout');
    $request->set_header('Content-Type', 'application/json');
    $request->set_body(wp_json_encode($body));
    return rest_do_request($request);
}

function address_request($payload) {
    $request = new WP_REST_Request('POST', '/kovo/v1/addresses');
    $request->set_header('Content-Type', 'application/json');
    $request->set_body(wp_json_encode($payload));
    return rest_do_request($request);
}

// Never contact a real WhatsApp destination from this test.
add_filter('pre_option_kovo_whatsapp', static fn() => '15550100000');
$messages = [];
add_filter('pre_http_request', function ($response, $args, $url) use (&$messages) {
    if (wp_parse_url($url, PHP_URL_HOST) !== 'graph.facebook.com') return $response;
    $messages[] = json_decode($args['body'], true);
    return ['response' => ['code' => 200], 'body' => '{"messages":[{"id":"test-id"}]}'];
}, 10, 3);

global $wpdb;
$shoe_id = 0;
$attachment = 0;
$accounts = [];
$keys = [wp_generate_uuid4(), wp_generate_uuid4()];
wp_set_current_user(0);
try {
    require_once ABSPATH . 'wp-admin/includes/file.php';
    require_once ABSPATH . 'wp-admin/includes/media.php';
    require_once ABSPATH . 'wp-admin/includes/image.php';
    $temp = wp_tempnam('test.png');
    copy(ABSPATH . 'wp-includes/images/w-logo-blue.png', $temp);
    $upload = media_handle_sideload(['tmp_name' => $temp, 'name' => 'test.png'], 0);
    if (is_wp_error($upload)) throw new RuntimeException($upload->get_error_message());
    $attachment = $upload;
    $shoe_id = wp_insert_post([
        'post_title' => 'Test shoe', 'post_type' => 'kovo_shoe', 'post_status' => 'publish',
        'meta_input' => ['_kovo' => [
            'category' => 'Casual', 'color' => 'Olive', 'audience' => ['Women'],
            'sizes' => [36, 38], 'price' => 3200, 'originalPrice' => 4000,
            'description' => 'Example', 'media' => [$attachment],
        ]],
    ]);
    expect_kovo($shoe_id > 0, 'Could not create test product.');
    $catalog = rest_do_request('/kovo/v1/catalog')->get_data();
    $products = array_column($catalog['products'], null, 'id');
    expect_kovo(isset($products[$shoe_id]) && $products[$shoe_id]['price'] === 3200, 'Sale price missing.');
    $body = [
        'name' => 'Local test', 'phone' => '9800000000', 'city' => 'Kathmandu', 'address' => 'Sample street',
        'requestId' => $keys[0], 'shipping' => 3200 >= $catalog['freeDelivery'] ? 0 : $catalog['deliveryFee'],
        'items' => [['id' => $shoe_id, 'size' => 36, 'quantity' => 1, 'price' => 3200]],
    ];
    foreach (['price' => 1, 'size' => 37, 'quantity' => -1] as $field => $value) {
        $bad = $body;
        $bad['items'][0][$field] = $value;
        expect_kovo(order_request($bad)->get_status() >= 400, 'Invalid ' . $field . ' accepted.');
    }
    $bad = $body;
    $bad['shipping']++;
    expect_kovo(order_request($bad)->get_status() === 409, 'Changed delivery fee accepted.');
    $result = order_request($body);
    expect_kovo($result->get_status() === 200, 'Order failed.');
    $id = $result->get_data()['orderId'];
    expect_kovo(order_request($body)->get_data()['orderId'] === $id, 'A retry made a duplicate order.');
    $body['name'] = 'Another customer';
    expect_kovo(order_request($body)->get_status() === 409, 'Request ID reused with different details.');
    $table = Kovo\orders_table();
    $details = json_decode($wpdb->get_var($wpdb->prepare("SELECT details FROM $table WHERE id = %d", $id)), true);
    expect_kovo($details['total'] === 3200 + $body['shipping'], 'Wrong stored total.');
    expect_kovo(rest_do_request('/kovo/v1/addresses')->get_status() === 401, 'Guest could read addresses.');
    expect_kovo(rest_do_request('/kovo/v1/orders')->get_status() === 401, 'Guest could read orders.');
    require_once ABSPATH . 'wp-admin/includes/user.php';
    for ($i = 0; $i < 2; $i++) {
        $account = wp_insert_user(['user_login' => wp_generate_uuid4(), 'user_pass' => wp_generate_password(),
            'role' => 'subscriber', 'display_name' => 'Test Customer']);
        expect_kovo(!is_wp_error($account), 'Unable to create test customer.');
        $accounts[] = $account;
    }
    wp_set_current_user($accounts[0]);
    expect_kovo(Kovo\storefront_customer(wp_get_current_user()), 'Customer dashboard redirect missing.');
    $home = ['action' => 'add', 'revision' => 0, 'label' => 'Home'] + $body;
    $first = address_request($home)->get_data()['addresses'][0];
    expect_kovo(address_request($home)->get_status() === 409, 'Stale address overwritten.');
    $work = ['label' => 'Work', 'revision' => 1, 'makeDefault' => true] + $home;
    $second = address_request($work)->get_data()['addresses'][0];
    expect_kovo($second['label'] === 'Work', 'New default not selected.');
    $edit = ['action' => 'edit', 'revision' => 2, 'id' => $first['id'], 'label' => 'House'] + $home;
    expect_kovo(address_request($edit)->get_data()['addresses'][1]['label'] === 'House', 'Edit failed.');
    $select = ['action' => 'default', 'revision' => 3, 'id' => $first['id']];
    expect_kovo(address_request($select)->get_data()['addresses'][0]['id'] === $first['id'], 'Default failed.');
    $remove = ['action' => 'delete', 'revision' => 4] + $select;
    expect_kovo(address_request($remove)->get_data()['addresses'] === [$second], 'Default not replaced.');

    if (!Kovo\whatsapp_ready()) {
        $link = rawurldecode($result->get_data()['whatsappUrl'] ?? '');
        expect_kovo(str_contains($link, '15550100000') && str_contains($link, $products[$shoe_id]['image']), 'Photo link missing.');
        $sample = $details;
        $sample['items'] = array_values($sample['items']);
        $sample['items'][] = ['quantity' => 2, 'size' => 38] + $sample['items'][0];
        $sample['customer']['label'] = 'Home';
        $sample['subtotal'] = $sample['total'] = 9600;
        $sample['shipping'] = 0;
        $message = rawurldecode(Kovo\whatsapp_link($id, $sample));
        foreach (["*Order items*\n*1. Test shoe*", "\n\n*2. Test shoe*", "Quantity: 2 × NPR 3,200\nItem total: NPR 6,400",
            "Address (Home): Sample street, Kathmandu", "Delivery: Free\n*Total: NPR 9,600*",
            "*Product photos*\n1. Test shoe\n", "\n\n2. Test shoe\n"] as $section) {
            expect_kovo(str_contains($message, $section), 'Missing WhatsApp section ' . $section);
        }
    }
    if (!defined('KOVO_WA_PHONE_ID')) define('KOVO_WA_PHONE_ID', '123456');
    if (!defined('KOVO_WA_TEMPLATE')) define('KOVO_WA_TEMPLATE', 'test_order');
    if (!defined('KOVO_WA_TOKEN')) define('KOVO_WA_TOKEN', 'mock');
    $body['requestId'] = $keys[1];
    $body['customer_id'] = $accounts[1];
    $placed = order_request($body)->get_data()['orderId'];
    $args = [$placed, $shoe_id . '-36'];
    expect_kovo((bool) wp_next_scheduled('kovo_whatsapp_order', $args), 'WhatsApp notification missing.');
    wp_clear_scheduled_hook('kovo_whatsapp_order', $args);
    do_action('kovo_whatsapp_order', ...$args);
    do_action('kovo_whatsapp_order', ...$args);
    expect_kovo(count($messages) === 1 && $messages[0]['to'] === '15550100000', 'Wrong notification count or destination.');
    [$header, $content] = $messages[0]['template']['components'];
    $photo = $header['parameters'][0]['image']['link'];
    $path = str_replace(wp_upload_dir()['baseurl'], wp_upload_dir()['basedir'], $photo);
    expect_kovo(wp_get_image_mime($path) === 'image/jpeg', 'WhatsApp JPEG missing.');
    wp_delete_file($path);
    $fields = array_column($content['parameters'], 'text');
    expect_kovo(str_contains($fields[1], 'Test shoe') && $fields[3] === $body['phone']
        && str_contains($fields[5], (string) $details['total']), 'Incomplete order notification.');
    $wpdb->update($table, ['status' => 'Dispatched'], ['id' => $placed]);
    $history = rest_do_request('/kovo/v1/orders')->get_data();
    expect_kovo(count($history) === 1 && $history[0]['id'] === $placed &&
        $history[0]['status'] === 'Dispatched', 'Wrong owner or status.');
    $route = '/kovo/v1/reviews/' . $shoe_id;
    $review = new WP_REST_Request('POST', $route);
    $review->set_header('Content-Type', 'application/json');
    foreach ([6, 3, 5] as $rating) {
        $review->set_body(wp_json_encode(['rating' => $rating, 'text' => 'Comfortable']));
        $result = rest_do_request($review);
        expect_kovo($result->get_status() === ($rating === 6 ? 400 : 200), 'Review validation failed.');
    }
    wp_set_current_user($accounts[1]);
    expect_kovo(rest_do_request('/kovo/v1/addresses')->get_data()['addresses'] === [], 'Address data leaked.');
    expect_kovo(rest_do_request('/kovo/v1/orders')->get_data() === [], 'Another account could read orders.');
    $reviews = rest_do_request($route)->get_data();
    expect_kovo(count($reviews) === 1 && !$reviews[0]['mine'] && $reviews[0]['rating'] === 5, 'Review update failed.');
    wp_set_current_user(0);
    expect_kovo(rest_do_request($review)->get_status() === 401, 'Guest could submit reviews.');
    wp_update_post(['ID' => $shoe_id, 'post_status' => 'draft']);
    $keys[] = wp_generate_uuid4();
    $body['requestId'] = end($keys);
    expect_kovo(order_request($body)->get_status() === 409, 'Draft product accepted.');
    $catalog = rest_do_request('/kovo/v1/catalog')->get_data();
    expect_kovo(!in_array($shoe_id, array_column($catalog['products'], 'id'), true), 'Draft product visible.');
    WP_CLI::success('Addresses, WhatsApp, catalog, checkout, pricing, delivery, order retry, account isolation, status, review and draft checks passed.');
} finally {
    wp_set_current_user(0);
    foreach ($accounts as $account) {
        $wpdb->delete(Kovo\reviews_table(), ['customer_id' => $account]);
        wp_delete_user($account);
    }
    foreach ($keys as $key) $wpdb->delete(Kovo\orders_table(), ['request_id' => $key]);
    if ($shoe_id) wp_delete_post($shoe_id, true);
    if ($attachment) wp_delete_attachment($attachment, true);
}
