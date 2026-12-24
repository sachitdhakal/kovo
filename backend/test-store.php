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

global $wpdb;
$shoe_id = 0;
$attachment = 0;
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
    wp_update_post(['ID' => $shoe_id, 'post_status' => 'draft']);
    $body['requestId'] = $keys[1];
    expect_kovo(order_request($body)->get_status() === 409, 'Draft product accepted.');
    $catalog = rest_do_request('/kovo/v1/catalog')->get_data();
    expect_kovo(!in_array($shoe_id, array_column($catalog['products'], 'id'), true), 'Draft product visible.');
    WP_CLI::success('Catalog, checkout, pricing, delivery, order retry and draft checks passed.');
} finally {
    foreach ($keys as $key) $wpdb->delete(Kovo\orders_table(), ['request_id' => $key]);
    if ($shoe_id) wp_delete_post($shoe_id, true);
    if ($attachment) wp_delete_attachment($attachment, true);
}
