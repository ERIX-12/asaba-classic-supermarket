# Production deployment runbook

This deployment uses Docker Compose, the existing Node.js application, a persistent data volume and Caddy for automatic HTTPS.

## Important current limitations

- PostgreSQL 17 is provisioned on a private Docker network and the JSON-to-relational importer is available. However, the live HTTP application still uses DATA_DIR/db.json; PostgreSQL is not yet the runtime database. Do not treat this as a completed database cutover.
- The current app remains single-process/single-instance. Do not scale the web service to multiple replicas or place the JSON file on an ordinary shared network filesystem.
- The importer is a one-time, transactional migration tool, not a live synchronization mechanism. See db/README.md.
- MTN MoMo, Airtel Money, card processing and automated email delivery are not integrated. Payment orders remain pending until staff verify payment through an independently confirmed process.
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

At minimum, back up /data/db.json, /data/session.secret and /data/uploads/ from the asaba_data volume to encrypted off-server storage every day. Keep multiple generations and periodically test restoring to a separate environment. Never store the only backup on the VPS.

## Before public launch

- Run the CI workflow and all tests successfully.
- Confirm the production administrator credentials are unique and stored securely.
- Verify HTTPS, cookies, order privacy, customer registration, checkout, inventory and cancellation flows.
- Configure a payment provider and validate signed webhooks before enabling online payment.
- Configure email delivery and test password recovery.
- Confirm the business address, phone, hours, delivery terms, product prices and stock.
- Review privacy/terms text against the actual business and applicable Uganda requirements.
- Perform a restore drill and document who can access production.
