# PostgreSQL migration status

## Current state

The HTTP application still uses a synchronous in-memory/JSON data API. It is **not yet using PostgreSQL for live requests**. The driver, private PostgreSQL service, schema and importer are migration infrastructure only.

The importer transactionally projects a JSON snapshot into relational tables and retains the complete snapshot in \`app_state\` for reconciliation. It imports categories, products, registered and guest customers, staff, orders, order items, payments and inventory movements. It verifies key row counts before committing. Re-running it replaces the imported projection atomically; it is not a live sync mechanism.

## Safe import procedure

1. Stop the web application so no writes occur during export.
2. Make an immutable backup of \`DATA_DIR/db.json\` and record its SHA-256.
3. Confirm the PostgreSQL schema has been applied to the target database.
4. Run \`npm run db:import -- /path/to/db.json\` with \`DATABASE_URL\` set in the shell.
5. Save the importer output and compare counts and important totals against the source.
6. Keep the JSON backup unchanged until application cutover and a restore drill are complete.

Never paste database credentials into commits or chat messages. Do not publish port 5432.

## Remaining cutover work

- Replace the synchronous data API with an asynchronous repository and update every route/auth call site to await database operations.
- Implement checkout as one PostgreSQL transaction: lock requested product rows, revalidate price/availability/quantity, insert order and items, conditionally decrement stock, write inventory movements and payment attempt, then commit.
- Move sessions/rate limits to shared storage before multiple web replicas.
- Add schema-versioned SQL migrations (the Docker entrypoint schema runs only when the data volume is first initialized).
- Add real-PostgreSQL CI integration tests for concurrent checkout, rollback, restart persistence and migration reconciliation.
- Only then remove the JSON runtime path and make PostgreSQL mandatory in production.

Until these steps pass, do not deploy production orders against PostgreSQL or scale the web service.
