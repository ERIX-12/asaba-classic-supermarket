// PostgreSQL runtime boundary for the Asaba application.
// The request-scoped snapshot preserves the legacy domain model while all persistence
// happens asynchronously inside one PostgreSQL transaction. The app_state row is the
// compatibility source of truth; normalized tables are maintained in the same commit.
import pg from 'pg';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AsyncLocalStorage } from 'node:async_hooks';

const { Pool } = pg;
const storage = new AsyncLocalStorage();
const here = path.dirname(fileURLToPath(import.meta.url));
let pool;

export const postgresEnabled = Boolean(process.env.DATABASE_URL);
export const requestContext = () => storage.getStore();

const asDate = (value) => {
  const date = value ? new Date(value) : new Date();
  return Number.isNaN(date.getTime()) ? new Date() : date;
};
const list = (value) => Array.isArray(value) ? value : [];
const json = (value) => JSON.stringify(value ?? {});

async function syncRelationalProjection(client, state) {
  // Delete in FK-safe order. This is intentionally transactional: the snapshot and
  // relational projection can never represent different committed versions.
  for (const table of ['inventory_movements', 'payments', 'order_items', 'orders', 'products', 'categories', 'staff', 'customers']) {
    await client.query(`DELETE FROM ${table}`);
  }

  for (const c of list(state.categories)) {
    await client.query(
      'INSERT INTO categories(id,slug,name,active,data) VALUES($1,$2,$3,$4,$5::jsonb)',
      [c.id, c.slug, c.name, c.active !== false, json(c)],
    );
  }
  const categoryIds = new Set(list(state.categories).map((c) => c.id));
  const productIds = new Set(list(state.products).map((p) => p.id));
  for (const p of list(state.products)) {
    await client.query(
      'INSERT INTO products(id,slug,category_id,price_ugx,stock,published,data,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8)',
      [p.id, p.slug, categoryIds.has(p.categoryId) ? p.categoryId : null, p.price || 0, p.stock || 0, p.published === true, json(p), asDate(p.updatedAt)],
    );
  }

  const customerIds = new Set();
  for (const user of list(state.users)) {
    if (!user.id || customerIds.has(user.id)) continue;
    customerIds.add(user.id);
    await client.query(
      'INSERT INTO customers(id,email,phone,data) VALUES($1,$2,$3,$4::jsonb)',
      [user.id, user.email || null, user.phone || null, json(user)],
    );
  }
  for (const order of list(state.orders)) {
    if (!order.customer) continue;
    const customerId = order.userId && customerIds.has(order.userId) ? order.userId : `guest_${order.id}`;
    if (!customerIds.has(customerId)) {
      customerIds.add(customerId);
      await client.query(
        'INSERT INTO customers(id,email,phone,data) VALUES($1,$2,$3,$4::jsonb)',
        [customerId, order.customer.email || null, order.customer.phone || null, json(order.customer)],
      );
    }
  }
  const staffEmails = new Set();
  for (const staff of list(state.staff)) {
    const email = String(staff.email || '').toLowerCase();
    if (!staff.id || !email || staffEmails.has(email)) continue;
    staffEmails.add(email);
    await client.query(
      'INSERT INTO staff(id,email,role,data) VALUES($1,$2,$3,$4::jsonb)',
      [staff.id, String(staff.email || '').toLowerCase(), staff.role || null, json(staff)],
    );
  }
  for (const order of list(state.orders)) {
    const customerId = order.userId && customerIds.has(order.userId) ? order.userId : (order.customer ? `guest_${order.id}` : null);
    await client.query(
      'INSERT INTO orders(id,number,customer_id,status,payment_status,total_ugx,created_at,data) VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb)',
      [order.id, order.number, customerId, order.status || 'pending', order.paymentStatus || 'pending', order.total || 0, asDate(order.createdAt), json(order)],
    );
    for (const [index, item] of list(order.items).entries()) {
      await client.query(
        'INSERT INTO order_items(order_id,product_id,qty,unit_price_ugx,data) VALUES($1,$2,$3,$4,$5::jsonb)',
        [order.id, productIds.has(item.productId) ? item.productId : null, item.qty, item.price || 0, json(item)],
      );
    }
    for (const [index, payment] of list(order.payments).entries()) {
      await client.query(
        'INSERT INTO payments(id,order_id,provider,status,amount_ugx,provider_reference,data) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)',
        [payment.id || `pay_${order.id}_${index}`, order.id, payment.provider || payment.method || null, payment.status || 'pending', payment.amount || 0, payment.reference || null, json(payment)],
      );
    }
  }
  for (const [index, movement] of list(state.stockMovements).entries()) {
    await client.query(
      'INSERT INTO inventory_movements(id,product_id,delta,created_at,data) VALUES($1,$2,$3,$4,$5::jsonb)',
      [movement.id || `mov_${index}`, productIds.has(movement.productId) ? movement.productId : null, movement.delta || 0, asDate(movement.at), json(movement)],
    );
  }
}

async function persistSnapshot(client, state) {
  await client.query(
    'INSERT INTO app_state(id,payload,updated_at) VALUES(1,$1::jsonb,now()) ON CONFLICT(id) DO UPDATE SET payload=EXCLUDED.payload,updated_at=now()',
    [json(state)],
  );
  await syncRelationalProjection(client, state);
}

export async function initPostgres(initialState) {
  if (!postgresEnabled) return initialState;
  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: Number(process.env.PG_POOL_MAX || 10),
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 30000,
    statement_timeout: 30000,
    application_name: 'asaba-classic-supermarket',
  });
  const client = await pool.connect();
  try {
    const schema = await fs.readFile(path.join(here, '..', 'db', 'schema.sql'), 'utf8');
    await client.query(schema);
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [72819403]);
    const existing = await client.query('SELECT payload FROM app_state WHERE id=1');
    if (existing.rowCount) {
      const snapshot = existing.rows[0].payload;
      await syncRelationalProjection(client, snapshot);
      await client.query('COMMIT');
      return snapshot;
    }
    await persistSnapshot(client, initialState);
    await client.query("INSERT INTO app_migrations(version,name) VALUES(2,'request_scoped_postgres_runtime') ON CONFLICT(version) DO UPDATE SET name=EXCLUDED.name,applied_at=now()");
    await client.query('COMMIT');
    return initialState;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function withPostgresRequest(req, handler) {
  if (!postgresEnabled) return handler();
  const method = String(req.method || 'GET').toUpperCase();
  let pathname = '';
  try { pathname = new URL(req.url || '/', 'http://localhost').pathname; } catch {}
  // Static assets and fixed metadata routes do not touch application state.
  if (['GET', 'HEAD'].includes(method) &&
      (/^\/(?:css|js|img|uploads)\//.test(pathname) ||
       pathname === '/robots.txt' || pathname === '/manifest.webmanifest')) {
    return handler();
  }
  if (!pool) throw new Error('PostgreSQL pool has not been initialized.');
  const client = await pool.connect();
  const write = !['GET', 'HEAD', 'OPTIONS'].includes(method);
  try {
    await client.query('BEGIN');
    const result = await client.query(
      write ? 'SELECT payload FROM app_state WHERE id=1 FOR UPDATE' : 'SELECT payload FROM app_state WHERE id=1',
    );
    if (!result.rowCount) throw new Error('PostgreSQL app_state is not initialized.');
    const context = { client, state: result.rows[0].payload, dirty: false, commitPromise: null };
    return await storage.run(context, async () => {
      const value = await handler();
      await commitPostgresRequest();
      return value;
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function commitPostgresRequest() {
  const context = storage.getStore();
  if (!context || context.commitPromise) return context?.commitPromise;
  context.commitPromise = (async () => {
    if (context.dirty) await persistSnapshot(context.client, context.state);
    await context.client.query('COMMIT');
  })();
  return context.commitPromise;
}

export async function closePostgres() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
