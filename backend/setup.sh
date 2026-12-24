#!/bin/sh
set -eu

if ! wp core is-installed; then
  wp core install --url="https://$KOVO_DOMAIN" --title=KOVO \
    --admin_user="$KOVO_ADMIN" --admin_email="$KOVO_EMAIL" \
    --admin_password="$KOVO_ADMIN_PASSWORD" --skip-email
fi
wp plugin activate kovo
wp plugin is-active kovo
wp eval 'global $wpdb; if ($wpdb->query("SELECT id FROM " . Kovo\orders_table() . " LIMIT 1") === false) WP_CLI::error("KOVO orders table unavailable");'
wp eval 'if (rest_do_request("/kovo/v1/catalog")->get_status() !== 200) WP_CLI::error("KOVO catalog unavailable");'
