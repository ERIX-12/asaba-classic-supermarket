# Testing report

Two layers: a dependency-free automated suite (`node:test`) that boots the real
server against a throwaway data directory, and scripted browser checks against
the running app.

## Automated suite

```bash
# inside the running container
docker compose -f docker-compose.base44.yml exec -T web npm test
# or locally with Node 20+
npm test
```

The suite (`tests/smoke.test.mjs`) starts `server/index.js` on port 3999 with a
temporary `DATA_DIR`, drives real HTTP requests and deletes the directory when it
finishes. It never touches your real data.

**Result: 14 tests, 14 passing** (latest run).

| # | Test | What it proves |
| --- | --- | --- |
| 1 | Storefront pages render | 14 public routes return 200 |
| 2 | No fabricated reviews | Product page shows an honest empty state and no seeded names |
| 3 | Search API | Returns matching products with slug and name |
| 4 | Register + review | Registration sets a session cookie; review is accepted, duplicates rejected, and it stays hidden until approved |
| 5 | Admin statistics | Staff sign-in returns a cookie; stats reflect the seeded catalogue |
| 6 | Review moderation | Approving a review publishes it, without a false "verified purchase" badge |
| 7 | Product CRUD + stock | Create, stock adjustment, over-draw refused, movement logged, delete |
| 8 | Category guard | Deleting a category still used by products returns 409 |
| 9 | Checkout | Order created, totals priced server-side, stock reserved, tracking page renders |
| 10 | Checkout guards | Over-stock redirects to the cart notice; missing details redirects to the form |
| 11 | Order lifecycle | Status history is append-only, cancellation returns stock, cancelled orders cannot reopen, assignment/notes persist |
| 12 | Role permissions | `customer_support` can read orders but gets 403 on products and settings |
| 13 | Contact form | Message is stored and visible to staff |
| 14 | Access control | `/admin` redirects anonymous visitors and the admin API returns 401 |

Not covered by the suite: payment gateway callbacks (none connected), email
delivery, and the browser-only UI behaviour below.

## Browser verification (live preview)

Driven with the platform preview browser against the running compose stack.

| Check | Result |
| --- | --- |
| Homepage product tabs (Featured / Best Sellers / New Arrivals / Special Offers) | Passing — 8 cards per tab, active tab and `aria-selected` update, panel content changes, no console errors |
| Homepage at 390px width | Passing — no horizontal overflow, tab strip scrolls horizontally, add-to-cart visible on cards |
| Product page tabs (Description / Specifications / Reviews) | Passing — panels switch, reviews tab shows the honest empty state and sign-in prompt |
| Add to cart + cart drawer | Passing — badge updates to 1, drawer lists the item with subtotal, closes cleanly |
| Customer account | Passing — registration, 5 tabs (Profile/Orders/Addresses/Wishlist/Settings), address saved and re-displayed, wishlist panel renders |
| Staff console | Passing — sign-in, 7 overview cards, 7 chart bars, 11 permission-filtered nav items |
| Admin products | Passing — 47 rows, create (48), edit modal pre-filled, delete (47) |
| Admin categories / inventory / orders / settings | Passing — 12 category rows, inventory table + adjust modal, empty-orders state, 35 settings fields incl. promotional banner |

Captures: homepage tabs, product tabs, cart drawer, mobile tabs, account tabs,
admin products and admin inventory.

## Manual checks still worth doing

- Pay with a real gateway once credentials exist (webhook + callback paths).
- Confirm the exact Google Maps pin with management, then set it in Store settings.
- Send a password reset link to a real customer and complete it.
- Receive a contact message notification by email (needs a mail provider).
- Place an order from a phone on a mobile network.

## Reproducing the environment checks

```bash
docker compose -f docker-compose.base44.yml up -d --build
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:3000/
```
