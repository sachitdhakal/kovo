<?php
/**
 * Plugin Name: KOVO Store
 * Description: Footwear catalog, delivery settings and cash-on-delivery orders for KOVO.
 * Version: 1.0.0
 * Requires PHP: 8.2
 */
namespace Kovo;
defined('ABSPATH') || exit;

const DEFAULT_CATEGORIES = ['Sneakers', 'Running', 'Casual', 'Formal', 'Boots', 'Sandals'];
const AUDIENCES = ['Men', 'Women', 'Kids'];
const STATUSES = ['Pending', 'Confirmed', 'Dispatched', 'Delivered', 'Cancelled'];

// Let WordPress keep the source for edits and serve WebP for the full image and thumbnails.
add_filter('image_editor_output_format', function ($formats, $filename, $mime) {
    if (in_array($mime, ['image/jpeg', 'image/png'], true)
        && wp_image_editor_supports(['mime_type' => 'image/webp'])) {
        $formats[$mime] = 'image/webp';
    }
    return $formats;
}, 10, 3);

add_action('init', function () {
    register_post_type('kovo_shoe', ['public' => false, 'supports' => ['title']]);
});

function orders_table() {
    global $wpdb;
    return $wpdb->prefix . 'kovo_orders';
}

require_once __DIR__ . '/customers.php';

function install_store_tables() {
    global $wpdb;
    require_once ABSPATH . 'wp-admin/includes/upgrade.php';
    $table = orders_table();
    dbDelta("CREATE TABLE $table (
        id bigint unsigned NOT NULL AUTO_INCREMENT,
        request_id varchar(36) NOT NULL,
        fingerprint char(64) NOT NULL,
        customer_id bigint unsigned NOT NULL DEFAULT 0,
        created datetime NOT NULL,
        status varchar(20) NOT NULL,
        details longtext NOT NULL,
        PRIMARY KEY  (id),
        KEY customer_id (customer_id),
        UNIQUE KEY request_id (request_id)
    ) " . $wpdb->get_charset_collate() . ';');
    $reviews = reviews_table();
    dbDelta("CREATE TABLE $reviews (
        id bigint unsigned NOT NULL AUTO_INCREMENT,
        product_id bigint unsigned NOT NULL,
        customer_id bigint unsigned NOT NULL,
        rating tinyint unsigned NOT NULL,
        review_text text NOT NULL,
        created datetime NOT NULL,
        PRIMARY KEY  (id),
        UNIQUE KEY product_customer (product_id,customer_id)
    ) " . $wpdb->get_charset_collate() . ';');
    if ($wpdb->query("SELECT customer_id FROM $table LIMIT 1") !== false &&
        $wpdb->query("SELECT id FROM $reviews LIMIT 1") !== false) {
        update_option('kovo_schema_version', 2);
    }
}

register_activation_hook(__FILE__, __NAMESPACE__ . '\install_store_tables');
add_action('plugins_loaded', function () {
    // Production updates replace the active plugin without an activation event.
    if ((int) get_option('kovo_schema_version') < 2) install_store_tables();
});

// Original names double as stable keys for products saved before category management.
function categories() {
    return get_option('kovo_categories', array_combine(DEFAULT_CATEGORIES, DEFAULT_CATEGORIES));
}

function delivery() {
    return get_option('kovo_delivery', ['deliveryFee' => 150, 'freeDelivery' => 5000]);
}

function product($post) {
    $data = get_post_meta($post->ID, '_kovo', true);
    if (!$data) return null;
    $images = [];
    foreach ($data['media'] as $id) {
        $url = wp_get_attachment_image_url($id, 'large');
        if ($url) $images[] = $url;
    }
    if (!$images) return null;
    unset($data['media']);
    $data['category'] = categories()[$data['category']] ?? $data['category'];
    return $data + ['id' => $post->ID, 'name' => $post->post_title, 'image' => $images[0], 'images' => $images];
}

function shoes($status = 'publish') {
    return get_posts(['post_type' => 'kovo_shoe', 'post_status' => $status,
        'numberposts' => -1, 'orderby' => 'ID', 'order' => 'DESC']);
}

function catalog() {
    $products = array_values(array_filter(array_map(__NAMESPACE__ . '\product', shoes())));
    $response = new \WP_REST_Response(delivery() + ['products' => $products, 'categories' => array_values(categories())]);
    $response->header('Cache-Control', 'no-store');
    return $response;
}

function problem($message, $status = 400) {
    return new \WP_Error('kovo_error', $message, ['status' => $status]);
}

function receipt($row, $fingerprint) {
    if (!$row) return problem('Unable to save your order. Please retry.', 503);
    if (!hash_equals($row->fingerprint, $fingerprint)) {
        return problem('This order reference is already used. Please review your bag.', 409);
    }
    return ['orderId' => (int) $row->id];
}

function checkout($request) {
    global $wpdb;
    $body = $request->get_json_params();
    $key = $body['requestId'] ?? '';
    $lines = $body['items'] ?? [];
    if (!is_string($key) || !wp_is_uuid($key, 4) || !is_array($lines) ||
        !array_is_list($lines) || !$lines || count($lines) > 50) {
        return problem('Check your bag. An order can contain up to 50 different items.');
    }
    $customer = [];
    foreach (['name', 'phone', 'address', 'city'] as $field) {
        $raw = $body[$field] ?? '';
        $value = is_string($raw) ? sanitize_text_field($raw) : '';
        if ($value === '' || strlen($value) > 300) return problem('Please check your delivery details.');
        $customer[$field] = $value;
    }
    if (!preg_match('/^\+?[0-9]{7,15}$/D', str_replace(' ', '', $customer['phone']))) {
        return problem('Enter a valid phone number.');
    }
    $table = orders_table();
    $lookup = $wpdb->prepare("SELECT id, fingerprint FROM $table WHERE request_id = %s", $key);
    $fingerprint = hash('sha256', wp_json_encode($body));
    $previous = $wpdb->get_row($lookup);
    if ($previous) return receipt($previous, $fingerprint);

    $items = [];
    $subtotal = 0;
    foreach ($lines as $line) {
        foreach (['id', 'size', 'quantity', 'price'] as $field) {
            if (!is_int($line[$field] ?? null) || $line[$field] < 1) return problem('Invalid bag item.');
        }
        $sku = $line['id'] . '-' . $line['size'];
        if ($line['quantity'] > 20 || isset($items[$sku])) return problem('Maximum 20 pairs per size.');
        $post = get_post($line['id']);
        $shoe = $post && $post->post_type === 'kovo_shoe' && $post->post_status === 'publish'
            ? product($post) : null;
        if (!$shoe || !in_array($line['size'], $shoe['sizes'], true) || $line['price'] !== $shoe['price']) {
            return problem('Availability or pricing changed. Refresh the store and review your bag.', 409);
        }
        $items[$sku] = ['id' => $shoe['id'], 'name' => $shoe['name'], 'color' => $shoe['color'],
            'price' => $shoe['price'], 'size' => $line['size'], 'quantity' => $line['quantity']];
        $subtotal += $shoe['price'] * $line['quantity'];
    }
    $rates = delivery();
    $shipping = $subtotal >= $rates['freeDelivery'] ? 0 : $rates['deliveryFee'];
    if (($body['shipping'] ?? null) !== $shipping) return problem('Delivery changed. Refresh the store.', 409);
    $details = compact('customer', 'items', 'subtotal', 'shipping') + ['total' => $subtotal + $shipping];
    $wpdb->insert($table, ['customer_id' => get_current_user_id(), 'request_id' => $key, 'fingerprint' => $fingerprint,
        'created' => current_time('mysql', true), 'status' => 'Pending', 'details' => wp_json_encode($details)]);
    return receipt($wpdb->get_row($lookup), $fingerprint);
}

add_action('rest_api_init', function () {
    foreach (['catalog' => 'GET', 'checkout' => 'POST'] as $route => $method) {
        register_rest_route('kovo/v1', '/' . $route, ['methods' => $method,
            'callback' => __NAMESPACE__ . '\\' . $route, 'permission_callback' => '__return_true']);
    }
});

if (is_admin()) require_once __DIR__ . '/admin.php';

// Hestia forwards missing storefront URLs to WordPress.
add_action('template_redirect', function () {
    if (!is_404() || !is_readable(ABSPATH . 'index.html')) return;
    status_header(404);
    nocache_headers();
    readfile(ABSPATH . 'index.html');
    exit;
}, 1);
