# Asaba Classic Supermarket

Official website, online shopping and digital business management platform for **Asaba Classic Supermarket**, Kyenjojo, Uganda — near Kampala Highway Roundabout.

Built as a zero-dependency Node.js application with server-rendered pages, a persistent data store shaped to a relational schema, a full shopping cart / checkout / order-tracking flow, customer accounts, and a protected administrator dashboard.

## Run locally

```bash
docker compose -f docker-compose.base44.yml up -d --build
```

Open http://localhost:3000. The app reads and writes its data in a Docker volume (`asaba_data`), so orders and edits survive restarts.

Without Docker (Node 20+):

```bash
DATA_DIR=.data PORT=3000 node server/index.js
```

## Administrator dashboard

- URL: `/admin`
- Default email: `admin@asabaclassic.local`
- Default password: `AsabaAdmin2025`

Override before first boot with `ADMIN_EMAIL` and `ADMIN_PASSWORD` environment variables. The seeded account is created on first start; change the password in production.

Roles are modelled (`super_admin`, `store_manager`, `inventory_manager`, `order_manager`, `customer_support`); the seeded account is a super administrator. Admin sessions are signed, HttpOnly cookies with a 12-hour lifetime, and every sensitive action is written to `audit_logs`.

## What is implemented

| Area | Status |
| --- | --- |
| Home, Shop, Categories, Product, Offers, About, Contact, Find Our Store | Server-rendered, responsive, SEO metadata |
| Cart, Checkout (3 steps), Order confirmation, Order tracking | Working, server-validated, real order records |
| Customer accounts (register, login, logout, order history) | Working, scrypt password hashing, signed sessions |
| Wishlist | Working (persisted in the browser) |
| Admin: overview stats, products CRUD, image upload, orders + status, customers, messages, store settings | Working |
| Contact form, newsletter | Stored server-side |
| Google Maps, directions | Embedded map + directions link (see note) |
| Payments | Configurable methods; no gateway credentials yet (see note) |

## Payments

Checkout supports **Mobile Money**, **card (arranged)** and **cash on delivery** selection. No payment gateway is connected, so no payment is ever marked successful by the frontend: orders are created with `paymentStatus: pending` and our team confirms payment out-of-band. To go live, connect a Uganda-compatible provider (for example a Mobile Money / card gateway) and add server-side webhook verification before setting `paymentStatus` to `paid`. Raw card data is never collected or stored by this site.

## Google Maps

The storefront embeds a Google Maps search for the business and offers a `Get Directions` link. The exact pin/Place ID is **not yet verified** — the map shows the Kyenjojo area around Kampala Highway Roundabout. Administrators can set `mapQuery`, `mapLat`, `mapLng` and `placeId` under **Store settings** once management confirms the precise location. The UI labels the pin as provisional until then.

## Data layer

`server/data.js` is a small JSON store (written to `DATA_DIR`) with the same shape as the documented relational model: `users`, `staff`, `categories`, `products`, `orders`, `order_items` (embedded in orders), `payments` (embedded), `discounts`, `reviews`, `messages`, `subscribers`, `settings`, `audit_logs`.

To move to PostgreSQL, replace the query helpers in `server/data.js` with SQL equivalents — routes and pages do not change. Suggested tables: `users`, `customer_profiles`, `staff_roles`, `permissions`, `products`, `categories`, `product_images`, `product_variants`, `inventory`, `inventory_movements`, `carts`, `cart_items`, `wishlists`, `wishlist_items`, `orders`, `order_items`, `payments`, `addresses`, `delivery_assignments`, `discounts`, `discount_usage`, `reviews`, `notifications`, `newsletter_subscribers`, `contact_messages`, `store_settings`, `audit_logs`.

## Security

- Passwords hashed with scrypt and per-user salt.
- Signed HttpOnly session cookies (customer and staff separated).
- Server-side validation of checkout items, quantities, prices, discounts and stock.
- Role-checked admin API; customers cannot reach admin routes.
- Rate limiting on login, registration, contact and checkout.
- Output escaping across rendered pages; body size limits; upload MIME/size checks.
- Audit log for staff actions and order changes.

Set `SESSION_SECRET` in production. Serve behind HTTPS so cookies are protected in transit.

## SEO & accessibility

Canonical URLs, meta/Open Graph tags, `sitemap.xml`, `robots.txt`, product structured data, lazy-loaded images, semantic landmarks, skip link, visible focus rings, 48px touch targets, reduced-motion support, and AA/AAA-contrast colour tokens.

## Business information

Telephone **+256 772 998386** · Kyenjojo, near Kampala Highway Roundabout · Open 24 hours (subject to confirmation by management) · 4.8/5 from 4 Google reviews (as supplied).

Product prices, stock levels and delivery charges are editable placeholders managed in the dashboard — confirm them with management before launch.
