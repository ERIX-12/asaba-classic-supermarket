import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';

const { Pool } = pg;
const source = path.resolve(process.argv[2] || process.env.JSON_IMPORT_FILE || '.data/db.json');
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.PGSSLMODE === 'require' ? { rejectUnauthorized: true } : undefined });
const client = await pool.connect();
try {
  const raw = await fs.readFile(source, 'utf8');
  const snapshot = JSON.parse(raw);
  if (!snapshot || typeof snapshot !== 'object' || !Array.isArray(snapshot.products) || !Array.isArray(snapshot.orders)) {
    throw new Error('Source file is not a recognized Asaba Classic data snapshot.');
  }
  await client.query('BEGIN');
  await client.query(`CREATE TABLE IF NOT EXISTS app_state (id smallint PRIMARY KEY CHECK (id = 1), payload jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`);
  await client.query(`INSERT INTO app_state (id,payload) VALUES (1,$1::jsonb) ON CONFLICT (id) DO UPDATE SET payload=EXCLUDED.payload, updated_at=now()`, [JSON.stringify(snapshot)]);
  await client.query('COMMIT');
  console.log(JSON.stringify({ imported: true, source, products: snapshot.products.length, orders: snapshot.orders.length, customers: (snapshot.users || []).length, staff: (snapshot.staff || []).length }));
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  throw error;
} finally {
  client.release();
  await pool.end();
}
