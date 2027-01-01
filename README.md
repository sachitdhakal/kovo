# KOVO Footwear

React and TypeScript storefront with a headless WordPress plugin. WordPress manages products, the Media Library, delivery charges and cash-on-delivery orders. All amounts use whole Nepalese rupees.

## Deploy on a VPS

Use a Linux server with Docker Engine and the Docker Compose v2 plugin. Point a domain at the VPS and allow inbound TCP 80 and 443. Caddy serves the production build and manages HTTPS. Only Caddy publishes host ports. MariaDB and WordPress use the internal Compose network.

1. Copy the project to the VPS, including the backend folder, Compose file, lockfile and hidden Docker ignore file. Exclude local runtime files, test data and secrets.
2. From the project directory, create a private configuration file.

   ```sh
   umask 077
   cp -n .env.example .env
   chmod 600 .env
   ```

3. Fill in every field in `.env`. Use a bare hostname like `shop.example.com` for KOVO_DOMAIN, an administrator username and a working email. Generate three distinct passwords with `openssl rand -hex 32`. Keep the file private. These values initialize the database and administrator on first installation. Change existing WordPress credentials through the admin account settings.
4. Validate, build and start the stack.

   ```sh
   docker compose config --quiet
   docker compose up -d --build
   docker compose ps -a
   docker compose logs setup
   ```

   The setup container installs WordPress once and activates the KOVO plugin. It should exit with code 0 before Caddy starts. Check the public catalog at `https://YOUR_DOMAIN/api/kovo/catalog` and sign in at `https://YOUR_DOMAIN/wp-admin/admin.php?page=kovo`. A fresh deployment starts with an empty catalog. Publish a product for Men to populate the default collection.
5. Verify a test order on the deployed domain. Check the product, size, subtotal and delivery fee under Orders, then mark the test order Cancelled.

## Daily use

- **Categories** — Add or rename shoe categories in KOVO Store → Categories. Renaming preserves product assignments. Reassign published products and drafts before deleting an unused category. Storefront filters show categories with products in the selected collection.
- **Products** — Add a name, category, department, color, comma-separated available EU sizes and regular price. Enter a lower sale price to display the percentage discount. Clear the sale price to end the discount. Choose one or more photos together. The first becomes the cover. Mark new arrivals and select Publish on storefront when ready. Uncheck Publish to hide a product. Size availability is manual. Orders do not decrement a stock count.
- **Delivery** — Set the standard fee and free delivery threshold. Free delivery applies at or above the threshold after discounts. A zero fee makes every order eligible.
- **Orders** — Review cash-on-delivery requests, customer details and price snapshots. Update each order from Pending to Confirmed, Dispatched, Delivered or Cancelled. Online payment and outbound email services are outside this setup.
- **Access** — WordPress accounts with the manage_options capability can administer the store. Public requests can read published products and submit an order. Checkout checks the current product, size, unit price and shipping before writing the order. A unique request ID protects retries. Refresh the storefront to load catalog changes.

## Customer addresses and WhatsApp orders

Customers open **My account → My addresses** to add, edit, delete or label delivery addresses. The first entry is the default. Deleting the default promotes the next address. Checkout uses the default unless the customer selects another address. Guests can still enter delivery details without saving them.

In **KOVO Store → Delivery**, enter the receiving WhatsApp number with its country code. Leave it blank to disable notifications. With only a number configured, checkout offers a prepared WhatsApp message including product photo links. The customer taps Send in WhatsApp. Use a public business number for this option.

For automatic delivery, configure a WhatsApp Business Cloud API sender and a separate receiving number. Prepare an [approved media template](https://www.postman.com/meta/whatsapp-business-platform/request/2qbotrb/send-message-template-media) with an image header and six positional body parameters in this order.

1. Order reference
2. Product, ID, color, EU size, quantity and unit price
3. Recipient name
4. Phone
5. Labeled delivery address and city
6. Subtotal, delivery charge and total due on delivery

Define `KOVO_WA_PHONE_ID` (sender phone number ID), `KOVO_WA_TOKEN` (access token), `KOVO_WA_TEMPLATE` (approved name) and optionally `KOVO_WA_LANGUAGE` (defaults to `en_US`) in the server's private WordPress configuration. Keep credentials out of Git and frontend variables. Ensure WP-Cron runs and Meta can fetch public JPEGs under the uploads directory.

Each order line queues one message with a photo and the whole order total. Check **KOVO Store → Orders** for submission status. Acceptance by Meta does not confirm delivery. Failed sends leave the saved order intact. Changing or clearing the number stops pending messages to the previous number.

## Operations

Keep encrypted off-server backups of the database, uploads, configuration and plugin code. The following commands create local snapshots from the running services. Run during a quiet period and test restoration on a separate instance.

```sh
umask 077
mkdir -p backups
stamp=$(date +%Y%m%d-%H%M%S)
docker compose exec -T db sh -c 'mariadb-dump --single-transaction -u"$MARIADB_USER" -p"$MARIADB_PASSWORD" "$MARIADB_DATABASE"' > "backups/$stamp.sql"
docker compose exec -T wordpress tar -C /var/www/html -czf - wp-content/uploads > "backups/$stamp-uploads.tgz"
```

For updates, take backups, update the project files, then run `docker compose pull --ignore-buildable` and `docker compose up -d --build`. The named WordPress volume persists core files. Apply WordPress core updates in Dashboard → Updates. Keep the database and WordPress volumes when stopping the stack. The command `docker compose down -v` deletes them.

## Local development

Use Node.js 24 and npm. Run `npm ci` on a fresh checkout. Run `npm run dev` for the standalone demo, `npm test` for the Chrome storefront tests and `npm run build` for a type-checked production build. The demo uses sample products and preview checkout. The Docker build sets `VITE_KOVO_API=/api/kovo` and uses WordPress exclusively.

For local integration, activate the plugin in `backend/kovo` on a WordPress installation at `http://127.0.0.1:8097`. Set `VITE_KOVO_API=/api/kovo` in `.env.development.local`. Vite proxies these requests to WordPress. The original development Mac has a private local WordPress installation with SQLite and sample products under the ignored `.tools` directory. Run `.tools/start-local.sh` from the project root when the local services are stopped. The local login is kovo_local and its password is stored in `.tools/local-pass`. These local files are excluded from Git and the VPS build.

For the WordPress regression test, run `wp eval-file /absolute/path/to/backend/test-store.php` from the local WordPress root with the KOVO plugin active. It creates temporary test records and removes them afterward. It checks the published catalog, draft visibility, delivery fees, price changes, quantities, sizes and duplicate submissions.

## Automatic deployment on Hestia

For kovo.hashtagweb.com.np, push to main and check the Publish KOVO workflow in GitHub Actions. A successful run replaces the generated kovo-production branch. Never edit that branch manually. Keep secrets out of the public build.

The VPS checks for updates every minute. Compare the live /kovo-version.txt with the main commit SHA. WordPress manages the database, uploads, and plugin activation separately. The storefront calls /index.php?rest_route=/kovo/v1/catalog and the corresponding checkout route.

To roll back application code, revert the affected commit on main and push. This leaves database changes and uploaded media in place.
