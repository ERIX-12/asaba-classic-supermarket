# Production deployment runbook

This deployment uses Docker Compose, the existing Node.js application, a persistent data volume and Caddy for automatic HTTPS.

## Important current limitations

- PostgreSQL 17 is provisioned on a private Docker network and the JSON-to-relational importer is available. However, the live HTTP application still uses DATA_DIR/db.json; PostgreSQL is not yet the runtime database. Do not treat this as a completed database cutover.
- The current app remains single-process/single-instance. Do not scale the web service to multiple replicas or place the JSON file on an ordinary shared network filesystem.
- The importer is a one-time, transactional migration tool, not a live synchronization mechanism. See db/README.md.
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
4. Keep .env private; never commit it or paste its secrets into support chats.
5. Confirm DNS points to the VPS before starting Caddy.

Generate secrets on the VPS with:

    openssl rand -hex 32
    openssl rand -base64 48

Use separate generated values for SESSION_SECRET and ADMIN_PASSWORD.

## Start

    docker compose -f docker-compose.prod.yml up -d --build
    docker compose -f docker-compose.prod.yml ps
    docker compose -f docker-compose.prod.yml logs -f web caddy

Caddy obtains and renews the TLS certificate automatically after DNS and firewall are correct.

## Backups

Run `bash scripts/backup-postgres.sh` from the deployment directory. It captures both the provisioned PostgreSQL database and the current JSON-backed `/data` volume (including session secret and uploads). Copy all generated files to encrypted off-server storage, retain multiple generations, and periodically test restore to a separate environment. The matching restore helper `scripts/restore-postgres.sh` is destructive and requires explicit confirmation; it restores PostgreSQL only. Restore the app-data archive separately using a controlled maintenance procedure. Never store the only backup on the VPS.

## Release gate — current status

**This repository is not yet approved for production orders.** The production Compose file starts PostgreSQL, but the live Node.js application still uses the JSON data file. The database importer is a migration utility, not a runtime adapter. Do not assume PostgreSQL is receiving customer or inventory writes.

The current CI validates the existing application smoke suite, PostgreSQL schema/import path and container build. It does not prove a PostgreSQL-backed checkout, concurrency safety, payment settlement or real VPS deployment.

## Before public launch

- Complete and test an asynchronous PostgreSQL repository across storefront, account, authentication, admin and checkout routes; remove the JSON runtime dependency only after migration/reconciliation tests pass.
- Implement checkout and order cancellation as transactions with row locks/conditional stock updates and idempotent payment events.
- Run the CI workflow and all tests successfully.
- Confirm the production administrator credentials are unique and stored securely.
- Verify HTTPS, cookies, order privacy, customer registration, checkout, inventory and cancellation flows.
- Payment gateway is intentionally out of scope for the initial release. Before enabling online payments later, select a provider, implement server-side payment initiation and signed/idempotent webhooks, and test settlement/refund flows. Until then, keep checkout on manual payment methods and never mark an order paid without staff verification.
- Configure email delivery and test password recovery.
- Confirm the business address, phone, hours, delivery terms, product prices and stock.
- Review privacy/terms text against the actual business and applicable Uganda requirements.
- Perform a restore drill and document who can access production.
