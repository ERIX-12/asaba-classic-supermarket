# PostgreSQL migration (in progress)

The current HTTP application data layer in server/data.js is synchronous and uses a JSON document. It has not yet been switched to PostgreSQL. The SQL schema and snapshot importer in this directory are migration groundwork only; they do not make PostgreSQL the live application database.

## Prepare PostgreSQL

Set DATABASE_URL to a private connection string. Do not expose port 5432 publicly.

## Import an existing JSON store

1. Stop writes to the current application and take a consistent copy of .data/db.json (or DATA_DIR/db.json).
2. Back up the source file and verify the backup.
3. Run the schema migration using your database administrator.
4. Run: npm run db:import -- /path/to/db.json
5. Verify the imported snapshot counts and retain the original JSON backup.

The initial importer stores the complete validated snapshot in app_state transactionally. It is a preservation/bridge step, not the final normalized repository. The production application must be refactored to an asynchronous PostgreSQL repository and tested before DATABASE_URL is used for live reads/writes.

## Production requirements

- Use a strong unique database password and a private Docker network.
- Restrict database connections to the application and administrative maintenance network.
- Enable encrypted off-server backups and test restoration.
- Do not delete the original JSON store until reconciliation and a restore test pass.
