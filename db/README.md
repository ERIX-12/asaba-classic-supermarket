# PostgreSQL migration status

## Current state

The production HTTP application now uses PostgreSQL for live requests. It loads a request-scoped snapshot asynchronously from app_state and commits every mutation inside a PostgreSQL transaction. The legacy JSON file is retained only as a bootstrap source for an empty database and for local development without DATABASE_URL.

The importer transactionally projects a JSON snapshot into relational tables and retains the complete snapshot in \`app_state\` for reconciliation. It imports categories, products, registered and guest customers, staff, orders, order items, payments and inventory movements. It verifies key row counts before committing. Re-running it replaces the imported projection atomically; it is not a live sync mechanism.

## Safe import procedure

1. Stop the web application so no writes occur during export.
2. Make an immutable backup of \`DATA_DIR/db.json\` and record its SHA-256.
3. Confirm the PostgreSQL schema has been applied to the target database.
4. Run \`npm run db:import -- /path/to/db.json\` with \`DATABASE_URL\` set in the shell.
5. Save the importer output and compare counts and important totals against the source.
6. Keep the JSON backup unchanged until application cutover and a restore drill are complete.

Never paste database credentials into commits or chat messages. Do not publish port 5432.

## Remaining engineering work

- The compatibility layer still exposes the legacy synchronous domain API over a request-local snapshot. Replace it with fine-grained asynchronous repositories and update route/auth/page call sites to await repository operations.
- Current writes lock the single app_state row, which serializes mutations and prevents lost updates/overselling. For higher throughput, implement per-product SELECT FOR UPDATE or conditional stock updates and transactionally insert orders, items and inventory movements without rebuilding every table on each write.
- Move sessions/rate limits to shared storage before multiple web replicas.
- Add schema-versioned SQL migrations with forward-only migration tests; the Docker entrypoint schema runs only when the data volume is first initialized.
- Extend PostgreSQL CI with forced rollback, process restart/persistence, migration reconciliation and higher-contention inventory tests.

The current compatibility transaction layer is suitable only for a modest-volume, single-instance launch after all release gates and operational checks pass. It is not a high-throughput normalized repository.


## Runtime transaction model

The current production adapter deliberately preserves the existing domain model while moving persistence into PostgreSQL transactions. The app_state row is the compatibility source of truth. Each state-changing request locks that row with SELECT FOR UPDATE, performs its domain changes against the request-local snapshot, then commits app_state and the relational projection together before the HTTP response is sent. This serializes writes and prevents concurrent checkouts from overselling stock. The cost is coarse-grained contention and a full relational projection refresh for each mutation. Before scaling traffic or replicas, replace this compatibility layer with fine-grained asynchronous repositories and product-row locking.
