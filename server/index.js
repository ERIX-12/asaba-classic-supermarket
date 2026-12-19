// Asaba Classic Supermarket — Node.js HTTP server with PostgreSQL persistence.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

import {
  db,
  save,
  settings,
  publishedProducts,
  recordStock,
  createOrder,
  findDiscount,
  orderByNumber,
  nextId,
  audit,
  now,
  slugify,
  replaceCache,
} from './data.js';
import { initPostgres, withPostgresRequest, commitPostgresRequest, closePostgres } from './postgres.js';
import * as pages from './pages.js';
import { esc, money } from './layout.js';
import { adminLoginPage, adminDashboardPage } from './admin.js';
import {
  hashPassword,
  verifyPassword,
  sign,
  currentUser,
  currentAdmin,
  can,
  cookie,
  clearCookie,
  seedAdmin,
} from './auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PUBLIC = path.join(ROOT, 'public');
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, '.data');
const UPLOADS = path.join(DATA_DIR, 'uploads');
const PORT = parseInt(process.env.PORT || '3000', 10);

if (!fs.existsSync(UPLOADS)) fs.mkdirSync(UPLOADS, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

/* ------------------------------ helpers ------------------------------ */

async function send(res, status, body, headers = {}) {
  await commitPostgresRequest();
  if (res.writableEnded || res.destroyed) return;
  res.writeHead(status, { 'X-Content-Type-Options': 'nosniff', ...headers });
  res.end(body);
}
async function html(res, body, status = 200, headers = {}) {
  return send(res, status, body, { 'Content-Type': 'text/html; charset=utf-8', ...headers });
}
async function json(res, data, status = 200, headers = {}) {
  return send(res, status, JSON.stringify(data), { 'Content-Type': 'application/json; charset=utf-8', ...headers });
}
async function redirect(res, location, headers = {}) {
  await commitPostgresRequest();
  if (res.writableEnded || res.destroyed) return;
  res.writeHead(303, { Location: location, ...headers });
  res.end();
}

function readBody(req, limit = 1_000_000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function parseForm(req, limit) {
  const raw = await readBody(req, limit);
  const ct = (req.headers['content-type'] || '').split(';')[0].trim();
  if (ct === 'application/json') {
    try {
      return JSON.parse(raw || '{}');
    } catch {
      return {};
    }
  }
  const out = {};
  const params = new URLSearchParams(raw);
  for (const [k, v] of params) out[k] = v;
  return out;
}

function serveFile(res, filePath, cache = false) {
  fs.readFile(filePath, (err, buf) => {
    if (err) return send(res, 404, 'Not found', { 'Content-Type': 'text/plain' });
    const ext = path.extname(filePath).toLowerCase();
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream' };
    if (cache) headers['Cache-Control'] = 'public, max-age=86400';
    send(res, 200, buf, headers);
  });
}

const rateBuckets = new Map();
function rateLimit(req, key, max = 30, windowMs = 10 * 60 * 1000) {
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || 'unknown';
  const id = `${key}:${ip}`;
  const nowMs = Date.now();
  const b = rateBuckets.get(id) || { count: 0, reset: nowMs + windowMs };
  if (nowMs > b.reset) {
    b.count = 0;
    b.reset = nowMs + windowMs;
  }
  b.count++;
  rateBuckets.set(id, b);
  return b.count <= max;
}

function isEmail(v) {
  return typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 160;
}
function clean(v, max = 200) {
  return String(v || '').trim().slice(0, max);
}

/* ------------------------------ admin API ------------------------------ */

function requireAdmin(req, res, permission = null) {
  const admin = currentAdmin(req);
  if (!admin) {
    json(res, { error: 'Unauthorized' }, 401);
    return null;
  }
  if (permission && !can(admin, permission)) {
    json(res, { error: 'Your role does not allow this action.' }, 403);
    return null;
  }
  return admin;
}

function adminStats(days = 7) {
  const d = db();
  const threshold = d.settings.lowStockThreshold || 6;
  const valid = d.orders.filter((o) => o.status !== 'cancelled');
  const revenue = valid.reduce((s, o) => s + (o.total || 0), 0);
  const paidRevenue = valid.filter((o) => o.paymentStatus === 'paid').reduce((s, o) => s + (o.total || 0), 0);
  const pending = d.orders.filter((o) => o.status === 'pending').length;
  const completed = d.orders.filter((o) => o.status === 'delivered').length;
  const lowStock = d.products.filter((p) => p.stock > 0 && p.stock <= threshold);
  const outStock = d.products.filter((p) => p.stock <= 0);

  const trend = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = new Date();
    day.setHours(0, 0, 0, 0);
    day.setDate(day.getDate() - i);
    const next = new Date(day);
    next.setDate(next.getDate() + 1);
    const inDay = d.orders.filter(
      (o) => o.status !== 'cancelled' && new Date(o.createdAt) >= day && new Date(o.createdAt) < next,
    );
    trend.push({
      label: day.toLocaleDateString('en-GB', days > 14 ? { day: 'numeric', month: 'short' } : { weekday: 'short' }),
      total: inDay.reduce((s, o) => s + (o.total || 0), 0),
      orders: inDay.length,
    });
  }

  return {
    revenue,
    paidRevenue,
    orders: d.orders.length,
    customers: d.users.length,
    pending,
    completed,
    products: d.products.length,
    lowStock: lowStock.length + outStock.length,
    lowStockItems: [...lowStock, ...outStock].slice(0, 8).map((p) => ({ id: p.id, name: p.name, stock: p.stock })),
    recentOrders: d.orders.slice(0, 6).map((o) => ({
      id: o.id,
      number: o.number,
      name: o.customer.name,
      total: o.total,
      status: o.status,
      createdAt: o.createdAt,
    })),
    days: trend,
    messages: d.messages.length,
    unreadMessages: d.messages.filter((m) => !m.read).length,
    pendingReviews: d.reviews.filter((r) => !r.approved).length,
  };
}

/** Reads and normalises an integer field, clamped to a safe range. */
function int(v, min = 0, max = 10_000_000) {
  const n = parseInt(v, 10);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
}

/* ------------------------------ routing ------------------------------ */

const server = http.createServer((req, res) => withPostgresRequest(req, async () => {
  let url;
  try {
    url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  } catch {
    return send(res, 400, 'Bad request');
  }
  const pathname = decodeURIComponent(url.pathname);
  const method = req.method || 'GET';
  const query = url.searchParams;

  // Baseline browser security headers. TLS is terminated at the reverse proxy in production.
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  // Same-origin validation for browser state-changing requests (defence in depth with SameSite cookies).
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const origin = req.headers.origin;
    if (origin) {
      let parsedOrigin;
      try { parsedOrigin = new URL(origin); } catch { return send(res, 403, 'Invalid request origin'); }
      if (parsedOrigin.host !== req.headers.host || !['http:', 'https:'].includes(parsedOrigin.protocol)) {
        return send(res, 403, 'Cross-origin request blocked');
      }
    }
    if (req.headers['sec-fetch-site'] === 'cross-site') return send(res, 403, 'Cross-site request blocked');
  }

  try {
    // ---- static assets ----
    if (pathname.startsWith('/css/') || pathname.startsWith('/js/') || pathname.startsWith('/img/')) {
      const rel = pathname.replace(/^\/+/, '');
      const file = path.join(PUBLIC, rel);
      if (!file.startsWith(PUBLIC)) return send(res, 403, 'Forbidden');
      return serveFile(res, file, pathname.startsWith('/img/') && process.env.BASE44_PREVIEW_MODE !== '1');
    }
    if (pathname.startsWith('/uploads/')) {
      const name = path.basename(pathname);
      const file = path.join(UPLOADS, name);
      if (!file.startsWith(UPLOADS)) return send(res, 403, 'Forbidden');
      return serveFile(res, file, true);
    }

    // ---- SEO ----
    if (pathname === '/robots.txt') {
      return send(res, 200, `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /account\nDisallow: /checkout\nDisallow: /cart\nDisallow: /wishlist\nDisallow: /order/\nSitemap: /sitemap.xml\n`, {
        'Content-Type': 'text/plain; charset=utf-8',
      });
    }
    if (pathname === '/sitemap.xml') {
      const base = `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers.host || 'localhost'}`;
      const staticPaths = ['/', '/shop', '/categories', '/offers', '/about', '/contact', '/find-us', '/faq', '/delivery', '/privacy', '/terms'];
      const urls = staticPaths.map((p) => `${base}${p}`);
      for (const p of publishedProducts()) urls.push(`${base}/product/${p.slug}`);
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
        .map((u) => `  <url><loc>${esc(u)}</loc></url>`)
        .join('\n')}\n</urlset>`;
      return send(res, 200, xml, { 'Content-Type': 'application/xml; charset=utf-8' });
    }
    if (pathname === '/manifest.webmanifest') {
      return json(res, {
        name: 'Asaba Classic Supermarket',
        short_name: 'Asaba Classic',
        start_url: '/',
        display: 'standalone',
        background_color: '#F8F8F1',
        theme_color: '#164B35',
        icons: [{ src: '/img/app-icon.svg', sizes: 'any', type: 'image/svg+xml' }],
      }, 200, { 'Content-Type': 'application/manifest+json' });
    }

    // ---- public APIs ----
    if (pathname === '/api/search' && method === 'GET') {
      const q = (query.get('q') || '').toLowerCase().trim();
      if (!q) return json(res, { results: [] });
      const results = publishedProducts()
        .filter((p) => p.name.toLowerCase().includes(q) || p.brand.toLowerCase().includes(q))
        .slice(0, 6)
        .map((p) => ({ id: p.id, slug: p.slug, name: p.name, price: p.price, image: p.image, brand: p.brand }));
      return json(res, { results });
    }

    if (pathname === '/api/newsletter' && method === 'POST') {
      if (!rateLimit(req, 'newsletter', 20)) return json(res, { error: 'Too many requests' }, 429);
      const body = await parseForm(req);
      if (!isEmail(body.email)) return json(res, { error: 'Enter a valid email address' }, 400);
      const d = db();
      if (!d.subscribers.some((s) => s.email === body.email.toLowerCase())) {
        d.subscribers.unshift({ id: nextId('sub'), email: body.email.toLowerCase(), at: now() });
        save();
      }
      return json(res, { ok: true });
    }

    // ---- customer auth ----
    if (pathname === '/api/auth/register' && method === 'POST') {
      if (!rateLimit(req, 'register', 15)) return json(res, { error: 'Too many attempts. Please try again later.' }, 429);
      const b = await parseForm(req);
      if (!b.name || !isEmail(b.email) || !b.password || String(b.password).length < 8) {
        return json(res, { error: 'Provide a name, a valid email and a password of at least 8 characters.' }, 400);
      }
      const d = db();
      if (d.users.some((u) => u.email === b.email.toLowerCase())) {
        return json(res, { error: 'An account with that email already exists.' }, 409);
      }
      const { salt, hash } = hashPassword(b.password);
      const user = {
        id: nextId('usr'),
        name: clean(b.name, 120),
        email: b.email.toLowerCase(),
        phone: clean(b.phone, 40),
        salt,
        hash,
        createdAt: now(),
      };
      d.users.push(user);
      save();
      audit('user.registered', { id: user.id });
      const token = sign({ kind: 'user', uid: user.id });
      return json(res, { ok: true, name: user.name }, 200, { 'Set-Cookie': cookie('asaba_user', token) });
    }

    if (pathname === '/api/auth/login' && method === 'POST') {
      if (!rateLimit(req, 'login', 20)) return json(res, { error: 'Too many attempts. Please try again later.' }, 429);
      const b = await parseForm(req);
      const user = db().users.find((u) => u.email === String(b.email || '').toLowerCase());
      if (!user || !verifyPassword(b.password, user.salt, user.hash)) {
        return json(res, { error: 'Incorrect email or password.' }, 401);
      }
      const token = sign({ kind: 'user', uid: user.id });
      return json(res, { ok: true, name: user.name }, 200, { 'Set-Cookie': cookie('asaba_user', token) });
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      return json(res, { ok: true }, 200, { 'Set-Cookie': clearCookie('asaba_user') });
    }

    // ---- customer account ----
    if (pathname === '/api/account/profile' && method === 'POST') {
      const user = currentUser(req);
      if (!user) return json(res, { error: 'Please sign in.' }, 401);
      const b = await parseForm(req);
      if (!clean(b.name, 120)) return json(res, { error: 'Your name cannot be empty.' }, 400);
      user.name = clean(b.name, 120);
      user.phone = clean(b.phone, 40);
      save();
      audit('user.profile_updated', { id: user.id });
      return json(res, { ok: true, name: user.name });
    }

    if (pathname === '/api/account/password' && method === 'POST') {
      const user = currentUser(req);
      if (!user) return json(res, { error: 'Please sign in.' }, 401);
      if (!rateLimit(req, 'password', 10)) return json(res, { error: 'Too many attempts. Please try again later.' }, 429);
      const b = await parseForm(req);
      if (!verifyPassword(b.current, user.salt, user.hash)) {
        return json(res, { error: 'Your current password is incorrect.' }, 401);
      }
      if (!b.next || String(b.next).length < 8) {
        return json(res, { error: 'Choose a new password of at least 8 characters.' }, 400);
      }
      const { salt, hash } = hashPassword(b.next);
      user.salt = salt;
      user.hash = hash;
      audit('user.password_changed', { id: user.id });
      save();
      return json(res, { ok: true });
    }

    if (pathname === '/api/account/addresses' && method === 'POST') {
      const user = currentUser(req);
      if (!user) return json(res, { error: 'Please sign in.' }, 401);
      const b = await parseForm(req);
      if (!clean(b.line, 200)) return json(res, { error: 'Enter a delivery address.' }, 400);
      user.addresses = user.addresses || [];
      const address = {
        id: nextId('adr'),
        label: clean(b.label, 40) || 'Address',
        line: clean(b.line, 200),
        area: clean(b.area, 120),
        phone: clean(b.phone, 40) || user.phone || '',
      };
      user.addresses.push(address);
      save();
      return json(res, { ok: true, address });
    }

    const addressMatch = pathname.match(/^\/api\/account\/addresses\/([\w-]+)$/);
    if (addressMatch && method === 'DELETE') {
      const user = currentUser(req);
      if (!user) return json(res, { error: 'Please sign in.' }, 401);
      user.addresses = (user.addresses || []).filter((a) => a.id !== addressMatch[1]);
      save();
      return json(res, { ok: true });
    }

    if (pathname === '/api/auth/reset-request' && method === 'POST') {
      if (!rateLimit(req, 'reset', 8)) return json(res, { error: 'Too many requests. Please try again later.' }, 429);
      const b = await parseForm(req);
      const user = db().users.find((u) => u.email === String(b.email || '').toLowerCase().trim());
      if (user) {
        user.resetToken = crypto.randomBytes(24).toString('hex');
        user.resetExpires = Date.now() + 60 * 60 * 1000;
        audit('user.reset_requested', { id: user.id });
        save();
      }
      // Same answer either way so the form cannot be used to discover accounts.
      return json(res, { ok: true });
    }

    // ---- product reviews ----
    const reviewPost = pathname.match(/^\/api\/products\/([\w-]+)\/reviews$/);
    if (reviewPost && method === 'POST') {
      const user = currentUser(req);
      if (!user) return json(res, { error: 'Please sign in to write a review.' }, 401);
      if (!rateLimit(req, 'review', 10)) return json(res, { error: 'Too many reviews. Please try again later.' }, 429);
      const b = await parseForm(req);
      const rating = int(b.rating, 1, 5);
      const text = clean(b.text, 800);
      if (!rating || text.length < 10) {
        return json(res, { error: 'Choose a rating and write at least 10 characters.' }, 400);
      }
      const d = db();
      const p = d.products.find((x) => x.id === reviewPost[1] && x.published);
      if (!p) return json(res, { error: 'Product not found.' }, 404);
      if (d.reviews.some((r) => r.productId === p.id && r.userId === user.id)) {
        return json(res, { error: 'You have already reviewed this product.' }, 409);
      }
      const bought = d.orders.some(
        (o) => o.customer.email && o.customer.email.toLowerCase() === user.email && o.items.some((i) => i.productId === p.id),
      );
      d.reviews.unshift({
        id: nextId('rev'),
        productId: p.id,
        userId: user.id,
        name: user.name,
        rating,
        text,
        verified: bought,
        approved: false,
        date: now(),
      });
      audit('review.submitted', { productId: p.id, rating });
      save();
      return json(res, { ok: true, message: 'Thank you — your review is awaiting approval.' });
    }

    if (pathname === '/reset' && method === 'POST') {
      if (!rateLimit(req, 'reset', 10)) return html(res, pages.resetPassword('', 'Too many attempts. Please try again later.'), 429);
      const b = await parseForm(req);
      const user = db().users.find(
        (u) => u.resetToken && u.resetToken === String(b.token || '') && u.resetExpires > Date.now(),
      );
      if (!user) return html(res, pages.resetPassword('', 'That reset link has expired or is not valid.'), 400);
      if (!b.password || String(b.password).length < 8) {
        return html(res, pages.resetPassword(b.token, 'Choose a password of at least 8 characters.'), 400);
      }
      const { salt, hash } = hashPassword(b.password);
      user.salt = salt;
      user.hash = hash;
      delete user.resetToken;
      delete user.resetExpires;
      audit('user.password_reset', { id: user.id });
      save();
      const token = sign({ kind: 'user', uid: user.id });
      return redirect(res, '/account', { 'Set-Cookie': cookie('asaba_user', token) });
    }

    // ---- admin auth ----
    if (pathname === '/admin/login' && method === 'POST') {
      if (!rateLimit(req, 'adminlogin', 15)) return html(res, adminLoginPage('Too many attempts. Please wait and try again.'), 429);
      const b = await parseForm(req);
      const staff = db().staff.find((u) => u.email === String(b.email || '').toLowerCase());
      if (!staff || !verifyPassword(b.password, staff.salt, staff.hash)) {
        audit('staff.login_failed', { email: String(b.email || '').slice(0, 80) });
        save();
        return html(res, adminLoginPage('Incorrect email or password.'), 401);
      }
      const token = sign({ kind: 'staff', uid: staff.id }, 1000 * 60 * 60 * 12);
      audit('staff.login', { id: staff.id });
      save();
      return redirect(res, '/admin', { 'Set-Cookie': cookie('asaba_admin', token, 60 * 60 * 12) });
    }
    if (pathname === '/admin/logout') {
      return redirect(res, '/admin/login', { 'Set-Cookie': clearCookie('asaba_admin') });
    }

    // ---- admin APIs ----
    if (pathname.startsWith('/api/admin/')) {
      if (pathname === '/api/admin/login' && method === 'POST') {
        if (!rateLimit(req, 'adminlogin', 15)) return json(res, { error: 'Too many attempts. Please wait and try again.' }, 429);
        const b = await parseForm(req);
        const staff = db().staff.find((u) => u.email === String(b.email || '').toLowerCase());
        if (!staff || !verifyPassword(b.password, staff.salt, staff.hash)) {
          return json(res, { error: 'Incorrect email or password.' }, 401);
        }
        const token = sign({ kind: 'staff', uid: staff.id }, 1000 * 60 * 60 * 12);
        audit('staff.login', { id: staff.id });
        save();
        return json(res, { ok: true }, 200, { 'Set-Cookie': cookie('asaba_admin', token, 60 * 60 * 12) });
      }

      if (pathname === '/api/admin/stats' && method === 'GET') {
        const admin = requireAdmin(req, res);
        if (!admin) return;
        return json(res, adminStats(int(query.get('days'), 1, 90) || 7));
      }

      if (pathname === '/api/admin/me' && method === 'GET') {
        const admin = requireAdmin(req, res);
        if (!admin) return;
        return json(res, { name: admin.name, email: admin.email, role: admin.role });
      }

      if (pathname === '/api/admin/products' && method === 'GET') {
        const admin = requireAdmin(req, res, 'products');
        if (!admin) return;
        return json(res, {
          products: db().products.map((p) => ({ ...p, categoryName: (db().categories.find((c) => c.id === p.categoryId) || {}).name || '' })),
          categories: db().categories.map((c) => ({ id: c.id, name: c.name, active: c.active !== false })),
        });
      }

      if (pathname === '/api/admin/products' && method === 'POST') {
        const admin = requireAdmin(req, res, 'products');
        if (!admin) return;
        const b = await parseForm(req);
        const price = int(b.price);
        const stock = int(b.stock) ?? 0;
        if (!clean(b.name) || price === null || !b.categoryId) {
          return json(res, { error: 'Name, category and a valid price are required.' }, 400);
        }
        const cat = db().categories.find((c) => c.id === b.categoryId);
        if (!cat) return json(res, { error: 'Invalid category.' }, 400);
        const image = clean(b.image || '/img/shelves.jpg', 400);
        const product = {
          id: nextId('prd'),
          slug: `${slugify(b.name)}-${crypto.randomBytes(3).toString('hex')}`,
          sku: clean(b.sku, 40) || `ASB-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
          name: clean(b.name, 160),
          categoryId: cat.id,
          categorySlug: cat.slug,
          brand: clean(b.brand || 'Asaba Classic', 80),
          price,
          oldPrice: int(b.oldPrice) || null,
          image,
          images: [image, '/img/shelves.jpg'],
          description: clean(b.description || '', 1200),
          specs: { Origin: 'Uganda', Storage: 'Store in a cool, dry place', Unit: 'per pack' },
          stock,
          featured: !!b.featured,
          bestseller: !!b.bestseller,
          published: b.published === undefined ? true : !!b.published,
          createdAt: now(),
          updatedAt: now(),
        };
        db().products.unshift(product);
        if (stock > 0) recordStock(product, stock, 'Initial stock', admin.email);
        audit('product.created', { id: product.id, by: admin.email });
        save();
        return json(res, { ok: true, product });
      }

      const prodMatch = pathname.match(/^\/api\/admin\/products\/([\w-]+)$/);
      if (prodMatch && method === 'PATCH') {
        const admin = requireAdmin(req, res, 'products');
        if (!admin) return;
        const b = await parseForm(req);
        const p = db().products.find((x) => x.id === prodMatch[1]);
        if (!p) return json(res, { error: 'Product not found.' }, 404);
        if (b.name) p.name = clean(b.name, 160);
        if (b.sku) p.sku = clean(b.sku, 40);
        if (b.categoryId) {
          const cat = db().categories.find((c) => c.id === b.categoryId);
          if (cat) {
            p.categoryId = cat.id;
            p.categorySlug = cat.slug;
          }
        }
        if (b.brand) p.brand = clean(b.brand, 80);
        if (b.price !== undefined) p.price = int(b.price) ?? p.price;
        if (b.oldPrice !== undefined) p.oldPrice = int(b.oldPrice) || null;
        if (b.image) {
          p.image = clean(b.image, 400);
          p.images = [p.image, '/img/shelves.jpg'];
        }
        if (b.description !== undefined) p.description = clean(b.description, 1200);
        if (b.stock !== undefined) {
          const next = int(b.stock);
          if (next !== null && next !== p.stock) {
            const delta = next - p.stock;
            p.stock = next;
            recordStock(p, delta, clean(b.stockReason, 80) || 'Manual adjustment', admin.email);
          }
        }
        if (b.featured !== undefined) p.featured = !!b.featured;
        if (b.bestseller !== undefined) p.bestseller = !!b.bestseller;
        if (b.published !== undefined) p.published = !!b.published;
        p.updatedAt = now();
        audit('product.updated', { id: p.id, by: admin.email });
        save();
        return json(res, { ok: true, product: p });
      }

      if (prodMatch && method === 'DELETE') {
        const admin = requireAdmin(req, res, 'products');
        if (!admin) return;
        const d = db();
        const idx = d.products.findIndex((x) => x.id === prodMatch[1]);
        if (idx === -1) return json(res, { error: 'Product not found.' }, 404);
        const product = d.products[idx];
        const inOpenOrders = d.orders.filter(
          (o) => !['delivered', 'cancelled'].includes(o.status) && o.items.some((i) => i.productId === product.id),
        );
        if (inOpenOrders.length) {
          return json(res, { error: `This product is part of ${inOpenOrders.length} open order(s). Unpublish it instead of deleting.` }, 409);
        }
        d.products.splice(idx, 1);
        audit('product.deleted', { id: product.id, by: admin.email });
        save();
        return json(res, { ok: true });
      }

      if (prodMatch && method === 'GET') {
        const admin = requireAdmin(req, res, 'products');
        if (!admin) return;
        const p = db().products.find((x) => x.id === prodMatch[1]);
        if (!p) return json(res, { error: 'Product not found.' }, 404);
        return json(res, {
          product: p,
          movements: db().stockMovements.filter((m) => m.productId === p.id).slice(0, 20),
          reviews: db().reviews.filter((r) => r.productId === p.id),
        });
      }

      if (pathname === '/api/admin/orders' && method === 'GET') {
        const admin = requireAdmin(req, res, 'orders');
        if (!admin) return;
        return json(res, { orders: db().orders });
      }

      const ordMatch = pathname.match(/^\/api\/admin\/orders\/([\w-]+)$/);
      if (ordMatch && method === 'GET') {
        const admin = requireAdmin(req, res, 'orders');
        if (!admin) return;
        const o = db().orders.find((x) => x.id === ordMatch[1]);
        if (!o) return json(res, { error: 'Order not found.' }, 404);
        const customer = db().users.find((u) => u.email && u.email === (o.customer.email || '').toLowerCase());
        return json(res, { order: o, customer: customer ? { id: customer.id, name: customer.name, email: customer.email, phone: customer.phone, createdAt: customer.createdAt } : null });
      }

      if (ordMatch && method === 'PATCH') {
        const admin = requireAdmin(req, res, 'orders');
        if (!admin) return;
        const b = await parseForm(req);
        const o = db().orders.find((x) => x.id === ordMatch[1]);
        if (!o) return json(res, { error: 'Order not found.' }, 404);
        const validStatus = ['pending', 'confirmed', 'processing', 'ready_for_pickup', 'out_for_delivery', 'delivered', 'cancelled'];
        if (b.status && validStatus.includes(b.status) && b.status !== o.status) {
          if (o.status === 'cancelled') return json(res, { error: 'A cancelled order cannot be reopened.' }, 409);
          o.status = b.status;
          o.statusHistory = o.statusHistory || [];
          o.statusHistory.push({ status: b.status, at: now(), by: admin.email });
          if (b.status === 'cancelled') {
            // Return reserved stock to the shelf when an order is cancelled.
            for (const item of o.items) {
              const p = db().products.find((x) => x.id === item.productId);
              if (p) {
                p.stock += item.qty;
                recordStock(p, item.qty, `Order ${o.number} cancelled`, admin.email);
              }
            }
          }
        }
        if (b.paymentStatus && ['pending', 'paid', 'failed', 'refunded'].includes(b.paymentStatus)) {
          o.paymentStatus = b.paymentStatus;
          o.payments = o.payments || [];
          o.payments.push({ at: now(), status: b.paymentStatus, by: admin.email, method: o.paymentMethod });
        }
        if (b.assignedTo !== undefined) o.assignedTo = clean(b.assignedTo, 80);
        if (b.adminNotes !== undefined) o.adminNotes = clean(b.adminNotes, 500);
        o.updatedAt = now();
        audit('order.updated', { number: o.number, status: o.status, paymentStatus: o.paymentStatus, by: admin.email });
        save();
        return json(res, { ok: true, order: o });
      }

      if (pathname === '/api/admin/customers' && method === 'GET') {
        const admin = requireAdmin(req, res, 'customers');
        if (!admin) return;
        const d = db();
        return json(res, {
          customers: d.users.map((u) => {
            const orders = d.orders.filter((o) => o.customer.email && o.customer.email.toLowerCase() === u.email);
            return {
              id: u.id,
              name: u.name,
              email: u.email,
              phone: u.phone,
              createdAt: u.createdAt,
              orders: orders.length,
              spend: orders.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + (o.total || 0), 0),
              lastOrder: orders[0] ? orders[0].createdAt : null,
            };
          }),
        });
      }

      if (pathname === '/api/admin/reset-requests' && method === 'GET') {
        const admin = requireAdmin(req, res, 'customers');
        if (!admin) return;
        return json(res, {
          requests: db()
            .users.filter((u) => u.resetToken && u.resetExpires > Date.now())
            .map((u) => ({ id: u.id, name: u.name, email: u.email, expires: u.resetExpires, token: u.resetToken })),
        });
      }

      if (pathname === '/api/admin/messages' && method === 'GET') {
        const admin = requireAdmin(req, res, 'messages');
        if (!admin) return;
        return json(res, { messages: db().messages });
      }

      const msgMatch = pathname.match(/^\/api\/admin\/messages\/([\w-]+)$/);
      if (msgMatch && method === 'PATCH') {
        const admin = requireAdmin(req, res, 'messages');
        if (!admin) return;
        const b = await parseForm(req);
        const m = db().messages.find((x) => x.id === msgMatch[1]);
        if (!m) return json(res, { error: 'Message not found.' }, 404);
        if (b.read !== undefined) m.read = !!b.read;
        save();
        return json(res, { ok: true });
      }

      if (pathname === '/api/admin/settings' && method === 'GET') {
        const admin = requireAdmin(req, res, 'settings');
        if (!admin) return;
        return json(res, { settings: db().settings });
      }

      if (pathname === '/api/admin/settings' && method === 'POST') {
        const admin = requireAdmin(req, res, 'settings');
        if (!admin) return;
        const b = await parseForm(req);
        const s = db().settings;
        const stringFields = ['businessName', 'tagline', 'phone', 'phoneIntl', 'whatsapp', 'email', 'hours', 'town', 'country', 'landmark', 'address', 'mapQuery', 'mapLat', 'mapLng', 'placeId', 'announcement', 'aboutStory', 'mission', 'vision', 'deliveryNote', 'paymentNote'];
        for (const f of stringFields) if (b[f] !== undefined) s[f] = clean(b[f], 1200);
        if (b.deliveryFee !== undefined) s.deliveryFee = int(b.deliveryFee) ?? s.deliveryFee;
        if (b.freeDeliveryOver !== undefined) s.freeDeliveryOver = int(b.freeDeliveryOver) ?? s.freeDeliveryOver;
        if (b.lowStockThreshold !== undefined) s.lowStockThreshold = int(b.lowStockThreshold, 0, 1000) ?? s.lowStockThreshold;
        if (b.rating !== undefined) s.rating = Math.min(5, Math.max(0, parseFloat(b.rating) || 0));
        if (b.reviewCount !== undefined) s.reviewCount = int(b.reviewCount, 0, 100000) ?? s.reviewCount;
        if (b.mapVerified !== undefined) s.mapVerified = !!b.mapVerified;
        if (b.socials && typeof b.socials === 'object') s.socials = { ...s.socials, ...b.socials };
        if (b.promoBanner && typeof b.promoBanner === 'object') {
          s.promoBanner = { ...(s.promoBanner || {}), ...b.promoBanner };
          s.promoBanner.ctaHref = clean(s.promoBanner.ctaHref || '/offers', 200);
        }
        audit('settings.updated', { by: admin.email });
        save();
        return json(res, { ok: true, settings: s });
      }

      if (pathname === '/api/admin/upload' && method === 'POST') {
        const admin = requireAdmin(req, res, 'products');
        if (!admin) return;
        const b = await parseForm(req, 8_000_000);
        const dataUrl = String(b.dataUrl || '');
        const m = dataUrl.match(/^data:image\/(png|jpe?g|webp|gif);base64,([A-Za-z0-9+/=]+)$/);
        if (!m) return json(res, { error: 'Unsupported image format.' }, 400);
        const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
        const buf = Buffer.from(m[2], 'base64');
        if (buf.length > 5_000_000) return json(res, { error: 'Image must be under 5MB.' }, 400);
        const name = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
        fs.writeFileSync(path.join(UPLOADS, name), buf);
        return json(res, { ok: true, url: `/uploads/${name}` });
      }

      /* ---------------- categories ---------------- */

      if (pathname === '/api/admin/categories' && method === 'GET') {
        const admin = requireAdmin(req, res, 'categories');
        if (!admin) return;
        const d = db();
        return json(res, {
          categories: d.categories
            .slice()
            .sort((a, b) => (a.order || 0) - (b.order || 0))
            .map((c) => ({ ...c, productCount: d.products.filter((p) => p.categoryId === c.id).length })),
        });
      }

      if (pathname === '/api/admin/categories' && method === 'POST') {
        const admin = requireAdmin(req, res, 'categories');
        if (!admin) return;
        const b = await parseForm(req);
        const name = clean(b.name, 80);
        if (!name) return json(res, { error: 'Category name is required.' }, 400);
        const d = db();
        if (d.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
          return json(res, { error: 'A category with that name already exists.' }, 409);
        }
        const slug = slugify(name);
        const category = {
          id: nextId('cat'),
          slug,
          name,
          image: clean(b.image, 400) || '/img/shelves.jpg',
          blurb: clean(b.blurb, 200),
          order: d.categories.length,
          active: b.active === undefined ? true : !!b.active,
        };
        d.categories.push(category);
        audit('category.created', { id: category.id, by: admin.email });
        save();
        return json(res, { ok: true, category });
      }

      const catMatch = pathname.match(/^\/api\/admin\/categories\/([\w-]+)$/);
      if (catMatch && method === 'PATCH') {
        const admin = requireAdmin(req, res, 'categories');
        if (!admin) return;
        const b = await parseForm(req);
        const d = db();
        const c = d.categories.find((x) => x.id === catMatch[1]);
        if (!c) return json(res, { error: 'Category not found.' }, 404);
        if (b.name !== undefined && clean(b.name, 80)) c.name = clean(b.name, 80);
        if (b.blurb !== undefined) c.blurb = clean(b.blurb, 200);
        if (b.image !== undefined && clean(b.image, 400)) c.image = clean(b.image, 400);
        if (b.order !== undefined) c.order = int(b.order, 0, 999) ?? c.order;
        if (b.active !== undefined) c.active = !!b.active;
        audit('category.updated', { id: c.id, by: admin.email });
        save();
        return json(res, { ok: true, category: c });
      }

      if (catMatch && method === 'DELETE') {
        const admin = requireAdmin(req, res, 'categories');
        if (!admin) return;
        const d = db();
        const idx = d.categories.findIndex((x) => x.id === catMatch[1]);
        if (idx === -1) return json(res, { error: 'Category not found.' }, 404);
        const linked = d.products.filter((p) => p.categoryId === d.categories[idx].id).length;
        if (linked) {
          return json(res, { error: `${linked} product(s) still use this category. Move or delete them first.` }, 409);
        }
        d.categories.splice(idx, 1);
        audit('category.deleted', { id: catMatch[1], by: admin.email });
        save();
        return json(res, { ok: true });
      }

      /* ---------------- promotions (discount codes) ---------------- */

      if (pathname === '/api/admin/discounts' && method === 'GET') {
        const admin = requireAdmin(req, res, 'promotions');
        if (!admin) return;
        return json(res, { discounts: db().discounts });
      }

      if (pathname === '/api/admin/discounts' && method === 'POST') {
        const admin = requireAdmin(req, res, 'promotions');
        if (!admin) return;
        const b = await parseForm(req);
        const code = clean(b.code, 30).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
        const value = int(b.value);
        const type = b.type === 'fixed' ? 'fixed' : 'percent';
        if (!code || !value) return json(res, { error: 'A code and a discount value are required.' }, 400);
        if (type === 'percent' && value > 100) return json(res, { error: 'A percentage discount cannot exceed 100%.' }, 400);
        const d = db();
        if (d.discounts.some((x) => x.code.toUpperCase() === code)) {
          return json(res, { error: 'That promo code already exists.' }, 409);
        }
        const discount = {
          id: nextId('dsc'),
          code,
          type,
          value,
          minSpend: int(b.minSpend) || 0,
          label: clean(b.label, 120) || `${type === 'percent' ? value + '% off' : money(value) + ' off'}`,
          active: b.active === undefined ? true : !!b.active,
          expiresAt: clean(b.expiresAt, 30) || null,
        };
        d.discounts.push(discount);
        audit('promotion.created', { code, by: admin.email });
        save();
        return json(res, { ok: true, discount });
      }

      const dscMatch = pathname.match(/^\/api\/admin\/discounts\/([\w-]+)$/);
      if (dscMatch && method === 'PATCH') {
        const admin = requireAdmin(req, res, 'promotions');
        if (!admin) return;
        const b = await parseForm(req);
        const d = db();
        const x = d.discounts.find((v) => v.id === dscMatch[1]);
        if (!x) return json(res, { error: 'Promotion not found.' }, 404);
        if (b.value !== undefined) {
          const v = int(b.value);
          if (v !== null) x.value = v;
        }
        if (x.type === 'percent' && x.value > 100) x.value = 100;
        if (b.minSpend !== undefined) x.minSpend = int(b.minSpend) || 0;
        if (b.label !== undefined) x.label = clean(b.label, 120);
        if (b.active !== undefined) x.active = !!b.active;
        if (b.expiresAt !== undefined) x.expiresAt = clean(b.expiresAt, 30) || null;
        audit('promotion.updated', { code: x.code, by: admin.email });
        save();
        return json(res, { ok: true, discount: x });
      }

      if (dscMatch && method === 'DELETE') {
        const admin = requireAdmin(req, res, 'promotions');
        if (!admin) return;
        const d = db();
        const idx = d.discounts.findIndex((v) => v.id === dscMatch[1]);
        if (idx === -1) return json(res, { error: 'Promotion not found.' }, 404);
        d.discounts.splice(idx, 1);
        audit('promotion.deleted', { id: dscMatch[1], by: admin.email });
        save();
        return json(res, { ok: true });
      }

      /* ---------------- reviews ---------------- */

      if (pathname === '/api/admin/reviews' && method === 'GET') {
        const admin = requireAdmin(req, res, 'reviews');
        if (!admin) return;
        const d = db();
        return json(res, {
          reviews: d.reviews.map((r) => ({
            ...r,
            productName: (d.products.find((p) => p.id === r.productId) || {}).name || 'Removed product',
          })),
        });
      }

      const revMatch = pathname.match(/^\/api\/admin\/reviews\/([\w-]+)$/);
      if (revMatch && method === 'PATCH') {
        const admin = requireAdmin(req, res, 'reviews');
        if (!admin) return;
        const b = await parseForm(req);
        const r = db().reviews.find((x) => x.id === revMatch[1]);
        if (!r) return json(res, { error: 'Review not found.' }, 404);
        if (b.approved !== undefined) {
          r.approved = !!b.approved;
          r.moderatedBy = admin.email;
          r.moderatedAt = now();
        }
        audit('review.moderated', { id: r.id, approved: r.approved, by: admin.email });
        save();
        return json(res, { ok: true, review: r });
      }

      if (revMatch && method === 'DELETE') {
        const admin = requireAdmin(req, res, 'reviews');
        if (!admin) return;
        const d = db();
        const idx = d.reviews.findIndex((x) => x.id === revMatch[1]);
        if (idx === -1) return json(res, { error: 'Review not found.' }, 404);
        d.reviews.splice(idx, 1);
        audit('review.deleted', { id: revMatch[1], by: admin.email });
        save();
        return json(res, { ok: true });
      }

      /* ---------------- inventory ---------------- */

      const stockMatch = pathname.match(/^\/api\/admin\/products\/([\w-]+)\/stock$/);
      if (stockMatch && method === 'POST') {
        const admin = requireAdmin(req, res, 'inventory');
        if (!admin) return;
        const b = await parseForm(req);
        const p = db().products.find((x) => x.id === stockMatch[1]);
        if (!p) return json(res, { error: 'Product not found.' }, 404);
        const delta = int(b.delta, -100000, 100000);
        if (!delta) return json(res, { error: 'Enter a non-zero quantity to add or remove.' }, 400);
        if (p.stock + delta < 0) return json(res, { error: `Only ${p.stock} in stock — cannot remove ${Math.abs(delta)}.` }, 400);
        p.stock += delta;
        p.updatedAt = now();
        recordStock(p, delta, clean(b.reason, 80) || 'Stock adjustment', admin.email);
        audit('stock.adjusted', { productId: p.id, delta, by: admin.email });
        save();
        return json(res, { ok: true, product: p });
      }

      if (pathname === '/api/admin/stock-movements' && method === 'GET') {
        const admin = requireAdmin(req, res, 'inventory');
        if (!admin) return;
        return json(res, { movements: db().stockMovements.slice(0, 100), threshold: db().settings.lowStockThreshold || 6 });
      }

      /* ---------------- staff ---------------- */

      const ROLES = ['super_admin', 'store_manager', 'inventory_manager', 'order_manager', 'customer_support'];

      if (pathname === '/api/admin/staff' && method === 'GET') {
        const admin = requireAdmin(req, res, 'staff');
        if (!admin) return;
        return json(res, { staff: db().staff.map(({ salt, hash, ...u }) => u) });
      }

      if (pathname === '/api/admin/staff' && method === 'POST') {
        const admin = requireAdmin(req, res, 'staff');
        if (!admin) return;
        const b = await parseForm(req);
        const email = String(b.email || '').toLowerCase().trim();
        if (!isEmail(email) || !b.name || !b.password || String(b.password).length < 10 || !ROLES.includes(b.role)) {
          return json(res, { error: 'Provide a name, valid email, role and a password of at least 10 characters.' }, 400);
        }
        const d = db();
        if (d.staff.some((s) => s.email === email)) return json(res, { error: 'That email already has a staff account.' }, 409);
        const { salt, hash } = hashPassword(b.password);
        const member = { id: nextId('stf'), name: clean(b.name, 120), email, role: b.role, salt, hash, createdAt: now() };
        d.staff.push(member);
        audit('staff.created', { email, role: b.role, by: admin.email });
        save();
        return json(res, { ok: true });
      }

      const staffMatch = pathname.match(/^\/api\/admin\/staff\/([\w-]+)$/);
      if (staffMatch && method === 'PATCH') {
        const admin = requireAdmin(req, res, 'staff');
        if (!admin) return;
        const b = await parseForm(req);
        const d = db();
        const member = d.staff.find((s) => s.id === staffMatch[1]);
        if (!member) return json(res, { error: 'Staff member not found.' }, 404);
        if (b.role && ROLES.includes(b.role)) member.role = b.role;
        if (b.name) member.name = clean(b.name, 120);
        if (b.password) {
          if (String(b.password).length < 10) return json(res, { error: 'Password must be at least 10 characters.' }, 400);
          const { salt, hash } = hashPassword(b.password);
          member.salt = salt;
          member.hash = hash;
        }
        if (d.staff.filter((s) => s.role === 'super_admin').length === 0) {
          return json(res, { error: 'At least one super administrator must remain.' }, 409);
        }
        audit('staff.updated', { id: member.id, by: admin.email });
        save();
        return json(res, { ok: true });
      }

      if (staffMatch && method === 'DELETE') {
        const admin = requireAdmin(req, res, 'staff');
        if (!admin) return;
        const d = db();
        if (admin.id === staffMatch[1]) return json(res, { error: 'You cannot delete your own account.' }, 409);
        const member = d.staff.find((s) => s.id === staffMatch[1]);
        if (!member) return json(res, { error: 'Staff member not found.' }, 404);
        if (member.role === 'super_admin' && d.staff.filter((s) => s.role === 'super_admin').length <= 1) {
          return json(res, { error: 'At least one super administrator must remain.' }, 409);
        }
        d.staff = d.staff.filter((s) => s.id !== staffMatch[1]);
        audit('staff.deleted', { id: staffMatch[1], by: admin.email });
        save();
        return json(res, { ok: true });
      }

      return json(res, { error: 'Not found' }, 404);
    }

    // ---- public page routes ----
    if (method === 'GET') {
      if (pathname === '/') return html(res, pages.home());

      if (pathname === '/shop') return html(res, pages.shop(query));
      if (pathname === '/categories') return html(res, pages.categories());

      if (pathname.startsWith('/product/')) {
        const slug = pathname.slice('/product/'.length);
        const page = pages.productPage(slug, currentUser(req));
        return page ? html(res, page) : html(res, pages.notFound(), 404);
      }

      if (pathname === '/offers') return html(res, pages.offers());
      if (pathname === '/about') return html(res, pages.about());
      if (pathname === '/contact') return html(res, pages.contact(query));
      if (pathname === '/find-us') return html(res, pages.findUs());
      if (pathname === '/cart') return html(res, pages.cart(query));
      if (pathname === '/checkout') return html(res, pages.checkout(query));
      if (pathname === '/account') return html(res, pages.account(currentUser(req)));
      if (pathname === '/wishlist') return html(res, pages.wishlist());
      if (pathname === '/track') return html(res, pages.track(query));
      if (pathname === '/reset') return html(res, pages.resetPassword(query.get('token') || ''));
      if (pathname === '/faq') return html(res, pages.faq());
      if (pathname === '/privacy') return html(res, pages.privacy());
      if (pathname === '/terms') return html(res, pages.terms());
      if (pathname === '/delivery') return html(res, pages.delivery());

      if (pathname.startsWith('/order/')) {
        const order = orderByNumber(pathname.slice('/order/'.length));
        if (!order) return html(res, pages.notFound(), 404);
        const admin = currentAdmin(req);
        const user = currentUser(req);
        const supplied = query.get('access') || '';
        const suppliedHash = crypto.createHash('sha256').update(supplied).digest('hex');
        const tokenMatches = Boolean(order.accessTokenHash && supplied && crypto.timingSafeEqual(Buffer.from(suppliedHash), Buffer.from(order.accessTokenHash)));
        const accountMatches = Boolean(user && order.userId && user.id === order.userId);
        if (!admin && !tokenMatches && !accountMatches) return html(res, pages.notFound(), 404);
        return html(res, pages.orderPage(order));
      }

      if (pathname === '/admin') {
        const admin = currentAdmin(req);
        return admin ? html(res, adminDashboardPage(admin)) : redirect(res, '/admin/login');
      }
      if (pathname === '/admin/login') {
        if (currentAdmin(req)) return redirect(res, '/admin');
        return html(res, adminLoginPage());
      }
      if (pathname.startsWith('/admin/invoice/')) {
        const admin = currentAdmin(req);
        if (!admin || !can(admin, 'orders')) return redirect(res, '/admin/login');
        const order = orderByNumber(pathname.slice('/admin/invoice/'.length));
        return order ? html(res, pages.invoice(order)) : html(res, pages.notFound(), 404);
      }

      return html(res, pages.notFound(), 404);
    }

    // ---- form posts ----
    if (method === 'POST' && pathname === '/contact') {
      if (!rateLimit(req, 'contact', 20)) return html(res, pages.notFound(), 429);
      const b = await parseForm(req);
      if (!b.name || !b.phone || !b.message) return redirect(res, '/contact?error=1');
      const d = db();
      d.messages.unshift({
        id: nextId('msg'),
        name: clean(b.name, 120),
        phone: clean(b.phone, 40),
        email: clean(b.email, 160),
        subject: clean(b.subject || 'General', 80),
        message: clean(b.message, 2000),
        at: now(),
        read: false,
      });
      audit('message.received', {});
      save();
      return redirect(res, '/contact?sent=1');
    }

    if (method === 'POST' && pathname === '/newsletter') {
      const b = await parseForm(req);
      if (isEmail(b.email)) {
        const d = db();
        if (!d.subscribers.some((s) => s.email === b.email.toLowerCase())) {
          d.subscribers.unshift({ id: nextId('sub'), email: b.email.toLowerCase(), at: now() });
          save();
        }
      }
      return redirect(res, '/?subscribed=1');
    }

    if (method === 'POST' && pathname === '/checkout') {
      if (!rateLimit(req, 'checkout', 20)) return html(res, pages.checkout(), 429);
      const b = await parseForm(req);
      let items = [];
      try {
        items = JSON.parse(b.items || '[]');
      } catch {
        items = [];
      }
      if (!Array.isArray(items) || !items.length) return redirect(res, '/cart');

      const name = clean(b.name, 120);
      const phone = clean(b.phone, 40);
      const fulfilment = b.fulfilment === 'pickup' ? 'pickup' : 'delivery';
      const address = clean(b.address, 200);
      if (!name || phone.replace(/\D/g, '').length < 9) return redirect(res, '/checkout?error=details');
      if (fulfilment === 'delivery' && !address) return redirect(res, '/checkout?error=address');

      const d = db();
      const resolved = [];
      let adjusted = false;
      for (const raw of items.slice(0, 100)) {
        const p = d.products.find((x) => x.id === raw.id && x.published);
        const qty = Math.max(1, Math.min(99, parseInt(raw.qty, 10) || 1));
        if (!p || p.stock <= 0) {
          adjusted = true;
          continue;
        }
        if (qty > p.stock) adjusted = true;
        resolved.push({ productId: p.id, name: p.name, price: p.price, qty: Math.min(qty, p.stock), image: p.image });
      }
      if (!resolved.length) return redirect(res, '/cart?adjusted=1');
      // Ask the customer to confirm before ordering different quantities.
      if (adjusted) return redirect(res, '/cart?adjusted=1');

      const subtotal = resolved.reduce((s, it) => s + it.price * it.qty, 0);
      const s = d.settings;
      let deliveryFee = fulfilment === 'delivery' ? s.deliveryFee : 0;
      if (fulfilment === 'delivery' && subtotal >= s.freeDeliveryOver) deliveryFee = 0;

      let discount = 0;
      const code = clean(b.discount, 30);
      const dsc = code ? findDiscount(code) : null;
      const expired = dsc && dsc.expiresAt && new Date(dsc.expiresAt).getTime() < Date.now();
      if (dsc && !expired && subtotal >= (dsc.minSpend || 0)) {
        discount = dsc.type === 'percent' ? Math.round((subtotal * dsc.value) / 100) : dsc.value;
      }

      const total = Math.max(0, subtotal + deliveryFee - discount);
      const paymentMethod = ['mobile_money', 'card', 'cash_on_delivery'].includes(b.paymentMethod) ? b.paymentMethod : 'cash_on_delivery';
      const paymentLabel = { mobile_money: 'Mobile Money', card: 'Card (arranged)', cash_on_delivery: 'Cash on delivery' }[paymentMethod];

      const orderAccessToken = crypto.randomBytes(32).toString('base64url');
      const orderAccessTokenHash = crypto.createHash('sha256').update(orderAccessToken).digest('hex');
      const order = createOrder({
        accessTokenHash: orderAccessTokenHash,
        customer: {
          name,
          phone,
          email: clean(b.email, 160),
        },
        fulfilment,
        address: fulfilment === 'delivery' ? `${address}${b.area ? ', ' + clean(b.area, 120) : ''}` : 'In-store pickup',
        notes: clean(b.notes, 300),
        paymentMethod,
        paymentLabel,
        // Payment is only ever confirmed by our team or a verified gateway
        // callback, never by the storefront.
        payments: [{ at: now(), status: 'pending', method: paymentMethod, amount: total }],
        items: resolved,
        subtotal,
        deliveryFee,
        discount,
        total,
        discountCode: discount ? code.toUpperCase() : null,
        userId: (currentUser(req) || {}).id || null,
      });

      return redirect(res, `/order/${order.number}?access=${encodeURIComponent(orderAccessToken)}`);
    }

    return send(res, 404, 'Not found', { 'Content-Type': 'text/plain' });
  } catch (err) {
    console.error('Request error:', err);
    if (!res.headersSent) return send(res, 500, 'Something went wrong', { 'Content-Type': 'text/plain' });
  }
}).catch((err) => {
  console.error('Database request failed:', err);
  if (!res.headersSent && !res.destroyed) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' });
    res.end('Service temporarily unavailable');
  }
}));

async function startServer() {
  if (process.env.NODE_ENV === 'production' && !process.env.DATABASE_URL) {
    throw new Error('Production startup blocked: DATABASE_URL must point to the private PostgreSQL service.');
  }
  const state = await initPostgres(db());
  replaceCache(state);
  if (process.env.DATABASE_URL) {
    await withPostgresRequest({ method: 'POST' }, async () => seedAdmin());
  } else {
    seedAdmin();
  }
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Asaba Classic Supermarket running on http://0.0.0.0:${PORT}`);
    console.log(`Data directory: ${DATA_DIR}`);
    console.log(process.env.DATABASE_URL ? 'Storage: PostgreSQL' : 'Storage: local JSON (development only)');
  });
}

startServer().catch(async (error) => {
  console.error('Startup failed:', error);
  await closePostgres().catch(() => {});
  process.exitCode = 1;
});

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    server.close(async () => {
      await closePostgres().catch((error) => console.error('PostgreSQL shutdown error:', error));
      process.exit(0);
    });
  });
}
