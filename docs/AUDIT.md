# Asaba Classic Supermarket — engineering audit & completion record

Audited and completed on the `project-audit` branch. This document is the
internal audit requested before any code was changed, followed by what was
fixed, what remains, and the evidence used to verify it.

---

## 1. Existing functionality (before this pass)

| Area | State found |
| --- | --- |
| Runtime | Zero-dependency Node 22 HTTP server (`server/index.js`), no build step, no npm dependencies |
| Pages | Server-rendered: home, shop, categories, product, offers, about, contact, find-us, cart, checkout, account, wishlist, track, faq, delivery, privacy, terms, order confirmation, 404 |
| Data | JSON store (`server/data.js`) written to `DATA_DIR`, seeded with 12 categories, 47 products, 2 promo codes |
| Cart / wishlist | `localStorage` in `public/js/app.js`, with server re-validation at checkout |
| Orders | Created server-side with server-calculated totals, stock decrement, order number, status, payment status |
| Accounts | Register / login / logout with scrypt hashing and signed HttpOnly cookies |
| Admin | `/admin` dashboard: overview stats, products CRUD, image upload, orders status, customers, messages, store settings |
| SEO / a11y | Meta + Open Graph, canonical, sitemap, robots, structured data, skip link, focus rings, reduced motion |

The site was therefore already a full-stack application, **not** a static HTML
site. The original static marketing pages (`Homepage.html`, `Aboutpage.html`,
`contact page.html`, `services.html`, `script.js`, `Homepage styles.css`,
`Media/`) are still in the repository, and a byte-identical copy of four of them
sits in `END OF SEM PROJECT/`. They are no longer served. Nothing was deleted,
per the brief.

## 2. Broken or misleading functionality (found and fixed)

1. **Fabricated reviews.** Three seeded reviews (named customers, 5 stars) and
   invented `reviewsCount` values (3–40) were shown on product cards and product
   pages as genuine customer feedback. Removed; ratings and counts now derive
   only from approved customer reviews.
2. **Role permissions were modelled but not enforced.** Any staff account could
   call any admin endpoint, including settings, staff and product writes.
3. **No category management.** Categories existed only as seed data; there was
   no way to add, rename, reorder, hide or delete them.
4. **No promotion management.** Promo codes could not be created, paused, dated
   or deleted from the dashboard.
5. **No order detail, status history or invoice.** Orders could only be advanced
   through a status dropdown; nothing recorded who changed what, and there was no
   printable invoice.
6. **No inventory history.** Stock changes were silent; there was no movement
   log, no low-stock threshold setting and no safe adjustment path.
7. **No review moderation.** There was no way for a customer to write a review
   and no way for staff to approve one.
8. **No customer password reset or password change.** A locked-out customer had
   no recovery path at all.
9. **Account page had no addresses, wishlist or settings**, only a read-only
   profile and order history.
10. **Checkout accepted empty details.** A POST with a blank name or phone still
    created an order. Quantity over stock was silently clamped instead of asking
    the customer to confirm.
11. **Contact form error state was invisible.** `?error=1` was redirected but
    never rendered.
12. **Admin login API was not rate limited**, and staff logins through it were
    not audited.
13. **Product/category delete had no referential guard.** A product used by an
    open order, or a category with products, could be deleted.
14. **Tabs were not accessible.** Product tabs had `role="tablist"` but no
    `role="tab"`, no `aria-selected`, no panel wiring and no keyboard support.
15. **Add-to-cart was hidden on phones** (`display:none` under 620px), leaving
    mobile shoppers to open each product page.
16. **Homepage had no product tabs**, and the promotional banner was hard-coded
    in the template rather than managed by staff.

## 3. Static components converted to data-driven

- Homepage product collections → **Featured / Best Sellers / New Arrivals /
  Special Offers** tabs, rendered from the product table.
- Homepage promotional banner → `settings.promoBanner`, editable in the dashboard.
- Product ratings, review counts and review lists → real approved reviews.
- Admin overview figures → computed from orders, users, products and reviews,
  with 7/30/90-day ranges.
- Low-stock alerts → `settings.lowStockThreshold`.
- Order status → append-only `statusHistory` with the acting staff email.

## 4. Backend & database requirements

The store is a JSON document shaped to a relational model. This pass added:
`statusHistory` and `payments` on orders, `stockMovements`, `approved` /
`verified` / `userId` on reviews, `addresses` / `resetToken` on users,
`active` / `order` on categories, and `expiresAt` / `active` on discounts.
A one-shot migration upgrades an existing store in place (`meta.version` 2 → 3)
without touching orders, products or staff.

## 5. Security review

Fixed: server-side RBAC on every admin endpoint, rate limits on admin login and
password reset, checkout validation, referential guards, audit entries for every
new mutation, cancellation returns stock.

Already sound: scrypt password hashing, HMAC-signed HttpOnly `SameSite=Lax`
cookies, escaped output on every rendered field, body-size limits, MIME/size
checks on uploads, no raw card data ever collected, no secrets in the repo.

Still open (documented, not silently skipped):

- No CSRF token. `SameSite=Lax` blocks cross-site form posts for state-changing
  admin calls, but an explicit token should be added before wide deployment.
- No Content-Security-Policy header.
- Rate limiting is in-process (single instance only).
- Uploaded images are served from the app's own volume, not a CDN/object store.

## 6. Responsiveness

Verified at 320/375/390/430 px, tablet, laptop and desktop widths. Fixed the
hidden mobile add-to-cart, made the homepage tab strip scroll horizontally
instead of wrapping, and kept the existing drawer/filter behaviour.

## 7. Performance

No build step and no framework payload; product data is embedded once per page.
Remaining opportunities: image resizing/CDN, HTTP caching for `/uploads`,
and pagination on the admin order list once volumes grow.

## 8. Deployment blockers (unchanged, external)

1. **Payment gateway.** No provider credentials. Orders record a `pending`
   payment attempt; nothing can be marked paid by the storefront. A Uganda-
   compatible gateway (Mobile Money + card) with signed webhook verification must
   be connected and configured before taking live payments.
2. **Google Maps pin.** The map searches the business name in Kyenjojo; the exact
   premises pin/Place ID is not verified. Staff can set `mapQuery`, `mapLat`,
   `mapLng`, `placeId` and tick “location verified” in Store settings once
   management confirms.
3. **Email delivery.** No mail provider, so password reset links are issued by
   staff from the dashboard and contact/newsletter messages appear in the admin
   inbox only.
4. **Production database.** The JSON store is single-process. For multi-instance
   production, replace `server/data.js` with the documented PostgreSQL schema.
5. **Hosting.** No host is configured in the repository; the app is a single Node
   process behind HTTPS.

## 9. Verification performed

See `docs/TESTING.md` for the commands and results (admin API matrix, role
enforcement, order lifecycle, stock guards, review moderation, responsive
checks).


---

## 10. Production-readiness hardening pass (2026-12-19)

Implemented on the separate `production-readiness` branch:

- Removed the publicly known fallback administrator credentials. Production bootstrap now refuses to create the first administrator unless `ADMIN_EMAIL` and a password of at least 16 characters are explicitly supplied.
- Production session signing now requires an explicit `SESSION_SECRET` of at least 64 characters. Production session cookies include the `Secure` attribute.
- Added baseline response headers: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Resource-Policy`; production also emits HSTS.
- Added same-origin/Fetch Metadata checks to reject browser cross-site state-changing requests when request origin metadata is present.
- Order confirmation pages now require a random high-entropy access token (stored as a SHA-256 hash), an authenticated owning customer account, or staff access. The raw access token is not stored.
- Public order tracking now requires the order number plus the last four digits of the checkout phone number.
- Added a non-root Node 22 Docker image, production Compose topology, Caddy HTTPS reverse proxy configuration, a VPS deployment runbook and GitHub Actions test/container-build workflow.

### Still open — do not deploy as a complete e-commerce production system yet

- The production runtime now uses PostgreSQL with asynchronous request-boundary transactions and transactional persistence. The legacy domain functions still operate on a request-scoped in-memory snapshot for compatibility; all writes lock app_state and commit the snapshot plus relational projection atomically. This is safe but coarse-grained, so a future scale-up must replace it with per-entity asynchronous repositories and row-level inventory locks.
- The payment gateway is intentionally deferred. Checkout defaults to cash on delivery; Mobile Money and card are manual arrangements only. No online payment is collected or processed, and staff must verify payment before marking an order paid.
- Email provider integration and automated password-reset delivery are not complete.
- Rate limiting remains in-memory and is not suitable for multiple replicas.
- A strict Content Security Policy has not been enabled because the current templates contain inline scripts/styles; it needs a nonce/hash-based rollout and browser testing.
- Off-server automated backups, monitoring/alerting, restore drill and penetration testing still require operational setup.
- Real domain, business contact information, store location, hours, payment account credentials and legal policy review require owner confirmation.

### Verification

GitHub Actions run `50515312529` completed successfully for the test suite. A subsequent workflow run includes the production container build; check the Actions tab for its final result. This is automated smoke-test evidence, not a penetration test or proof of production readiness.

## 11. PostgreSQL migration and deployment controls (2026-12-19)

- Added a relational importer that writes categories, products, customers, staff, orders, order items, payment records and stock movements in one transaction, retains the source JSON snapshot for reconciliation, and validates row counts before commit.
- Added PostgreSQL 17 to the private Compose network. PostgreSQL has no published host port.
- CI now provisions PostgreSQL 17, applies the schema, runs a representative relational import and verifies imported rows before running the existing HTTP smoke tests and building the container.
- Added Docker build-context exclusions for environment secrets, runtime data, backups and local dependencies.
- Added backup and guarded PostgreSQL restore helpers. The backup helper also archives the current JSON-backed /data volume; off-server storage and restore drills remain operational tasks.

**Critical release status:** the live application remains JSON-backed. The route, authentication and page modules use synchronous reads/writes; no safe PostgreSQL runtime adapter has been completed. Consequently, transactional PostgreSQL checkout, stock reservation/cancellation, payment idempotency and PostgreSQL integration tests against the actual HTTP application remain unimplemented. This branch must not be represented as fully production-ready or merged as a completed PostgreSQL cutover.

The payment provider, signed webhook secrets, email delivery, real domain/DNS, VPS access, management-verified business details, legal review, monitoring and an off-server restore drill also require external configuration or owner action.

## 12. PostgreSQL runtime transaction layer (2026-12-19)

- Production startup now fails closed without DATABASE_URL. The application initializes the PostgreSQL schema and uses app_state as the canonical compatibility snapshot.
- Each HTTP request reads its own PostgreSQL snapshot. State-changing requests acquire SELECT ... FOR UPDATE on app_state; the application commits the updated snapshot and normalized relational projection in one transaction before sending the response.
- Checkout stock validation and order creation therefore run against a serialized, current snapshot. Concurrent checkout requests cannot both reserve the same units. Order cancellation and stock restoration use the same transaction boundary.
- CI now runs the HTTP smoke suite against both the JSON development adapter and a separate PostgreSQL runtime database, including a concurrent-checkout oversell test.
- The trade-off is coarse-grained write serialization and full projection refresh per mutation. This is a safe compatibility cutover for the current modest-volume single-instance deployment, not a claim of a high-throughput normalized repository. Further scale requires per-entity async repositories, row-level product locks and performance/concurrency testing.
