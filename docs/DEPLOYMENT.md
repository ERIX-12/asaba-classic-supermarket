# Production deployment runbook

This deployment uses Docker Compose, the existing Node.js application, a persistent data volume and Caddy for automatic HTTPS.

## Important current limitations

- PostgreSQL 17 is the required production runtime database. The HTTP server loads a request-scoped snapshot from the PostgreSQL app_state row and commits mutations asynchronously. State-changing requests lock that row, so order creation, stock reservation, cancellation and the normalized relational projection commit atomically.
- The current compatibility repository serializes all writes through one app_state row and rebuilds the normalized projection in the same transaction. This is safe for the current single-instance, modest-volume launch but is deliberately conservative and is not the final high-throughput, fine-grained repository design. Keep one web replica until the repository is further decomposed and shared rate limiting/uploads are addressed.
- The JSON importer remains a one-time migration/recovery tool. PostgreSQL is authoritative at runtime; the legacy JSON file is only used to bootstrap an empty database and is not updated on live writes. See db/README.md.
- The payment gateway is deliberately deferred. Checkout currently offers cash on delivery by default and manual Mobile Money/card arrangements only; the website does not collect or process online payments. Staff must verify any manual payment before marking an order paid. Automated email delivery is also not integrated.
- A Docker volume is persistence, not a backup. Configure off-server backups before accepting real customer orders.
- The exact store map pin, opening hours, reviews and business claims must be verified by management.

## Requirements

- Ubuntu 24.04 LTS VPS with Docker Engine and Docker Compose plugin.
- A domain name with DNS A record pointing to the VPS IPv4 address. Add an AAAA record only if IPv6 is configured and reachable.
- Firewall allows inbound TCP 80 and 443. Restrict SSH to trusted administrator addresses where practical.
- A unique production administrator email and password.

## Configure

1. Clone the repository and check out the approved release branch.
2. Copy .env.example to .env.
3. Set DOMAIN to the real domain, ADMIN_EMAIL to the owner's administrator email, ADMIN_PASSWORD to a unique random password of at least 16 characters, SESSION_SECRET to a random secret of at least 64 characters, and NODE_ENV=production.
4. Replace POSTGRES_PASSWORD with a unique random hexadecimal password and update DATABASE_URL so its password exactly matches POSTGRES_PASSWORD. Use a hex value to avoid URL-escaping problems.
5. Keep .env private; never commit it or paste its secrets into support chats.
6. Confirm DNS points to the VPS before starting Caddy.

Generate secrets on the VPS with:

    openssl rand -hex 32
    openssl rand -base64 48

Use separate generated values for POSTGRES_PASSWORD, SESSION_SECRET and ADMIN_PASSWORD. Put the same POSTGRES_PASSWORD value into the password portion of DATABASE_URL.

## Start

    docker compose -f docker-compose.prod.yml up -d --build
    docker compose -f docker-compose.prod.yml ps
    docker compose -f docker-compose.prod.yml logs -f web caddy

Caddy obtains and renews the TLS certificate automatically after DNS and firewall are correct.

## Backups

Run `bash scripts/backup-postgres.sh` from the deployment directory. It captures the PostgreSQL database and the `/data` app volume (session secret, bootstrap JSON snapshot and uploaded assets). PostgreSQL contains the live application state; the JSON file is not updated by live writes. Copy all generated files to encrypted off-server storage, retain multiple generations, and periodically test restore to a separate environment. The matching restore helper `scripts/restore-postgres.sh` is destructive and requires explicit confirmation; it restores PostgreSQL only. Restore the app-data archive separately using a controlled maintenance procedure. Never store the only backup on the VPS.

## Release gate — current status

**PostgreSQL runtime cutover is implemented on this branch but still requires final CI verification and an operational deployment drill.** The application now requires DATABASE_URL in production, initializes the schema, loads state from PostgreSQL, and runs state-changing HTTP requests in database transactions. The app_state row is the compatibility source of truth; categories, products, customers, staff, orders, order items, payments and inventory movements are synchronised transactionally.

Writes are currently serialized by a row lock on app_state. This prevents lost updates and overselling across concurrent checkout requests, but it limits write throughput. Do not scale the web service horizontally until the snapshot compatibility layer is replaced with fine-grained asynchronous repositories and shared rate limiting is configured. CI now tests the HTTP smoke suite against both JSON development storage and a separate PostgreSQL runtime database.

## Before public launch

- Replace the compatibility snapshot repository with fine-grained asynchronous repositories as traffic grows; preserve the transactional contract and add per-product row locks/conditional stock updates.
- Add idempotent payment events and signed webhooks when a payment provider is selected. Payment gateway integration is intentionally deferred.
- Run the CI workflow and all tests successfully.
- Confirm the production administrator credentials are unique and stored securely.
- Verify HTTPS, cookies, order privacy, customer registration, checkout, inventory and cancellation flows.
- Payment gateway is intentionally out of scope for the initial release. Before enabling online payments later, select a provider, implement server-side payment initiation and signed/idempotent webhooks, and test settlement/refund flows. Until then, keep checkout on manual payment methods and never mark an order paid without staff verification.
- Configure email delivery and test password recovery.
- Confirm the business address, phone, hours, delivery terms, product prices and stock.
- Review privacy/terms text against the actual business and applicable Uganda requirements.
- Perform a restore drill and document who can access production.
