<?php
namespace Kovo;
defined('ABSPATH') || exit;

function reviews_table() {
    global $wpdb;
    return $wpdb->prefix . 'kovo_reviews';
}

function private_response($data) {
    $response = new \WP_REST_Response($data);
    $response->header('Cache-Control', 'private, no-store');
    return $response;
}

// Before the browser has a REST nonce, accept only same-origin JSON posts.
function storefront_origin($request) {
    $origin = get_http_origin();
    $home = wp_parse_url(home_url());
    $allowed = [$home['scheme'] . '://' . $home['host'] . (isset($home['port']) ? ':' . $home['port'] : '')];
    if ($home['host'] === '127.0.0.1') $allowed[] = 'http://127.0.0.1:5173';
    if (!$request->is_json_content_type() || !in_array($origin, $allowed, true)) {
        return problem('Open your account from the store.', 403);
    }
    return true;
}

function session_info() {
    // WordPress clears the current REST user on requests without an X-WP-Nonce.
    $id = wp_validate_auth_cookie('', 'logged_in');
    if (!$id) return private_response(['customer' => null]);
    $user = wp_set_current_user($id);
    return private_response(['customer' => [
        'name' => $user->display_name, 'email' => $user->user_email, 'nonce' => wp_create_nonce('wp_rest'),
    ]]);
}

function authenticate_customer($request) {
    $data = $request->get_json_params();
    $email = $data['email'] ?? '';
    $password = $data['password'] ?? '';
    if (!is_string($email) || !is_email($email) || !is_string($password) || !$password || strlen($password) > 4096) {
        return problem('Enter your email address and password.');
    }
    $limit = 'kovo_auth_' . md5($_SERVER['REMOTE_ADDR'] ?? '');
    $attempts = (int) get_transient($limit);
    if ($attempts >= 15) return problem('Too many attempts. Try again in 10 minutes.', 429);
    set_transient($limit, $attempts + 1, 10 * MINUTE_IN_SECONDS);

    $register = $request->get_route() === '/kovo/v1/register';
    if ($register) {
        $name = sanitize_text_field($data['name'] ?? '');
        if (!$name || mb_strlen($name) > 60 || mb_strlen($password) < 10 || trim($password) !== $password) {
            return problem('Enter a name and at least 10 password characters without surrounding spaces.');
        }
        $id = wp_insert_user(['user_login' => 'kovo_' . wp_generate_uuid4(), 'role' => 'subscriber',
            'user_email' => $email, 'user_pass' => $password, 'display_name' => $name]);
        if (is_wp_error($id)) return problem('Unable to create this account. Try signing in instead.', 409);
    }
    $user = wp_signon(['user_login' => $email, 'user_password' => $password, 'remember' => false], is_ssl());
    if (is_wp_error($user)) return problem('Check your email and password and try again.', 401);
    if (!$register) delete_transient($limit);
    return private_response(['success' => true]);
}

function customer_required() {
    return is_user_logged_in() ? true : problem('Please sign in again.', 401);
}

function customer_orders() {
    global $wpdb;
    $table = orders_table();
    $rows = $wpdb->get_results($wpdb->prepare(
        "SELECT id, created, status, details FROM $table WHERE customer_id = %d ORDER BY id DESC",
        get_current_user_id()
    ));
    if ($wpdb->last_error) return problem('Unable to load orders.', 503);
    $orders = [];
    foreach ($rows as $row) {
        $details = json_decode($row->details, true);
        $orders[] = [
            'id' => (int) $row->id, 'date' => mysql_to_rfc3339($row->created) . 'Z',
            'status' => $row->status, 'items' => array_values($details['items']),
            'shipping' => $details['shipping'], 'total' => $details['total'],
        ];
    }
    return private_response($orders);
}

function product_reviews($request) {
    global $wpdb;
    $id = (int) $request->get_url_params()['product'];
    $post = $id ? get_post($id) : null;
    if (!$post || $post->post_type !== 'kovo_shoe' || $post->post_status !== 'publish') {
        return problem('Product unavailable.', 404);
    }
    $table = reviews_table();
    if ($request->get_method() === 'POST') {
        $data = $request->get_json_params();
        $rating = $data['rating'] ?? null;
        $text = sanitize_textarea_field($data['text'] ?? '');
        if (!is_int($rating) || $rating < 1 || $rating > 5 || !$text || mb_strlen($text) > 1000) {
            return problem('Select 1–5 stars and write a review of up to 1,000 characters.');
        }
        $saved = $wpdb->replace($table, [
            'customer_id' => get_current_user_id(), 'product_id' => $id,
            'rating' => $rating, 'review_text' => $text, 'created' => current_time('mysql', true),
        ]);
        if (!$saved) return problem('Could not save your review.', 503);
    }
    $rows = $wpdb->get_results($wpdb->prepare(
        "SELECT r.rating, r.review_text, r.created, r.customer_id, u.display_name
         FROM $table r JOIN {$wpdb->users} u ON u.ID = r.customer_id
         WHERE r.product_id = %d ORDER BY r.id DESC", $id
    ));
    $reviews = [];
    foreach ($rows as $row) {
        $name = explode(' ', trim($row->display_name))[0];
        $reviews[] = [
            'name' => str_contains($name, '@') ? 'Customer' : $name,
            'rating' => (int) $row->rating, 'text' => $row->review_text,
            'date' => mysql_to_rfc3339($row->created) . 'Z',
            'mine' => (int) $row->customer_id === get_current_user_id(),
        ];
    }
    return private_response($reviews);
}

add_action('rest_api_init', function () {
    $origin = __NAMESPACE__ . '\storefront_origin';
    $auth = __NAMESPACE__ . '\customer_required';
    register_rest_route('kovo/v1', '/session', ['methods' => 'POST',
        'callback' => __NAMESPACE__ . '\session_info', 'permission_callback' => $origin]);
    foreach (['login', 'register'] as $route) {
        register_rest_route('kovo/v1', '/' . $route, ['methods' => 'POST',
            'callback' => __NAMESPACE__ . '\authenticate_customer', 'permission_callback' => $origin]);
    }
    register_rest_route('kovo/v1', '/logout', ['methods' => 'POST', 'permission_callback' => $auth,
        'callback' => function () {
            wp_logout();
            return private_response(['success' => true]);
        }]);
    register_rest_route('kovo/v1', '/orders', ['methods' => 'GET',
        'callback' => __NAMESPACE__ . '\customer_orders', 'permission_callback' => $auth]);
    register_rest_route('kovo/v1', '/reviews/(?P<product>\d+)', [
        ['methods' => 'GET', 'callback' => __NAMESPACE__ . '\product_reviews', 'permission_callback' => '__return_true'],
        ['methods' => 'POST', 'callback' => __NAMESPACE__ . '\product_reviews', 'permission_callback' => $auth],
    ]);
});
