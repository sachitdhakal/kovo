<?php
namespace Kovo;
defined('ABSPATH') || exit;

add_action('admin_menu', function () {
    $hook = add_menu_page('KOVO Store', 'KOVO Store', 'manage_options', 'kovo', __NAMESPACE__ . '\\panel', 'dashicons-store', 3);
    add_action("load-$hook", function () {
        wp_enqueue_style('kovo', plugins_url('admin.css', __FILE__));
        if (isset($_GET['edit'])) {
            wp_enqueue_media();
            wp_enqueue_script('kovo', plugins_url('media.js', __FILE__), ['media-editor'], false, true);
        }
    });
});

function url($tab = 'products', $extra = []) {
    return add_query_arg(['page' => 'kovo', 'tab' => $tab] + $extra, admin_url('admin.php'));
}

function fields($operation, $id = 0) {
    wp_nonce_field("kovo_$operation" . "_$id");
    echo '<input type="hidden" name="action" value="kovo_save">';
    echo '<input type="hidden" name="operation" value="' . esc_attr($operation) . '">';
    echo '<input type="hidden" name="id" value="' . (int) $id . '">';
}

function invalid($message) {
    wp_die(esc_html($message), 'KOVO Store', ['response' => 400, 'back_link' => true]);
}

function amount($raw, $min = 0) {
    $value = filter_var($raw, FILTER_VALIDATE_INT, ['options' => ['min_range' => $min, 'max_range' => 10000000]]);
    if ($value === false) invalid('Enter a valid whole NPR amount up to 10,000,000.');
    return $value;
}

function save_product($id, $input) {
    if ($id && get_post_type($id) !== 'kovo_shoe') invalid('Unknown product.');
    $name = sanitize_text_field($input['name'] ?? '');
    $color = sanitize_text_field($input['color'] ?? '');
    $category = $input['category'] ?? '';
    $audience = array_values(array_intersect(AUDIENCES, (array) ($input['audience'] ?? [])));
    if (!$name || !$color || !$audience || !is_string($category) || !isset(categories()[$category])) {
        invalid('Enter a name, color, category and at least one collection.');
    }
    $regular = amount($input['regular'] ?? null, 1);
    $price = ($input['sale'] ?? '') === '' ? $regular : amount($input['sale'], 1);
    if (($input['sale'] ?? '') !== '' && $price >= $regular) invalid('The sale price must be lower than the regular price.');
    $sizes = [];
    foreach (explode(',', $input['sizes'] ?? '') as $size) {
        $size = trim($size);
        if (!ctype_digit($size) || $size < 15 || $size > 55) invalid('Enter EU sizes from 15 to 55 separated by commas.');
        $sizes[(int) $size] = (int) $size;
    }
    sort($sizes);
    $media = array_values(array_unique(array_map('absint', explode(',', $input['media'] ?? ''))));
    foreach ($media as $attachment) {
        if (!wp_attachment_is_image($attachment) || !current_user_can('read_post', $attachment)) invalid('Choose product photos from the Media Library.');
    }
    $data = compact('color', 'category', 'audience', 'price', 'sizes', 'media');
    if ($price < $regular) $data['originalPrice'] = $regular;
    $data['isNew'] = isset($input['new']);
    $data['description'] = sanitize_textarea_field($input['description'] ?? '');
    $result = wp_insert_post(wp_slash(['ID' => $id, 'post_title' => $name, 'post_type' => 'kovo_shoe',
        'post_status' => isset($input['publish']) ? 'publish' : 'draft', 'meta_input' => ['_kovo' => $data]]), true);
    if (is_wp_error($result)) invalid($result->get_error_message());
}

add_action('admin_post_kovo_save', function () {
    global $wpdb;
    if (!current_user_can('manage_options')) wp_die('Forbidden', '', ['response' => 403]);
    $input = wp_unslash($_POST);
    $id = absint($input['id'] ?? 0);
    $operation = sanitize_key($input['operation'] ?? '');
    check_admin_referer("kovo_$operation" . "_$id");
    $tab = 'products';
    switch ($operation) {
        case 'category':
            $tab = 'categories';
            save_category($input);
            break;
        case 'product':
            save_product($id, $input);
            break;
        case 'trash':
            if (get_post_type($id) !== 'kovo_shoe' || !wp_trash_post($id)) invalid('Unable to trash product.');
            break;
        case 'delivery':
            $tab = 'delivery';
            $number = preg_replace('/[ ()-]/', '', $input['whatsapp'] ?? '');
            if ($number !== '' && !preg_match('/^\+?[1-9][0-9]{6,14}$/D', $number)) invalid('Enter a WhatsApp number including country code.');
            update_option('kovo_delivery', ['deliveryFee' => amount($input['fee']), 'freeDelivery' => amount($input['threshold'], 1)]);
            update_option('kovo_whatsapp', ltrim($number, '+'));
            break;
        case 'link_customer':
            $tab = 'orders';
            $account = get_user_by('id', absint($input['customer_id'] ?? 0));
            if (!$account || !isset($input['verified'])) invalid('Verify the customer and enter a valid WordPress user ID.');
            $linked = $wpdb->update(orders_table(), ['customer_id' => $account->ID], ['id' => $id, 'customer_id' => 0]);
            if ($linked !== 1) invalid('Unable to link this order. Check whether it already belongs to an account.');
            break;
        case 'remove_review':
            $tab = 'reviews';
            if (!$wpdb->delete(reviews_table(), ['id' => $id])) invalid('Could not delete this review.');
            break;
        case 'status':
            $tab = 'orders';
            $status = $input['status'] ?? '';
            if (!in_array($status, STATUSES, true)) invalid('Invalid order status.');
            if (false === $wpdb->update(orders_table(), ['status' => $status], ['id' => $id])) invalid('Could not update order.');
            break;
        default:
            invalid('Unknown operation.');
    }
    wp_safe_redirect(url($tab, ['saved' => 1]));
    exit;
});

function money($value) {
    return 'NPR ' . number_format($value);
}

function panel() {
    if (!current_user_can('manage_options')) return;
    $tab = sanitize_key($_GET['tab'] ?? 'products');
    ?>
    <div class="wrap kovo">
        <h1>KOVO Store</h1>
        <div class="kovo-tabs">
            <?php foreach (['products', 'categories', 'orders', 'reviews', 'delivery'] as $page): ?>
                <a class="<?= $tab === $page ? 'active' : '' ?>" href="<?= esc_url(url($page)) ?>"><?= esc_html(ucfirst($page)) ?></a>
            <?php endforeach ?>
        </div>
        <?php
        if (isset($_GET['saved'])) echo '<div class="notice notice-success is-dismissible"><p>Changes saved.</p></div>';
        if ($tab === 'categories') category_editor();
        elseif ($tab === 'orders') orders();
        elseif ($tab === 'reviews') manage_reviews();
        elseif ($tab === 'delivery') settings();
        elseif (isset($_GET['edit'])) editor(absint($_GET['edit']));
        else listing();
        ?>
    </div>
    <?php
}

function category_counts() {
    $counts = [];
    foreach (shoes(['publish', 'draft']) as $post) {
        $key = get_post_meta($post->ID, '_kovo', true)['category'] ?? '';
        $counts[$key] = ($counts[$key] ?? 0) + 1;
    }
    return $counts;
}

function save_category($input) {
    $list = categories();
    $key = $input['key'] ?? '';
    if (!is_string($key) || ($key !== '' && !isset($list[$key]))) invalid('Category no longer exists.');
    if (isset($input['remove'])) {
        if (!$key || count($list) <= 1) invalid('Keep at least one category.');
        if (!empty(category_counts()[$key])) invalid('Reassign products in this category first.');
        unset($list[$key]);
    } else {
        $name = trim(sanitize_text_field($input['name'] ?? ''));
        if ($name === '' || mb_strlen($name) > 48) invalid('Enter a category name up to 48 characters.');
        if (mb_strtolower($name) === 'all shoes') invalid('All Shoes is reserved for the full collection.');
        foreach ($list as $other => $label) {
            if ($other !== $key && mb_strtolower($label) === mb_strtolower($name)) invalid('Category already exists.');
        }
        $list[$key !== '' ? $key : wp_generate_uuid4()] = $name;
    }
    if ($list !== categories() && !update_option('kovo_categories', $list)) invalid('Unable to save categories.');
}

function category_editor() {
    $counts = category_counts();
    $list = categories();
    ?>
    <h2>Categories</h2>
    <div class="kovo-box">
        <form class="kovo-row" method="post" action="<?= esc_url(admin_url('admin-post.php')) ?>">
            <?php fields('category') ?>
            <input class="grow" name="name" required maxlength="48" aria-label="New category name" placeholder="New category name">
            <button class="button button-primary">Add category</button>
        </form>
        <p>Reassign products, including drafts, before deleting a category.</p>
        <?php foreach ($list as $key => $label):
            $count = $counts[$key] ?? 0; ?>
            <form class="kovo-row" method="post" action="<?= esc_url(admin_url('admin-post.php')) ?>">
                <?php fields('category') ?>
                <input type="hidden" name="key" value="<?= esc_attr($key) ?>">
                <input class="grow" name="name" required maxlength="48" aria-label="Rename <?= esc_attr($label) ?>" value="<?= esc_attr($label) ?>">
                <span><?= $count ?> <?= $count === 1 ? 'product' : 'products' ?></span>
                <button class="button">Rename</button>
                <button class="button" name="remove" value="1" formnovalidate <?php disabled($count > 0 || count($list) <= 1) ?>
                    onclick="return confirm('Delete this category?')">Delete</button>
            </form>
        <?php endforeach ?>
    </div>
    <?php
}

function listing() {
    $rows = shoes(['publish', 'draft']);
    ?>
    <div class="kovo-row"><h2>Products (<?= count($rows) ?>)</h2>
        <a class="button button-primary" href="<?= esc_url(url('products', ['edit' => 0])) ?>">Add product</a>
    </div>
    <div class="kovo-box">
    <?php if (!$rows) echo '<p>Add your first product to get started.</p>';
    foreach ($rows as $row):
        $shoe = product($row); ?>
        <div class="kovo-row">
            <?php if ($shoe): ?><img width="82" src="<?= esc_url($shoe['image']) ?>" alt=""><?php endif ?>
            <div class="grow"><b><?= esc_html($row->post_title) ?></b><br>
                <?= $shoe ? esc_html($shoe['category'] . ' · ' . $shoe['color'] . ' · EU ' . implode(', ', $shoe['sizes'])) : 'Missing image · hidden' ?>
            </div>
            <div><?php if (isset($shoe['originalPrice'])): ?><del><?= money($shoe['originalPrice']) ?></del><br><?php endif ?>
                <?= $shoe ? money($shoe['price']) : '' ?></div>
            <span><?= $row->post_status === 'publish' ? 'Published' : 'Draft' ?></span>
            <a class="button" href="<?= esc_url(url('products', ['edit' => $row->ID])) ?>">Edit</a>
            <form method="post" action="<?= esc_url(admin_url('admin-post.php')) ?>" onsubmit="return confirm('Move this product to trash?')">
                <?php fields('trash', $row->ID) ?><button class="button-link-delete">Trash</button>
            </form>
        </div>
    <?php endforeach ?>
    </div>
    <?php
}

function editor($id) {
    if ($id && get_post_type($id) !== 'kovo_shoe') invalid('Unknown product.');
    $p = $id ? get_post_meta($id, '_kovo', true) : [];
    $media = $p['media'] ?? [];
    ?>
    <form class="kovo-box kovo-form" action="<?= esc_url(admin_url('admin-post.php')) ?>" method="post">
        <?php fields('product', $id) ?>
        <h2><?= $id ? 'Edit product' : 'Add product' ?></h2>
        <label>Product name<input required name="name" value="<?= esc_attr($id ? get_post($id)->post_title : '') ?>"></label>
        <label>Color<input required name="color" value="<?= esc_attr($p['color'] ?? '') ?>"></label>
        <label>Category<select name="category">
            <?php foreach (categories() as $key => $category): ?><option value="<?= esc_attr($key) ?>" <?php selected($p['category'] ?? '', $key) ?>><?= esc_html($category) ?></option><?php endforeach ?>
        </select></label>
        <fieldset><legend>Collections</legend>
            <?php foreach (AUDIENCES as $a): ?>
            <label><input type="checkbox" name="audience[]" value="<?= esc_attr($a) ?>" <?php checked(in_array($a, $p['audience'] ?? [], true)) ?>><?= esc_html($a) ?></label>
            <?php endforeach ?>
        </fieldset>
        <label>Regular price (NPR)<input type="number" required min="1" name="regular" value="<?= esc_attr($p['originalPrice'] ?? $p['price'] ?? '') ?>"></label>
        <label>Sale price (NPR)<input type="number" min="1" name="sale" placeholder="Leave blank for full price" value="<?= isset($p['originalPrice']) ? (int) $p['price'] : '' ?>"></label>
        <label class="wide">Available EU sizes<input required name="sizes" placeholder="39, 40, 41, 42" value="<?= esc_attr(implode(', ', $p['sizes'] ?? [])) ?>"></label>
        <label class="wide">Description<textarea rows="3" name="description"><?= esc_textarea($p['description'] ?? '') ?></textarea></label>
        <div class="wide">
            <b>Product photos</b> · The first image is the cover.
            <input type="hidden" name="media" value="<?= esc_attr(implode(',', $media)) ?>">
            <div id="kovo-photos"><?php foreach ($media as $attachment): ?>
                <img width="100" src="<?= esc_url(wp_get_attachment_image_url($attachment, 'thumbnail')) ?>" alt="">
            <?php endforeach ?></div>
            <button type="button" id="kovo-select" class="button">Choose photos</button>
        </div>
        <label><input type="checkbox" name="new" <?php checked(!empty($p['isNew'])) ?>>New arrival</label>
        <label><input type="checkbox" name="publish" <?php checked($id && get_post_status($id) === 'publish') ?>>Publish on storefront</label>
        <div class="wide"><button class="button button-primary">Save product</button></div>
    </form>
    <?php
}

function settings() {
    $rates = delivery(); ?>
    <form class="kovo-box kovo-form" action="<?= esc_url(admin_url('admin-post.php')) ?>" method="post">
        <?php fields('delivery') ?>
        <h2>Delivery charges</h2>
        <label>Standard delivery (NPR)<input type="number" min="0" name="fee" required value="<?= (int) $rates['deliveryFee'] ?>"></label>
        <label>Free delivery from (NPR)<input type="number" min="1" name="threshold" required value="<?= (int) $rates['freeDelivery'] ?>"></label>
        <label class="wide">WhatsApp order number (include country code)
            <input type="tel" name="whatsapp" placeholder="+977…" value="<?= esc_attr(get_option('kovo_whatsapp', '')) ?>">
        </label>
        <p class="wide">Leave blank to disable. <?= whatsapp_ready() ? 'Automatic photo notifications configured.' : 'Customers can send a prepared order with photo links. Automatic photo messages require WhatsApp Cloud API setup.' ?></p>
        <div class="wide"><button class="button button-primary">Save delivery</button></div>
    </form>
    <?php
}

function orders() {
    global $wpdb;
    $page = max(1, absint($_GET['paged'] ?? 1));
    $table = orders_table();
    $rows = $wpdb->get_results($wpdb->prepare("SELECT * FROM $table ORDER BY id DESC LIMIT 21 OFFSET %d", ($page - 1) * 20));
    echo '<h2>Cash on delivery</h2>';
    if (!$rows) echo '<p>No orders here yet.</p>';
    foreach (array_slice($rows, 0, 20) as $row):
        $data = json_decode($row->details, true);
        $customer = $data['customer']; ?>
        <div class="kovo-box">
            <div class="kovo-row">
                <strong>#<?= (int) $row->id ?></strong>
                <span class="grow"><?= esc_html(get_date_from_gmt($row->created)) ?></span>
                <form action="<?= esc_url(admin_url('admin-post.php')) ?>" method="post">
                    <?php fields('status', $row->id) ?>
                    <select name="status" aria-label="Order status">
                    <?php foreach (STATUSES as $status): ?><option <?php selected($status, $row->status) ?>><?= esc_html($status) ?></option><?php endforeach ?>
                    </select>
                    <button class="button">Update</button>
                </form>
            </div>
            <p><?= esc_html(implode(' · ', $customer)) ?></p>
            <?php if (isset($data['whatsapp'])): ?>
                <p>WhatsApp · <?= esc_html($data['whatsapp']['manual'] ? 'Customer sharing enabled' : implode(' · ', $data['whatsapp']['states'])) ?></p>
            <?php endif ?>
            <?php if ($row->customer_id): ?>
                <p>Customer account #<?= (int) $row->customer_id ?></p>
            <?php else: ?>
                <details>
                    <summary>Link guest order to an account</summary>
                    <form method="post" action="<?= esc_url(admin_url('admin-post.php')) ?>">
                        <?php fields('link_customer', $row->id) ?>
                        <label>WordPress user ID <input name="customer_id" type="number" min="1" required></label>
                        <label><input type="checkbox" name="verified" required>I verified this customer owns the order</label>
                        <button class="button">Link account</button>
                    </form>
                </details>
            <?php endif ?>
            <?php foreach ($data['items'] as $item): ?>
                <p><?= esc_html($item['quantity'] . ' × ' . $item['name'] . ' · ' . $item['color'] . ' · EU ' . $item['size'] . ' · ' . money($item['price']) . ' each') ?></p>
            <?php endforeach ?>
            Delivery <?= money($data['shipping']) ?> · <strong>Total <?= money($data['total']) ?></strong>
        </div>
    <?php endforeach;
    if ($page > 1) echo '<a class="button" href="' . esc_url(url('orders', ['paged' => $page - 1])) . '">Newer</a> ';
    if (count($rows) > 20) echo '<a class="button" href="' . esc_url(url('orders', ['paged' => $page + 1])) . '">Older</a>';
}

function manage_reviews() {
    global $wpdb;
    $table = reviews_table();
    $reviews = $wpdb->get_results("SELECT * FROM $table ORDER BY id DESC");
    echo '<h2>Product reviews</h2>';
    if (!$reviews) echo '<p>No reviews yet.</p>';
    foreach ($reviews as $review): ?>
        <div class="kovo-box">
            <strong><?= esc_html(get_the_title($review->product_id)) ?> · <?= (int) $review->rating ?>/5</strong>
            <p>Customer #<?= (int) $review->customer_id ?> · <?= esc_html(get_date_from_gmt($review->created)) ?></p>
            <p><?= esc_html($review->review_text) ?></p>
            <form action="<?= esc_url(admin_url('admin-post.php')) ?>" method="post" onsubmit="return confirm('Delete this review?')">
                <?php fields('remove_review', $review->id) ?>
                <button class="button-link-delete">Delete review</button>
            </form>
        </div>
    <?php endforeach;
}
