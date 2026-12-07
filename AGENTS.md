# Notes for future agents

## Architecture
- Zero-dependency Node HTTP server (`server/index.js`). No npm install is required; do not add a build step.
- Server-rendered pages live in `server/pages.js`; shared layout/components in `server/layout.js`; admin shell in `server/admin.js`.
- Data is a JSON store in `server/data.js`, written to `DATA_DIR` (compose volume `/data`, local `.data`). It is seeded automatically on first run. Do not commit `.data`.
- Client behaviour: `public/js/app.js` (storefront) and `public/js/admin.js` (dashboard). Styles: `public/css/styles.css`.

## Non-obvious behaviour
- The seeded admin is created only when `staff` is empty. Defaults: `admin@asabaclassic.local` / `AsabaAdmin2025` (override with `ADMIN_EMAIL` / `ADMIN_PASSWORD` before first boot).
- Session cookies are signed with `SESSION_SECRET`, or a generated key at `$DATA_DIR/session.secret`.
- Checkout is a normal form POST; `app.js` fills the hidden `items` field from localStorage. Server re-validates prices/stock and creates the order.
- Uploaded product images are stored in `$DATA_DIR/uploads` and served at `/uploads/...`.
- The cart is cleared on the order confirmation page (`/order/...`), not on submit.

## Verify
- `docker compose -f docker-compose.base44.yml up -d` then `curl -s http://localhost:3000/ | head`.
- Admin: `/admin` → default credentials above.
- Place a test order end to end (cart → checkout → `/order/ASB-...` → `/track`), then delete the test order from the dashboard or data file.
