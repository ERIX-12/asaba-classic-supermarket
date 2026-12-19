import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import pg from 'pg';

const { Pool } = pg;
const source = path.resolve(process.argv[2] || process.env.JSON_IMPORT_FILE || '.data/db.json');
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2, connectionTimeoutMillis: 10000 });
const client = await pool.connect();
const asDate = (value) => { const d = value ? new Date(value) : new Date(); return Number.isNaN(d.getTime()) ? new Date() : d; };
const list = (value) => Array.isArray(value) ? value : [];
const json = (value) => JSON.stringify(value ?? {});

try {
  const snapshot = JSON.parse(await fs.readFile(source, 'utf8'));
  if (!snapshot || typeof snapshot !== 'object' || !Array.isArray(snapshot.categories) ||
      !Array.isArray(snapshot.products) || !Array.isArray(snapshot.orders)) {
    throw new Error('Source is not a recognized Asaba Classic data snapshot.');
  }
  await client.query('BEGIN');
  await client.query('SELECT pg_advisory_xact_lock($1)', [72819403]);
  await client.query('DELETE FROM inventory_movements; DELETE FROM payments; DELETE FROM order_items; DELETE FROM orders; DELETE FROM products; DELETE FROM categories; DELETE FROM staff; DELETE FROM customers; DELETE FROM app_state;');

  for (const c of snapshot.categories) {
    await client.query('INSERT INTO categories(id,slug,name,active,data) VALUES($1,$2,$3,$4,$5::jsonb)',
      [c.id,c.slug,c.name,c.active !== false,json(c)]);
  }
  for (const p of snapshot.products) {
    await client.query('INSERT INTO products(id,slug,category_id,price_ugx,stock,published,data,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8)',
      [p.id,p.slug,p.categoryId || null,p.price || 0,p.stock || 0,p.published === true,json(p),asDate(p.updatedAt)]);
  }
  const customerIds = new Set();
  for (const u of list(snapshot.users)) {
    if (!u.id || customerIds.has(u.id)) continue;
    customerIds.add(u.id);
    await client.query('INSERT INTO customers(id,email,phone,data) VALUES($1,$2,$3,$4::jsonb)',
      [u.id,u.email || null,u.phone || null,json(u)]);
  }
  const staffEmails = new Set();
  for (const s of list(snapshot.staff)) {
    const email = String(s.email || '').toLowerCase();
    if (!s.id || !email || staffEmails.has(email)) continue;
    staffEmails.add(email);
    await client.query('INSERT INTO staff(id,email,role,data) VALUES($1,$2,$3,$4::jsonb)',
      [s.id,email,s.role || null,json(s)]);
  }
  for (const o of snapshot.orders) {
    let customerId = o.userId || null;
    if (!customerId && o.customer) {
      customerId = 'guest_' + o.id;
      await client.query('INSERT INTO customers(id,email,phone,data) VALUES($1,$2,$3,$4::jsonb)',
        [customerId,o.customer.email || null,o.customer.phone || null,json(o.customer)]);
    }
    await client.query('INSERT INTO orders(id,number,customer_id,status,payment_status,total_ugx,created_at,data) VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb)',
      [o.id,o.number,customerId,o.status || 'pending',o.paymentStatus || 'pending',o.total || 0,asDate(o.createdAt),json(o)]);
    for (const item of list(o.items)) {
      await client.query('INSERT INTO order_items(order_id,product_id,qty,unit_price_ugx,data) VALUES($1,$2,$3,$4,$5::jsonb)',
        [o.id,item.productId || null,item.qty,item.price || 0,json(item)]);
    }
    for (const payment of list(o.payments)) {
      await client.query('INSERT INTO payments(id,order_id,provider,status,amount_ugx,provider_reference,data) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb)',
        [payment.id || 'pay_' + o.id + '_' + crypto.randomBytes(4).toString('hex'),o.id,
         payment.provider || payment.method || null,payment.status || 'pending',payment.amount || 0,
         payment.reference || null,json(payment)]);
    }
  }
  for (const m of list(snapshot.stockMovements)) {
    await client.query('INSERT INTO inventory_movements(id,product_id,delta,created_at,data) VALUES($1,$2,$3,$4,$5::jsonb)',
      [m.id,m.productId || null,m.delta || 0,asDate(m.at),json(m)]);
  }
  await client.query('INSERT INTO app_state(id,payload) VALUES(1,$1::jsonb)', [json(snapshot)]);
  await client.query("INSERT INTO app_migrations(version,name) VALUES(1,'json_snapshot_to_relational_projection') ON CONFLICT(version) DO UPDATE SET name=EXCLUDED.name, applied_at=now()");
  const result = await client.query('SELECT (SELECT count(*)::int FROM categories) categories,(SELECT count(*)::int FROM products) products,(SELECT count(*)::int FROM orders) orders,(SELECT count(*)::int FROM order_items) order_items,(SELECT count(*)::int FROM payments) payments,(SELECT count(*)::int FROM inventory_movements) inventory_movements');
  const expected = { categories:snapshot.categories.length, products:snapshot.products.length, orders:snapshot.orders.length,
    order_items:list(snapshot.orders).reduce((n,o)=>n+list(o.items).length,0),
    payments:list(snapshot.orders).reduce((n,o)=>n+list(o.payments).length,0),
    inventory_movements:list(snapshot.stockMovements).length };
  for (const [key,value] of Object.entries(expected)) if (result.rows[0][key] !== value) throw new Error('Count mismatch for '+key);
  await client.query('COMMIT');
  console.log(JSON.stringify({ imported:true, source, expected, actual:result.rows[0] },null,2));
} catch (error) {
  await client.query('ROLLBACK').catch(()=>{});
  throw error;
} finally {
  client.release();
  await pool.end();
}
