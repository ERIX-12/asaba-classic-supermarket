// Asaba Classic Supermarket — HTTP server (zero-dependency Node).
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
  createOrder,
  findDiscount,
  orderByNumber,
  nextId,
  audit,
  now,
  slugify,
} from './data.js';
import * as pages from './pages.js';
import { layout, esc, money } from './layout.js';
import { adminLoginPage, adminDashboardPage } from './admin.js';
import {
  hashPassword,
  verifyPassword,
  sign,
  currentUser,
  currentAdmin,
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

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'X-Content-Type-Options': 'nosniff', ...headers });
  res.end(body);
}
function html(res, body, status = 200, headers = {}) {
  send(res, status, body, { 'Content-Type': 'text/html; charset=utf-8', ...headers });
}
function json(res, data, status = 200, headers = {}) {
  send(res, status, JSON.stringify(data), { 'Content-Type': 'application/json; charset=utf-8', ...headers });
}
function redirect(res, location, headers = {}) {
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

function requireAdmin(req, res) {
  const admin = currentAdmin(req);
  if (!admin) {
    json(res, { error: 'Unauthorized' }, 401);
    return null;
  }
  return admin;
}

function adminStats() {
  const d = db();
  const valid = d.orders.filter((o) => o.status !== 'cancelled');
  const revenue = valid.reduce((s, o) => s + (o.total || 0), 0);
  const pending = d.orders.filter((o) => o.status === 'pending').length;
  const completed = d.orders.filter((o) => o.status === 'delivered').length;
  const lowStock = d.products.filter((p) => p.stock > 0 && p.stock <= 6);
  const outStock = d.products.filter((p) => p.stock <= 0);

  const days = [];
  for (let i = 6; i >= 0; i--) {
    const day = new Date();
    day.setHours(0, 0, 0, 0);
    day.setDate(day.getDate() - i);
    const next = new Date(day);
    next.setDate(next.getDate() + 1);
    const total = d.orders
      .filter((o) => o.status !== 'cancelled' && new Date(o.createdAt) >= day && new Date(o.createdAt) < next)
      .reduce((s, o) => s + (o.total || 0), 0);
    days.push({ label: day.toLocaleDateString('en-GB', { weekday: 'short' }), total });
  }

  return {
    revenue,
    orders: d.orders.length,
    customers: d.users.length,
    pending,
    completed,
    products: d.products.length,
    lowStock: lowStock.length + outStock.length,
    lowStockItems: [...lowStock, ...outStock].slice(0, 8).map((p) => ({ id: p.id, name: p.name, stock: p.stock })),
    recentOrders: d.orders.slice(0, 6).map((o) => ({
      number: o.number,
      name: o.customer.name,
      total: o.total,
      status: o.status,
      createdAt: o.createdAt,
    })),
    days,
    messages: d.messages.length,
  };
}

/* ------------------------------ routing ------------------------------ */

const server = http.createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  } catch {
    return send(res, 400, 'Bad request');
  }
  const pathname = decodeURIComponent(url.pathname);
  const method = req.method || 'GET';
  const query = url.searchParams;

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
        const b = await parseForm(req);
        const staff = db().staff.find((u) => u.email === String(b.email || '').toLowerCase());
        if (!staff || !verifyPassword(b.password, staff.salt, staff.hash)) {
          return json(res, { error: 'Incorrect email or password.' }, 401);
        }
        const token = sign({ kind: 'staff', uid: staff.id }, 1000 * 60 * 60 * 12);
        return json(res, { ok: true }, 200, { 'Set-Cookie': cookie('asaba_admin', token, 60 * 60 * 12) });
      }

      const admin = requireAdmin(req, res);
      if (!admin) return;

      if (pathname === '/api/admin/stats' && method === 'GET') return json(res, adminStats());

      if (pathname === '/api/admin/products' && method === 'GET') {
        return json(res, {
          products: db().products.map((p) => ({ ...p, categoryName: (db().categories.find((c) => c.id === p.categoryId) || {}).name || '' })),
          categories: db().categories.map((c) => ({ id: c.id, name: c.name })),
        });
      }

      if (pathname === '/api/admin/products' && method === 'POST') {
        const b = await parseForm(req);
        if (!b.name || !b.price || !b.categoryId) return json(res, { error: 'Name, category and price are required.' }, 400);
        const cat = db().categories.find((c) => c.id === b.categoryId);
        if (!cat) return json(res, { error: 'Invalid category.' }, 400);
        const product = {
          id: nextId('prd'),
          slug: `${slugify(b.name)}-${crypto.randomBytes(3).toString('hex')}`,
          name: clean(b.name, 160),
          categoryId: cat.id,
          categorySlug: cat.slug,
          brand: clean(b.brand || 'Asaba Classic', 80),
          price: Math.max(0, parseInt(b.price, 10) || 0),
          oldPrice: b.oldPrice ? Math.max(0, parseInt(b.oldPrice, 10)) : null,
          image: clean(b.image || '/img/shelves.jpg', 400),
          images: [clean(b.image || '/img/shelves.jpg', 400), '/img/shelves.jpg'],
          description: clean(b.description || '', 1200),
          specs: { Origin: 'Uganda', Storage: 'Store in a cool, dry place', Unit: 'per pack' },
          stock: Math.max(0, parseInt(b.stock, 10) || 0),
          rating: Math.min(5, Math.max(0, parseFloat(b.rating) || 4.5)),
          reviewsCount: 0,
          featured: !!b.featured,
          bestseller: !!b.bestseller,
          published: b.published === undefined ? true : !!b.published,
          createdAt: now(),
          updatedAt: now(),
        };
        db().products.unshift(product);
        audit('product.created', { id: product.id });
        save();
        return json(res, { ok: true, product });
      }

      const prodMatch = pathname.match(/^\/api\/admin\/products\/([\w-]+)$/);
      if (prodMatch && method === 'PATCH') {
        const b = await parseForm(req);
        const p = db().products.find((x) => x.id === prodMatch[1]);
        if (!p) return json(res, { error: 'Product not found.' }, 404);
        if (b.name) p.name = clean(b.name, 160);
        if (b.categoryId) {
          const cat = db().categories.find((c) => c.id === b.categoryId);
          if (cat) {
            p.categoryId = cat.id;
            p.categorySlug = cat.slug;
          }
        }
        if (b.brand) p.brand = clean(b.brand, 80);
        if (b.price !== undefined) p.price = Math.max(0, parseInt(b.price, 10) || 0);
        if (b.oldPrice !== undefined) p.oldPrice = b.oldPrice ? Math.max(0, parseInt(b.oldPrice, 10)) : null;
        if (b.image) {
          p.image = clean(b.image, 400);
          p.images = [p.image, '/img/shelves.jpg'];
        }
        if (b.description !== undefined) p.description = clean(b.description, 1200);
        if (b.stock !== undefined) p.stock = Math.max(0, parseInt(b.stock, 10) || 0);
        if (b.rating !== undefined) p.rating = Math.min(5, Math.max(0, parseFloat(b.rating) || 4.5));
        if (b.featured !== undefined) p.featured = !!b.featured;
        if (b.bestseller !== undefined) p.bestseller = !!b.bestseller;
        if (b.published !== undefined) p.published = !!b.published;
        p.updatedAt = now();
        audit('product.updated', { id: p.id });
        save();
        return json(res, { ok: true, product: p });
      }

      if (prodMatch && method === 'DELETE') {
        const d = db();
        const idx = d.products.findIndex((x) => x.id === prodMatch[1]);
        if (idx === -1) return json(res, { error: 'Product not found.' }, 404);
        d.products.splice(idx, 1);
        audit('product.deleted', { id: prodMatch[1] });
        save();
        return json(res, { ok: true });
      }

      if (pathname === '/api/admin/orders' && method === 'GET') {
        return json(res, { orders: db().orders });
      }

      const ordMatch = pathname.match(/^\/api\/admin\/orders\/([\w-]+)$/);
      if (ordMatch && method === 'PATCH') {
        const b = await parseForm(req);
        const o = db().orders.find((x) => x.id === ordMatch[1]);
        if (!o) return json(res, { error: 'Order not found.' }, 404);
        const validStatus = ['pending', 'confirmed', 'processing', 'ready_for_pickup', 'out_for_delivery', 'delivered', 'cancelled'];
        if (b.status && validStatus.includes(b.status)) o.status = b.status;
        if (b.paymentStatus && ['pending', 'paid', 'failed', 'refunded'].includes(b.paymentStatus)) o.paymentStatus = b.paymentStatus;
        audit('order.updated', { number: o.number, status: o.status, paymentStatus: o.paymentStatus });
        save();
        return json(res, { ok: true, order: o });
      }

      if (pathname === '/api/admin/customers' && method === 'GET') {
        const d = db();
        return json(res, {
          customers: d.users.map((u) => ({
            id: u.id,
            name: u.name,
            email: u.email,
            phone: u.phone,
            createdAt: u.createdAt,
            orders: d.orders.filter((o) => o.customer.email && o.customer.email.toLowerCase() === u.email).length,
          })),
        });
      }

      if (pathname === '/api/admin/messages' && method === 'GET') {
        return json(res, { messages: db().messages });
      }

      if (pathname === '/api/admin/settings' && method === 'GET') {
        return json(res, { settings: db().settings });
      }

      if (pathname === '/api/admin/settings' && method === 'POST') {
        const b = await parseForm(req);
        const s = db().settings;
        const stringFields = ['businessName', 'phone', 'phoneIntl', 'whatsapp', 'email', 'hours', 'town', 'country', 'landmark', 'address', 'mapQuery', 'mapLat', 'mapLng', 'placeId', 'announcement', 'aboutStory', 'mission', 'vision', 'deliveryNote', 'paymentNote'];
        for (const f of stringFields) if (b[f] !== undefined) s[f] = clean(b[f], 1200);
        if (b.deliveryFee !== undefined) s.deliveryFee = Math.max(0, parseInt(b.deliveryFee, 10) || 0);
        if (b.freeDeliveryOver !== undefined) s.freeDeliveryOver = Math.max(0, parseInt(b.freeDeliveryOver, 10) || 0);
        if (b.mapVerified !== undefined) s.mapVerified = !!b.mapVerified;
        if (b.socials && typeof b.socials === 'object') s.socials = { ...s.socials, ...b.socials };
        audit('settings.updated', {});
        save();
        return json(res, { ok: true, settings: s });
      }

      if (pathname === '/api/admin/upload' && method === 'POST') {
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

      return json(res, { error: 'Not found' }, 404);
    }

    // ---- public page routes ----
    if (method === 'GET') {
      if (pathname === '/') return html(res, pages.home());

      if (pathname === '/shop') return html(res, pages.shop(query));
      if (pathname === '/categories') return html(res, pages.categories());

      if (pathname.startsWith('/product/')) {
        const slug = pathname.slice('/product/'.length);
        const page = pages.productPage(slug);
        return page ? html(res, page) : html(res, pages.notFound(), 404);
      }

      if (pathname === '/offers') return html(res, pages.offers());
      if (pathname === '/about') return html(res, pages.about());
      if (pathname === '/contact') return html(res, pages.contact(query));
      if (pathname === '/find-us') return html(res, pages.findUs());
      if (pathname === '/cart') return html(res, pages.cart());
      if (pathname === '/checkout') return html(res, pages.checkout());
      if (pathname === '/account') return html(res, pages.account(currentUser(req)));
      if (pathname === '/wishlist') return html(res, pages.wishlist());
      if (pathname === '/track') return html(res, pages.track(query));
      if (pathname === '/faq') return html(res, pages.faq());
      if (pathname === '/privacy') return html(res, pages.privacy());
      if (pathname === '/terms') return html(res, pages.terms());
      if (pathname === '/delivery') return html(res, pages.delivery());

      if (pathname.startsWith('/order/')) {
        const order = orderByNumber(pathname.slice('/order/'.length));
        return order ? html(res, pages.orderPage(order)) : html(res, pages.notFound(), 404);
      }

      if (pathname === '/admin') {
        const admin = currentAdmin(req);
        return admin ? html(res, adminDashboardPage(admin)) : redirect(res, '/admin/login');
      }
      if (pathname === '/admin/login') {
        if (currentAdmin(req)) return redirect(res, '/admin');
        return html(res, adminLoginPage());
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

      const d = db();
      const resolved = [];
      for (const raw of items.slice(0, 100)) {
        const p = d.products.find((x) => x.id === raw.id && x.published);
        const qty = Math.max(1, Math.min(99, parseInt(raw.qty, 10) || 1));
        if (!p) continue;
        if (p.stock <= 0) continue;
        resolved.push({ productId: p.id, name: p.name, price: p.price, qty: Math.min(qty, p.stock), image: p.image });
      }
      if (!resolved.length) return redirect(res, '/cart');

      const subtotal = resolved.reduce((s, it) => s + it.price * it.qty, 0);
      const fulfilment = b.fulfilment === 'pickup' ? 'pickup' : 'delivery';
      const s = d.settings;
      let deliveryFee = fulfilment === 'delivery' ? s.deliveryFee : 0;
      if (fulfilment === 'delivery' && subtotal >= s.freeDeliveryOver) deliveryFee = 0;

      let discount = 0;
      const code = clean(b.discount, 30);
      const dsc = code ? findDiscount(code) : null;
      if (dsc && subtotal >= (dsc.minSpend || 0)) {
        discount = dsc.type === 'percent' ? Math.round((subtotal * dsc.value) / 100) : dsc.value;
      }

      const total = Math.max(0, subtotal + deliveryFee - discount);
      const paymentMethod = ['mobile_money', 'card', 'cash_on_delivery'].includes(b.paymentMethod) ? b.paymentMethod : 'mobile_money';
      const paymentLabel = { mobile_money: 'Mobile Money', card: 'Card (arranged)', cash_on_delivery: 'Cash on delivery' }[paymentMethod];

      const order = createOrder({
        customer: {
          name: clean(b.name, 120),
          phone: clean(b.phone, 40),
          email: clean(b.email, 160),
        },
        fulfilment,
        address: fulfilment === 'delivery' ? `${clean(b.address, 200)}${b.area ? ', ' + clean(b.area, 120) : ''}` : 'In-store pickup',
        notes: clean(b.notes, 300),
        paymentMethod,
        paymentLabel,
        items: resolved,
        subtotal,
        deliveryFee,
        discount,
        total,
        discountCode: discount ? code.toUpperCase() : null,
        userId: (currentUser(req) || {}).id || null,
      });

      return redirect(res, `/order/${order.number}`);
    }

    return send(res, 404, 'Not found', { 'Content-Type': 'text/plain' });
  } catch (err) {
    console.error('Request error:', err);
    if (!res.headersSent) send(res, 500, 'Something went wrong', { 'Content-Type': 'text/plain' });
  }
});

seedAdmin();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Asaba Classic Supermarket running on http://0.0.0.0:${PORT}`);
  console.log(`Data directory: ${DATA_DIR}`);
});
