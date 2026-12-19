# Asaba Classic Supermarket

Official website, online shopping and business management platform for **Asaba Classic Supermarket**, Kyenjojo, Uganda — near Kampala Highway Roundabout.

A zero-dependency Node.js application: server-rendered storefront, persistent
data store shaped to a relational schema, shopping cart, checkout, order
tracking, customer accounts and a role-based administrator dashboard.

## Run locally

```bash
docker compose -f docker-compose.base44.yml up -d --build
```

Open http://localhost:3000. Data lives in the `asaba_data` volume, so orders and
dashboard edits survive restarts.

Without Docker (Node 20+):

```bash
DATA_DIR=.data PORT=3000 node server/index.js
```

Environment variables are documented in [`.env.example`](.env.example).

## Administrator dashboard

- URL: `/admin`
- Seeded super administrator: `admin@asabaclassic.local` / `AsabaAdmin2025`
  (override with `ADMIN_EMAIL` / `ADMIN_PASSWORD` **before the first boot**, then
  change the password in **Team**).
- Roles enforced on the server: super administrator, store manager, inventory
  manager, order manager, customer support.
- See [`docs/ADMIN-GUIDE.md`](docs/ADMIN-GUIDE.md) for every workflow.

## What is implemented

| Area | Status |
| --- | --- |
| Home, Shop, Categories, Product, Offers, About, Contact, Find Our Store, FAQs, Delivery, Privacy, Terms | Server-rendered, responsive, SEO metadata |
| Homepage product tabs (Featured / Best Sellers / New Arrivals / Special Offers) | Working, database-driven |
| Product search, filters (category, brand, price, stock), sorting, pagination | Working, URL-driven |
| Cart drawer + cart page, stock-aware quantities, promo codes | Working, reconciled against live stock |
| Checkout (3 steps), server re-pricing, stock guards, order confirmation, tracking | Working, real order records |
| Customer accounts: register, login, logout, profile, password change, addresses, order history, wishlist | Working, scrypt hashing, signed sessions |
| Password reset | Staff-issued one-time link (no mail provider connected) |
| Reviews | Customer submissions with staff moderation and verified-purchase labels |
| Admin: overview (7/30/90 days), products CRUD + images, categories, inventory + movement log, orders + status history + invoice, promotions, customers, reviews, messages, team, store settings | Working, permission-checked |
| Contact form, newsletter | Stored server-side, visible in the dashboard |
| Google Maps, directions | Embedded map + directions link; exact pin **not verified** (see below) |
| Payments | Method selection + recorded attempts; **no gateway connected** (see below) |

## Payments

Checkout supports **Mobile Money**, **card (arranged)** and **cash on delivery**.
No gateway is connected: orders are created with `paymentStatus: pending`, and a
pending payment attempt is recorded. Nothing in the browser can mark an order
paid — only staff, or a verified gateway callback once one is implemented.

To go live, connect a Uganda-compatible provider (Mobile Money + card), add its
credentials as environment variables, verify signed webhooks server-side and set
`paymentStatus` only from that verified callback. Raw card data must never reach
this application.

## Google Maps

The storefront embeds a Google Maps search for the business and offers a
`Get Directions` link. The exact premises pin/Place ID is **not verified** — the
map shows the Kyenjojo area around Kampala Highway Roundabout and the page says
so. Once management confirms the location, set `mapQuery`, `mapLat`, `mapLng`,
`placeId` and tick “location verified” in **Store settings**; the provisional
notice disappears.

## Data layer

Production uses PostgreSQL 17 through `server/postgres.js`. The HTTP server
loads a request-scoped snapshot asynchronously from the `app_state` row. Mutating
requests lock that row with `SELECT ... FOR UPDATE`; the updated snapshot and its
relational projection (categories, products, customers, staff, orders, order items,
payments and inventory movements) commit in one transaction before the response
is sent. This prevents lost updates and concurrent checkout overselling.

The compatibility layer keeps existing domain functions working against a
request-local snapshot. It serializes writes globally and refreshes the relational
projection per mutation. This is a conservative initial production design for
modest traffic, not a high-throughput normalized repository. Before scaling, move
to fine-grained asynchronous repositories and product-row inventory locks.

Without `DATABASE_URL`, local development uses the JSON adapter. In production,
startup fails closed unless `DATABASE_URL` is configured. On an empty database,
the existing `DATA_DIR/db.json` snapshot bootstraps PostgreSQL; once
`app_state` exists, PostgreSQL is authoritative. See
[`db/README.md`](db/README.md) and [the deployment runbook](docs/DEPLOYMENT.md).

## Security

- Passwords hashed with scrypt and per-user salt.
- Signed HttpOnly `SameSite=Lax` session cookies (customer and staff separated).
- Server-side validation of checkout items, quantities, prices, discounts, stock
  and contact details.
- Role-based authorisation on every admin endpoint, plus audit logging.
- Rate limiting on login, registration, contact, checkout, reviews and resets.
- Output escaping across rendered pages; body-size limits; upload MIME/size checks.
- No secrets in the repository. Set `SESSION_SECRET` in production and serve
  behind HTTPS.

Known gaps: no CSRF token (mitigated by `SameSite=Lax`), no CSP header, and
in-process rate limiting. See [`docs/AUDIT.md`](docs/AUDIT.md).

## SEO & accessibility

Canonical URLs, meta/Open Graph tags, `sitemap.xml`, `robots.txt`, product
structured data (aggregate rating only when real reviews exist), lazy-loaded
images, semantic landmarks, skip link, visible focus rings, keyboard-operable
tabs, 48px touch targets, reduced-motion support, and AA/AAA-contrast tokens.

## Documentation

- [`docs/AUDIT.md`](docs/AUDIT.md) — audit, fixes, remaining integrations
- [`docs/ADMIN-GUIDE.md`](docs/ADMIN-GUIDE.md) — roles and dashboard workflows
- [`docs/API.md`](docs/API.md) — HTTP API reference
- [`docs/TESTING.md`](docs/TESTING.md) — what was tested and how

## Business information

Telephone **+256 772 998386** · Kyenjojo, near Kampala Highway Roundabout ·
Opening hours and prices are editable placeholders managed in the dashboard —
confirm them with management before launch.
