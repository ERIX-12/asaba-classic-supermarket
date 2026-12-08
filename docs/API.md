# HTTP API reference

All responses are JSON unless noted. Staff endpoints require the
`asaba_admin` cookie (obtained from `POST /admin/login`); customer endpoints
require the `asaba_user` cookie. Every staff endpoint additionally checks the
role permission shown in brackets.

## Public

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/search?q=` | Product name/brand search (max 6 suggestions) |
| POST | `/api/newsletter` | Subscribe an email |
| POST | `/api/auth/register` | Create a customer account |
| POST | `/api/auth/login` | Customer sign-in |
| POST | `/api/auth/logout` | Customer sign-out |
| POST | `/api/auth/reset-request` | Request a password reset link (always `{ok:true}`) |
| POST | `/api/products/:id/reviews` | Submit a review (signed in, one per product, moderated) |

## Customer account (signed in)

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/account/profile` | Update name and phone |
| POST | `/api/account/password` | Change password (current password required) |
| POST | `/api/account/addresses` | Save a delivery address |
| DELETE | `/api/account/addresses/:id` | Remove an address |

## Staff authentication

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/admin/login` | Form sign-in, sets the staff cookie (rate limited, audited) |
| GET | `/admin/logout` | Clears the staff cookie |
| GET | `/api/admin/me` | Current staff identity and role |

## Staff API

| Method | Path | Permission | Purpose |
| --- | --- | --- | --- |
| GET | `/api/admin/stats?days=7\|30\|90` | any staff | Revenue, paid revenue, orders, customers, products, low stock, trend, inbox |
| GET | `/api/admin/products` | products | Products + category list |
| POST | `/api/admin/products` | products | Create product (records initial stock) |
| GET/PATCH/DELETE | `/api/admin/products/:id` | products | Read, update, delete (delete refused when open orders reference it) |
| POST | `/api/admin/products/:id/stock` | inventory | `{delta, reason}` adjustment, never below zero |
| GET | `/api/admin/stock-movements` | inventory | Last 100 movements + low-stock threshold |
| GET/POST | `/api/admin/categories` | categories | List with product counts / create |
| PATCH/DELETE | `/api/admin/categories/:id` | categories | Rename, reorder, show/hide / delete (refused while products use it) |
| GET/POST | `/api/admin/discounts` | promotions | List / create promo code |
| PATCH/DELETE | `/api/admin/discounts/:id` | promotions | Update value, spend, expiry, active / delete |
| GET | `/api/admin/orders` | orders | All orders |
| GET | `/api/admin/orders/:id` | orders | Order detail + linked customer |
| PATCH | `/api/admin/orders/:id` | orders | `status`, `paymentStatus`, `assignedTo`, `adminNotes`; appends history, restores stock on cancel |
| GET | `/api/admin/customers` | customers | Customers with order count, spend, last order |
| GET | `/api/admin/reset-requests` | customers | Active password reset tokens |
| GET | `/api/admin/messages` | messages | Contact messages |
| PATCH | `/api/admin/messages/:id` | messages | `{read}` |
| GET | `/api/admin/reviews` | reviews | All reviews with product names |
| PATCH/DELETE | `/api/admin/reviews/:id` | reviews | `{approved}` / delete |
| GET/POST | `/api/admin/settings` | settings | Read / update store settings (incl. `promoBanner`) |
| POST | `/api/admin/upload` | products | Base64 image upload (png/jpeg/webp/gif, ≤5 MB) |
| GET/POST | `/api/admin/staff` | staff | List / create staff |
| PATCH/DELETE | `/api/admin/staff/:id` | staff | Role, name, password / remove |

## Storefront pages

`/`, `/shop`, `/categories`, `/product/:slug`, `/offers`, `/about`, `/contact`,
`/find-us`, `/cart`, `/checkout`, `/account`, `/wishlist`, `/track`, `/faq`,
`/delivery`, `/privacy`, `/terms`, `/order/:number`, `/reset?token=`,
`/admin`, `/admin/invoice/:number` (staff), `/sitemap.xml`, `/robots.txt`.

`POST /checkout` and `POST /contact` are HTML form posts with redirects:
checkout validates details, re-prices every line, clamps to stock and asks the
customer to confirm when quantities change (`/cart?adjusted=1`).
