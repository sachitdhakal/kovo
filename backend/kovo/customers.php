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

// Store customers manage their profile through the storefront.
function storefront_customer($user) {
    return $user instanceof \WP_User && in_array('subscriber', $user->roles, true)
        && !user_can($user, 'edit_posts') && !user_can($user, 'manage_options');
}

add_filter('show_admin_bar', function ($show) {
    return storefront_customer(wp_get_current_user()) ? false : $show;
});
add_filter('login_redirect', function ($target, $requested, $user) {
    return storefront_customer($user) ? home_url('/#account') : $target;
}, 10, 3);
add_action('admin_init', function () {
    if (!wp_doing_ajax() && !wp_doing_cron() && storefront_customer(wp_get_current_user())) {
        wp_safe_redirect(home_url('/#account'));
        exit;
    }
});

function delivery_fields($input) {
    $fields = [];
    foreach (['name', 'phone', 'address', 'city'] as $field) {
        $raw = $input[$field] ?? '';
        $value = is_string($raw) ? sanitize_text_field($raw) : '';
        if ($value === '' || strlen($value) > 300) return problem('Please check your delivery details.');
        $fields[$field] = $value;
    }
    if (!preg_match('/^\+?[0-9]{7,15}$/D', str_replace(' ', '', $fields['phone']))) {
        return problem('Enter a valid phone number.');
    }
    return $fields;
}

// The first entry is always the default. Removing it promotes the next entry.
function address_book($request) {
    $user = get_current_user_id();
    $key = '_kovo_addresses';
    $previous = get_user_meta($user, $key, true);
    $book = $previous ?: ['revision' => 0, 'addresses' => []];
    if ($request->get_method() === 'GET') return private_response($book);

    $body = $request->get_json_params();
    if (($body['revision'] ?? null) !== $book['revision']) {
        return problem('Your addresses changed. Reload them before saving.', 409);
    }
    $list = $book['addresses'];
    $id = $body['id'] ?? '';
    $index = array_search($id, array_column($list, 'id'), true);
    $action = $body['action'] ?? '';
    if ($action !== 'add' && $index === false) return problem('Address unavailable.', 404);
    switch ($action) {
        case 'add':
        case 'edit':
            $entry = delivery_fields($body);
            if (is_wp_error($entry)) return $entry;
            $label = sanitize_text_field($body['label'] ?? '');
            if ($label === '' || mb_strlen($label) > 40) return problem('Enter a label of up to 40 characters.');
            $entry['label'] = $label;
            if ($action === 'add') {
                $entry['id'] = wp_generate_uuid4();
                $index = count($list);
            } else {
                $entry['id'] = $id;
            }
            $list[$index] = $entry;
            if (!empty($body['makeDefault'])) {
                unset($list[$index]);
                array_unshift($list, $entry);
            }
            break;
        case 'default':
            $entry = $list[$index];
            unset($list[$index]);
            array_unshift($list, $entry);
            break;
        case 'delete':
            unset($list[$index]);
            break;
        default:
            return problem('Invalid address operation.');
    }
    $book = ['revision' => $book['revision'] + 1, 'addresses' => array_values($list)];
    if (!update_user_meta($user, $key, wp_slash($book), $previous)) {
        return problem('Unable to save. Reload addresses and try again.', 409);
    }
    return private_response($book);
}

add_action('rest_api_init', function () {
    register_rest_route('kovo/v1', '/addresses', ['methods' => ['GET', 'POST'],
        'callback' => __NAMESPACE__ . '\address_book', 'permission_callback' => __NAMESPACE__ . '\customer_required']);
});
