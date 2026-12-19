// End-to-end smoke tests for Asaba Classic Supermarket.
// Runs the real server against a throwaway DATA_DIR — no dependencies.
//
//   node --test tests/
//
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.TEST_PORT || 3999);
const BASE = `http://127.0.0.1:${PORT}`;

let child;
let dataDir;
let adminCookie = '';
let customerCookie = '';

async function readSnapshot() {
  if (process.env.DATABASE_URL) {
    const pg = await import('pg');
    const pool = new pg.default.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
    try {
      const result = await pool.query('SELECT payload FROM app_state WHERE id=1');
      return result.rows[0]?.payload;
    } finally {
      await pool.end();
    }
  }
  return JSON.parse(fs.readFileSync(path.join(dataDir, 'db.json'), 'utf8'));
}

// A throwaway password for the admin seeded into this run's temp DATA_DIR, so
// the test never contains a credential literal.
const ADMIN_EMAIL = 'admin@asabaclassic.local';
const ADMIN_PASSWORD = randomUUID();

const setCookie = (res) => (res.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');

async function get(pathname, cookie = '') {
  return fetch(BASE + pathname, { headers: cookie ? { cookie } : {}, redirect: 'manual' });
}

async function postForm(pathname, data, cookie = '') {
  return fetch(BASE + pathname, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', ...(cookie ? { cookie } : {}) },
    body: new URLSearchParams(data),
    redirect: 'manual',
  });
}

async function postJson(pathname, data, cookie = '') {
  const res = await fetch(BASE + pathname, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(data),
  });
  return { res, body: await res.json().catch(() => ({})) };
}

async function adminJson(pathname, method = 'GET', data) {
  const res = await fetch(BASE + pathname, {
    method,
    headers: { 'content-type': 'application/json', cookie: adminCookie },
    body: data ? JSON.stringify(data) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'asaba-smoke-'));
  child = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, ADMIN_EMAIL, ADMIN_PASSWORD },
    stdio: 'ignore',
  });
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(BASE + '/');
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('server did not start');
});

after(() => {
  child?.kill('SIGKILL');
  if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true });
});

test('security headers are present and cross-origin writes are rejected', async () => {
  const page = await get('/');
  assert.equal(page.headers.get('x-frame-options'), 'DENY');
  assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
  const blocked = await fetch(BASE + '/contact', {
    method: 'POST',
    headers: { origin: 'https://attacker.example', 'content-type': 'application/x-www-form-urlencoded' },
    body: 'name=Bad&phone=0700000000&message=blocked',
  });
  assert.equal(blocked.status, 403);
});

test('storefront pages render and checkout clearly identifies manual payment', async () => {
  for (const p of ['/', '/shop', '/categories', '/offers', '/about', '/contact', '/find-us', '/cart', '/checkout', '/faq', '/delivery', '/privacy', '/terms', '/track']) {
    const res = await get(p);
    assert.equal(res.status, 200, `${p} should render`);
    if (p === '/checkout') {
      const html = await res.text();
      assert.match(html, /does not collect money or process online payments/i);
      assert.match(html, /value="cash_on_delivery" checked/);
      assert.match(html, /Mobile Money \(manual\)/);
    }
  }
});

test('product page shows no fabricated reviews', async () => {
  const res = await get('/product/fresh-apples-1kg');
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /Fresh Apples 1kg/);
  assert.match(html, /No customer reviews yet/);
  assert.doesNotMatch(html, /Amina K\./);
});

test('search API returns matching products', async () => {
  const res = await get('/api/search?q=apple');
  const body = await res.json();
  assert.ok(body.results.length >= 1);
  assert.ok(body.results.every((p) => p.slug && p.name));
});

test('customer can register and submit a moderated review', async () => {
  const reg = await postJson('/api/auth/register', {
    name: 'Smoke Customer',
    email: 'smoke@example.com',
    phone: '0700000001',
    password: 'Password12345',
  });
  assert.equal(reg.res.status, 200);
  customerCookie = setCookie(reg.res);
  assert.ok(customerCookie.includes('asaba_user'));

  const review = await postJson('/api/products/prd_001/reviews', { rating: 5, text: 'Very fresh and well packed.' }, customerCookie);
  assert.equal(review.res.status, 200);

  const dupe = await postJson('/api/products/prd_001/reviews', { rating: 4, text: 'Second review should be rejected.' }, customerCookie);
  assert.equal(dupe.res.status, 409);

  // Not visible on the product page until a staff member approves it.
  const page = await (await get('/product/fresh-apples-1kg')).text();
  assert.doesNotMatch(page, /Very fresh and well packed/);
});

test('admin signs in and sees live statistics', async () => {
  const login = await postForm('/admin/login', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  assert.equal(login.status, 303);
  adminCookie = setCookie(login);
  assert.ok(adminCookie.includes('asaba_admin'));

  const stats = await adminJson('/api/admin/stats');
  assert.equal(stats.status, 200);
  assert.equal(stats.body.products, 47);
  assert.equal(stats.body.orders, 0);
});

test('admin can approve a review and publish it', async () => {
  const list = await adminJson('/api/admin/reviews');
  assert.equal(list.status, 200);
  assert.equal(list.body.reviews.length, 1);
  const id = list.body.reviews[0].id;
  const approve = await adminJson(`/api/admin/reviews/${id}`, 'PATCH', { approved: true });
  assert.equal(approve.status, 200);
  const page = await (await get('/product/fresh-apples-1kg')).text();
  assert.match(page, /Very fresh and well packed/);
  assert.match(page, /Smoke Customer/);
  // This reviewer has not ordered the product, so it must not claim a verified purchase.
  assert.doesNotMatch(page, /Verified purchase/);
});

test('admin product CRUD records stock movements', async () => {
  const created = await adminJson('/api/admin/products', 'POST', {
    name: 'Smoke Test Product',
    categoryId: 'cat_snacks',
    price: 1500,
    stock: 4,
    description: 'Temporary product used by the smoke test.',
  });
  assert.equal(created.status, 200);
  const id = created.body.product.id;

  const adjusted = await adminJson(`/api/admin/products/${id}/stock`, 'POST', { delta: 6, reason: 'Smoke restock' });
  assert.equal(adjusted.status, 200);
  assert.equal(adjusted.body.product.stock, 10);

  const tooMuch = await adminJson(`/api/admin/products/${id}/stock`, 'POST', { delta: -99, reason: 'Smoke' });
  assert.equal(tooMuch.status, 400);

  const movements = await adminJson('/api/admin/stock-movements');
  assert.ok(movements.body.movements.some((m) => m.productId === id && m.reason === 'Smoke restock'));

  const removed = await adminJson(`/api/admin/products/${id}`, 'DELETE');
  assert.equal(removed.status, 200);
});

test('category delete is refused while products use it', async () => {
  const res = await adminJson('/api/admin/categories/cat_snacks', 'DELETE');
  assert.equal(res.status, 409);
});

test('checkout creates a real order, prices it on the server and reserves stock', async () => {
  const before = (await readSnapshot()).products.find((p) => p.id === 'prd_001').stock;
  const res = await postForm('/checkout', {
    items: JSON.stringify([{ id: 'prd_001', qty: 2 }]),
    name: 'Smoke Buyer',
    phone: '0772000111',
    fulfilment: 'pickup',
  });
  assert.equal(res.status, 303);
  const location = res.headers.get('location');
  assert.match(location, /^\/order\/ASB-/);

  const db = await readSnapshot();
  const order = db.orders[0];
  assert.equal(order.items.length, 1);
  assert.equal(order.total, order.subtotal);
  assert.equal(order.paymentMethod, 'cash_on_delivery');
  assert.equal(order.paymentStatus, 'pending');
  assert.equal(order.statusHistory.length, 1);
  assert.equal(db.products.find((p) => p.id === 'prd_001').stock, before - 2);

  const accessToken = new URL(location, BASE).searchParams.get('access');
  const privatePage = await get(`/order/${order.number}`);
  assert.equal(privatePage.status, 404);
  const confirmation = await get(`/order/${order.number}?access=${accessToken}`);
  assert.equal(confirmation.status, 200);
  assert.match(await confirmation.text(), /Order received/);

  const trackWithoutPhone = await get(`/track?order=${order.number}`);
  assert.doesNotMatch(await trackWithoutPhone.text(), /Order received/);
  const track = await get(`/track?order=${order.number}&phone=0111`);
  assert.equal(track.status, 200);
  assert.match(await track.text(), /Order received/);
});

test('checkout refuses quantities above stock and asks for details', async () => {
  const over = await postForm('/checkout', {
    items: JSON.stringify([{ id: 'prd_001', qty: 99 }]),
    name: 'Smoke Buyer',
    phone: '0772000111',
    fulfilment: 'pickup',
    paymentMethod: 'cash_on_delivery',
  });
  assert.equal(over.headers.get('location'), '/cart?adjusted=1');

  const missing = await postForm('/checkout', { items: JSON.stringify([{ id: 'prd_001', qty: 1 }]), name: '', phone: '1' });
  assert.equal(missing.headers.get('location'), '/checkout?error=details');
});

test('order status changes are recorded and cancellation returns stock', async () => {
  const orders = await adminJson('/api/admin/orders');
  const order = orders.body.orders[0];
  const stockBefore = (await readSnapshot()).products.find((p) => p.id === 'prd_001').stock;

  const assigned = await adminJson(`/api/admin/orders/${order.id}`, 'PATCH', { assignedTo: 'Rider A', adminNotes: 'Call on arrival' });
  assert.equal(assigned.body.order.assignedTo, 'Rider A');
  assert.equal(assigned.body.order.adminNotes, 'Call on arrival');

  await adminJson(`/api/admin/orders/${order.id}`, 'PATCH', { status: 'processing' });
  const cancelled = await adminJson(`/api/admin/orders/${order.id}`, 'PATCH', { status: 'cancelled' });
  assert.equal(cancelled.status, 200);
  assert.deepEqual(cancelled.body.order.statusHistory.map((h) => h.status), ['pending', 'processing', 'cancelled']);

  const stockAfter = (await readSnapshot()).products.find((p) => p.id === 'prd_001').stock;
  assert.equal(stockAfter, stockBefore + 2);

  const reopen = await adminJson(`/api/admin/orders/${order.id}`, 'PATCH', { status: 'pending' });
  assert.equal(reopen.status, 409);
});

test('concurrent checkout requests cannot oversell inventory', async () => {
  const before = await readSnapshot();
  const initialStock = before.products.find((p) => p.id === 'prd_001').stock;
  const beforeOrders = before.orders.length;
  assert.ok(initialStock >= 6);

  const payload = {
    items: JSON.stringify([{ id: 'prd_001', qty: 6 }]),
    name: 'Concurrent Buyer',
    phone: '0700000111',
    email: 'concurrent@example.test',
    fulfilment: 'pickup',
    paymentMethod: 'cash_on_delivery',
  };
  const results = await Promise.all([postForm('/checkout', payload), postForm('/checkout', payload)]);
  const locations = results.map((r) => r.headers.get('location') || '');
  assert.equal(locations.filter((v) => v.startsWith('/order/')).length, 1);
  assert.equal(locations.filter((v) => v === '/cart?adjusted=1').length, 1);

  const after = await readSnapshot();
  assert.equal(after.orders.length, beforeOrders + 1);
  assert.equal(after.products.find((p) => p.id === 'prd_001').stock, initialStock - 6);
  const created = after.orders.find((o) => !before.orders.some((old) => old.id === o.id));
  assert.ok(created);
  const cancelled = await adminJson(`/api/admin/orders/${created.id}`, 'PATCH', { status: 'cancelled' });
  assert.equal(cancelled.status, 200);
  const restored = await readSnapshot();
  assert.equal(restored.products.find((p) => p.id === 'prd_001').stock, initialStock);
});

test('role permissions are enforced on the server', async () => {
  const created = await adminJson('/api/admin/staff', 'POST', {
    name: 'Smoke Support',
    email: 'support@example.com',
    password: 'SupportPass123',
    role: 'customer_support',
  });
  assert.equal(created.status, 200);

  const login = await postForm('/admin/login', { email: 'support@example.com', password: 'SupportPass123' });
  const supportCookie = setCookie(login);

  const orders = await fetch(BASE + '/api/admin/orders', { headers: { cookie: supportCookie } });
  assert.equal(orders.status, 200);

  const products = await fetch(BASE + '/api/admin/products', { headers: { cookie: supportCookie } });
  assert.equal(products.status, 403);

  const settings = await fetch(BASE + '/api/admin/settings', { headers: { cookie: supportCookie } });
  assert.equal(settings.status, 403);
});

test('contact form stores a message for staff', async () => {
  const res = await postForm('/contact', { name: 'Smoke Visitor', phone: '0700000002', subject: 'Product enquiry', message: 'Do you stock brown bread?' });
  assert.equal(res.status, 303);
  const messages = await adminJson('/api/admin/messages');
  assert.ok(messages.body.messages.some((m) => m.message === 'Do you stock brown bread?'));
});

test('PostgreSQL normalized projection matches the committed application snapshot', { skip: !process.env.DATABASE_URL }, async () => {
  const snapshot = await readSnapshot();
  const pg = await import('pg');
  const pool = new pg.default.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    const counts = await pool.query(`
      SELECT
        (SELECT count(*)::int FROM categories) AS categories,
        (SELECT count(*)::int FROM products) AS products,
        (SELECT count(*)::int FROM orders) AS orders,
        (SELECT count(*)::int FROM order_items) AS order_items,
        (SELECT count(*)::int FROM payments) AS payments,
        (SELECT count(*)::int FROM inventory_movements) AS inventory_movements
    `);
    const row = counts.rows[0];
    assert.equal(row.categories, snapshot.categories.length);
    assert.equal(row.products, snapshot.products.length);
    assert.equal(row.orders, snapshot.orders.length);
    assert.equal(row.order_items, snapshot.orders.reduce((n, order) => n + (order.items || []).length, 0));
    assert.equal(row.payments, snapshot.orders.reduce((n, order) => n + (order.payments || []).length, 0));
    assert.equal(row.inventory_movements, snapshot.stockMovements.length);

    const products = await pool.query('SELECT id, stock FROM products ORDER BY id');
    for (const product of products.rows) {
      assert.equal(product.stock, snapshot.products.find((item) => item.id === product.id)?.stock);
    }
  } finally {
    await pool.end();
  }
});

test('PostgreSQL application state survives a server restart', { skip: !process.env.DATABASE_URL }, async () => {
  const before = await readSnapshot();
  const previous = child;
  await new Promise((resolve) => {
    if (previous.exitCode !== null || previous.signalCode !== null) return resolve();
    previous.once('exit', resolve);
    previous.kill('SIGTERM');
  });

  child = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, ADMIN_EMAIL, ADMIN_PASSWORD },
    stdio: 'ignore',
  });
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      const response = await fetch(BASE + '/');
      if (response.ok) { ready = true; break; }
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  assert.equal(ready, true, 'server should restart successfully against the existing PostgreSQL database');
  const after = await readSnapshot();
  assert.equal(after.orders.length, before.orders.length);
  assert.equal(after.products.length, before.products.length);
  assert.deepEqual(after.orders.map((order) => order.id), before.orders.map((order) => order.id));
});

test('protected staff pages redirect anonymous visitors', async () => {
  const res = await get('/admin');
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '/admin/login');
  const api = await fetch(BASE + '/api/admin/stats');
  assert.equal(api.status, 401);
});
