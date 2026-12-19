// Authentication: password hashing, signed session cookies, RBAC helpers.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, save, nextId, audit } from './data.js';

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), '.data');
const SECRET_FILE = path.join(DATA_DIR, 'session.secret');

function secret() {
  if (process.env.NODE_ENV === 'production' && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 64)) {
    throw new Error('Production startup blocked: SESSION_SECRET must be set to at least 64 characters.');
  }
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(SECRET_FILE)) {
    fs.writeFileSync(SECRET_FILE, crypto.randomBytes(48).toString('hex'), { mode: 0o600 });
  }
  return fs.readFileSync(SECRET_FILE, 'utf8').trim();
}

/**
 * Role-based permissions, enforced on the server for every admin endpoint.
 * The dashboard hides what a role cannot use, but the API never relies on that.
 */
export const ROLE_PERMISSIONS = {
  super_admin: ['*'],
  store_manager: ['products', 'categories', 'inventory', 'orders', 'customers', 'messages', 'promotions', 'reviews', 'settings'],
  inventory_manager: ['products', 'categories', 'inventory'],
  order_manager: ['orders', 'customers', 'messages'],
  customer_support: ['orders', 'customers', 'messages', 'reviews'],
};

export const ROLE_LABELS = {
  super_admin: 'Super Administrator',
  store_manager: 'Store Manager',
  inventory_manager: 'Inventory Manager',
  order_manager: 'Order Manager',
  customer_support: 'Customer Support',
};

export function can(staff, permission) {
  if (!staff) return false;
  const allowed = ROLE_PERMISSIONS[staff.role] || [];
  return allowed.includes('*') || allowed.includes(permission);
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return { salt, hash };
}

export function verifyPassword(password, salt, hash) {
  try {
    const candidate = crypto.scryptSync(String(password), salt, 64);
    const expected = Buffer.from(hash, 'hex');
    return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
  } catch {
    return false;
  }
}

export function sign(payload, ttlMs = 1000 * 60 * 60 * 24 * 14) {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + ttlMs })).toString('base64url');
  const mac = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  return `${body}.${mac}`;
}

export function verify(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [body, mac] = token.split('.');
  const expected = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  if (mac.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!data.exp || data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

export function parseCookies(header = '') {
  const out = {};
  header.split(';').forEach((pair) => {
    const i = pair.indexOf('=');
    if (i > -1) out[pair.slice(0, i).trim()] = decodeURIComponent(pair.slice(i + 1).trim());
  });
  return out;
}

export function currentUser(req) {
  const cookies = parseCookies(req.headers.cookie || '');
  const session = verify(cookies.asaba_user);
  if (!session || session.kind !== 'user') return null;
  return db().users.find((u) => u.id === session.uid) || null;
}

export function currentAdmin(req) {
  const cookies = parseCookies(req.headers.cookie || '');
  const session = verify(cookies.asaba_admin);
  if (!session || session.kind !== 'staff') return null;
  return db().staff.find((u) => u.id === session.uid) || null;
}

const secureCookies = process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === '1';
export function cookie(name, value, maxAge = 60 * 60 * 24 * 14) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secureCookies ? '; Secure' : ''}`;
}

export function clearCookie(name) {
  return `${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureCookies ? '; Secure' : ''}`;
}

export function seedAdmin() {
  if (process.env.NODE_ENV === 'production' && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 64)) {
    throw new Error('Production bootstrap blocked: SESSION_SECRET must be set to at least 64 characters.');
  }
  const d = db();
  if (d.staff.length) return;
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (process.env.NODE_ENV === 'production' && (!email || !password || password.length < 16)) {
    throw new Error('Production bootstrap blocked: set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 16 characters before first startup.');
  }
  if (!email || !password) {
    if (process.env.NODE_ENV === 'production') throw new Error('Production administrator credentials are required.');
    console.warn('ADMIN_EMAIL/ADMIN_PASSWORD not set; seeded development administrator is disabled.');
    return;
  }
  const { salt, hash } = hashPassword(password);
  d.staff.push({
    id: nextId('stf'),
    name: 'Super Administrator',
    email: email.toLowerCase(),
    role: 'super_admin',
    salt,
    hash,
    createdAt: new Date().toISOString(),
  });
  audit('staff.seeded', { email });
  save();
}
