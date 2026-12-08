# Administrator guide

The dashboard lives at `/admin`. It is server-rendered and talks to the JSON API
under `/api/admin/*`; every call is checked for a valid staff session **and** a
role permission on the server.

## First sign-in

The super administrator is created on first boot, only while no staff account
exists:

- Email: `ADMIN_EMAIL` (default `admin@asabaclassic.local`)
- Password: `ADMIN_PASSWORD` (default `AsabaAdmin2025`)

Set both variables before the first start in production, then sign in and change
the password under **Team → Reset password**. The default credentials exist only
so a fresh install is usable; they must not survive go-live.

## Roles

| Role | Can use |
| --- | --- |
| Super Administrator | everything, including Team and Store settings |
| Store Manager | products, categories, inventory, orders, promotions, customers, reviews, messages, settings |
| Inventory Manager | products, categories, inventory |
| Order Manager | orders, customers, messages |
| Customer Support | orders, customers, messages, reviews |

The navigation hides what a role cannot use, and the API returns `403` even if a
request is sent by hand.

## Daily workflows

**Products** — add/edit name, category, brand, SKU, price, previous price, stock,
image (upload or library path), description, featured/best-seller/published.
Deleting a product that appears in an open order is refused; unpublish it instead.

**Categories** — create, rename, describe, image, display order, show/hide.
A category with products cannot be deleted until those products are moved.

**Inventory** — every stock change (initial stock, order, cancellation, manual
adjustment) is written to the movement log. “Adjust” refuses to take stock below
zero. The low-stock threshold is a store setting.

**Orders** — the table filters by status; open an order for items, customer,
fulfilment, payment attempts, status history and internal notes. Changing status
appends to the history with your email. Cancelling returns reserved stock to the
shelf. Payment status is recorded manually today (or by a gateway callback once
one is connected). “Print invoice” opens a printable invoice.

**Promotions** — percentage or fixed-amount codes with minimum spend, expiry date
and active/paused state. Codes are validated again on the server at checkout.

**Reviews** — customer reviews arrive as “awaiting approval”. Approve to publish
them on the product page; unverified reviewers are labelled, and customers who
actually ordered the product are marked “Verified purchase”.

**Customers** — search, order count, lifetime spend, last order. Pending password
reset requests appear here with a copyable one-time link to send by phone or
WhatsApp (email delivery needs a mail provider).

**Team** — create staff with a temporary password of at least 10 characters,
change roles, reset passwords, remove accounts. You cannot remove yourself, and
at least one super administrator must remain.

**Store settings** — business name, tagline, phones, WhatsApp, email, hours,
address/landmark, map query and coordinates, delivery fee and free-delivery
threshold, low-stock threshold, announcement bar, homepage promotional banner,
About/Mission/Vision copy, social links and the “location verified” flag.

## Operational notes

- Data is written atomically to `DATA_DIR/db.json`; back this file (and
  `DATA_DIR/uploads`) up before any migration.
- Orders are never deleted; cancel them instead so the audit trail stays intact.
- Product prices, delivery charges and business hours are placeholders until
  management confirms them.
