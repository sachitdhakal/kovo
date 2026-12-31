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
    expect_kovo(rest_do_request('/kovo/v1/orders')->get_status() === 401, 'Guest could read orders.');
    require_once ABSPATH . 'wp-admin/includes/user.php';
    for ($i = 0; $i < 2; $i++) {
        $account = wp_insert_user(['user_login' => wp_generate_uuid4(), 'user_pass' => wp_generate_password(),
            'role' => 'subscriber', 'display_name' => 'Test Customer']);
        expect_kovo(!is_wp_error($account), 'Unable to create test customer.');
        $accounts[] = $account;
    }
    wp_set_current_user($accounts[0]);
    $body['requestId'] = $keys[1];
    $body['customer_id'] = $accounts[1];
    $placed = order_request($body)->get_data()['orderId'];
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
    WP_CLI::success('Catalog, checkout, pricing, delivery, order retry, account isolation, status, review and draft checks passed.');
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
