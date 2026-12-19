// Asaba Classic Supermarket — data layer.
// A small, dependency-free JSON store shaped to mirror the relational schema
// documented in README.md (users, products, categories, orders, order_items,
// payments, inventory, messages, subscribers, settings, audit_logs...).
// Swapping this module for a PostgreSQL adapter later does not change the routes.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { requestContext } from './postgres.js';

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const now = () => new Date().toISOString();
const id = (prefix) => `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
const slugify = (s) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

/* ------------------------------------------------------------------ */
/* Seed catalogue                                                      */
/* ------------------------------------------------------------------ */

const CATEGORY_SEED = [
  ['Fresh Fruits', 'fruit-bowl', 'Sun-ripened fruit picked for everyday freshness.'],
  ['Vegetables', 'veg-basket', 'Crisp greens and staples from local growers.'],
  ['Groceries', 'shelves', 'Pantry essentials for the whole household.'],
  ['Beverages', 'juice', 'Juices, water, tea and coffee.'],
  ['Dairy Products', 'milk', 'Milk, yoghurt, cheese and butter.'],
  ['Bakery', 'bread', 'Baked fresh in-store every day.'],
  ['Meat & Poultry', 'meat', 'Quality cuts, cleaned and ready to cook.'],
  ['Snacks', 'snacks', 'Biscuits, crisps and breakfast favourites.'],
  ['Personal Care', 'care', 'Everyday care for you and your family.'],
  ['Household Essentials', 'household-essentials', 'The practical things a home always needs.'],
  ['Cleaning Products', 'cleaning-products', 'Keep every room fresh and spotless.'],
  ['Baby Products', 'baby-products', 'Gentle, trusted care for little ones.'],
];

// [name, category, price, image, brand, description, flags]
const PRODUCT_SEED = [
  ['Fresh Apples 1kg', 'fresh-fruits', 8500, 'apples', 'Local Farms', 'Crisp, sweet apples selected by hand. Perfect for lunchboxes, baking or a healthy snack.', { featured: true, oldPrice: 10000, rating: 4.8 }],
  ['Sweet Bananas (Bunch)', 'fresh-fruits', 4000, 'bananas', 'Local Farms', 'Naturally ripened bananas with a soft, sweet finish. A household staple.', { bestseller: true, rating: 4.7 }],
  ['Ripe Avocado (Each)', 'fresh-fruits', 2500, 'avocado', 'Local Farms', 'Creamy, ripe avocado — ideal for salads, toast and smoothies.', { rating: 4.6 }],
  ['Whole Watermelon', 'fresh-fruits', 12000, 'watermelon', 'Local Farms', 'Juicy and refreshing, perfect for sharing on a warm afternoon.', { rating: 4.5 }],
  ['Fresh Oranges 1kg', 'fresh-fruits', 7000, 'fruit-bowl', 'Local Farms', 'Bright, juicy oranges rich in vitamin C.', { rating: 4.6 }],
  ['Pineapple (Each)', 'fresh-fruits', 5000, 'fruit-bowl', 'Local Farms', 'Sweet golden pineapple, hand-picked for ripeness.', { rating: 4.4 }],

  ['Fresh Tomatoes 1kg', 'vegetables', 6000, 'tomatoes', 'Local Farms', 'Firm, ripe tomatoes for sauces, salads and stews.', { featured: true, bestseller: true, rating: 4.8 }],
  ['Red Onions 1kg', 'vegetables', 5500, 'onions', 'Local Farms', 'Everyday red onions with a clean, savoury flavour.', { rating: 4.5 }],
  ['Irish Potatoes 2kg', 'vegetables', 9000, 'potatoes', 'Local Farms', 'Versatile potatoes for roasting, boiling and chips.', { bestseller: true, rating: 4.7 }],
  ['Green Vegetables (Bunch)', 'vegetables', 2000, 'veggies2', 'Local Farms', 'Fresh leafy greens, harvested close to home.', { rating: 4.6 }],
  ['Mixed Salad Pack', 'vegetables', 4500, 'salad', 'Fresh Kitchen', 'A ready-to-serve mix of crisp salad leaves.', { rating: 4.4 }],
  ['Carrots 1kg', 'vegetables', 4000, 'veg-basket', 'Local Farms', 'Sweet, crunchy carrots for cooking and snacking.', { rating: 4.5 }],

  ['Basmati Rice 5kg', 'groceries', 42000, 'rice', 'Golden Harvest', 'Long-grain basmati rice for everyday family meals.', { featured: true, rating: 4.7 }],
  ['Maize Flour 2kg', 'groceries', 9000, 'flour', 'Golden Harvest', 'Finely milled maize flour for a smooth, dependable meal.', { bestseller: true, rating: 4.8 }],
  ['White Sugar 2kg', 'groceries', 11000, 'sugar', 'Golden Harvest', 'Clean white sugar for tea, baking and cooking.', { rating: 4.4 }],
  ['Cooking Oil 3L', 'groceries', 24000, 'oil', 'Sunfield', 'Light cooking oil for frying, roasting and everyday recipes.', { oldPrice: 27000, rating: 4.6 }],
  ['Wheat Flour 2kg', 'groceries', 9500, 'flour', 'Golden Harvest', 'All-purpose wheat flour for bread, cakes and chapati.', { rating: 4.5 }],
  ['Table Salt 1kg', 'groceries', 3000, 'rice', 'Golden Harvest', 'Iodised table salt for the kitchen.', { rating: 4.3 }],

  ['Orange Juice 1L', 'beverages', 8000, 'juice', 'Fresh Press', 'Refreshing orange juice, ready to chill and serve.', { featured: true, rating: 4.6 }],
  ['Sparkling Soda 500ml', 'beverages', 2500, 'soda', 'Bubbly', 'A crisp, chilled sparkling drink.', { rating: 4.3 }],
  ['Mineral Water 1.5L', 'beverages', 2000, 'water', 'Pure Springs', 'Clean, refreshing drinking water.', { bestseller: true, rating: 4.7 }],
  ['Black Tea 500g', 'beverages', 14000, 'tea', 'Highland Tea', 'Rich black tea leaves for a proper cup.', { rating: 4.6 }],
  ['Ground Coffee 250g', 'beverages', 18000, 'coffee', 'Highland Roast', 'Aromatic ground coffee, roasted for depth and balance.', { rating: 4.7 }],

  ['Fresh Milk 1L', 'dairy-products', 4000, 'milk', 'Valley Dairy', 'Fresh, creamy milk for the whole family.', { featured: true, bestseller: true, rating: 4.8 }],
  ['Natural Yoghurt 500g', 'dairy-products', 7000, 'yogurt', 'Valley Dairy', 'Smooth natural yoghurt, great with fruit or cereal.', { rating: 4.5 }],
  ['Cheddar Cheese 250g', 'dairy-products', 15000, 'cheese', 'Valley Dairy', 'Mature cheddar, sliced or grated for sandwiches and sauces.', { rating: 4.4 }],
  ['Butter 250g', 'dairy-products', 12000, 'milk', 'Valley Dairy', 'Creamy butter for baking and toast.', { rating: 4.5 }],

  ['White Bread Loaf', 'bakery', 5000, 'bread', 'Asaba Bakery', 'Soft white bread, baked fresh in-store.', { bestseller: true, rating: 4.7 }],
  ['Whole Wheat Bread', 'bakery', 6500, 'bread', 'Asaba Bakery', 'Wholesome whole wheat loaf with a hearty crumb.', { rating: 4.6 }],
  ['Fresh Croissants (4)', 'bakery', 8000, 'bread', 'Asaba Bakery', 'Golden, flaky croissants baked each morning.', { featured: true, rating: 4.8 }],
  ['Celebration Cake (Medium)', 'bakery', 45000, 'bread', 'Asaba Bakery', 'A soft celebration cake — order ahead for birthdays.', { rating: 4.6 }],

  ['Beef Steak 1kg', 'meat-poultry', 22000, 'meat', 'Butcher Counter', 'Quality beef cuts, cleaned and ready for the pan.', { featured: true, rating: 4.6 }],
  ['Chicken Breast 1kg', 'meat-poultry', 18000, 'chicken', 'Butcher Counter', 'Lean chicken breast, trimmed and portioned.', { bestseller: true, rating: 4.7 }],
  ['Goat Meat 1kg', 'meat-poultry', 20000, 'meat', 'Butcher Counter', 'Fresh goat meat, cleaned and cut for stewing.', { rating: 4.5 }],
  ['Eggs (Tray of 30)', 'meat-poultry', 14000, 'eggs', 'Local Farms', 'Farm-fresh eggs, carefully packed.', { rating: 4.8 }],

  ['Assorted Biscuits', 'snacks', 6000, 'biscuits', 'Sunbake', 'A family pack of crunchy assorted biscuits.', { rating: 4.4 }],
  ['Breakfast Cereal 500g', 'snacks', 16000, 'cereal', 'Sunbake', 'A filling breakfast cereal for busy mornings.', { rating: 4.5 }],
  ['Potato Crisps 150g', 'snacks', 4000, 'snacks', 'Sunbake', 'Crisp, lightly salted potato crisps.', { rating: 4.3 }],

  ['Bath Soap 150g', 'personal-care', 3500, 'soap', 'Pure Care', 'Gentle bath soap with a fresh, clean scent.', { rating: 4.5 }],
  ['Body Lotion 400ml', 'personal-care', 15000, 'skincare', 'Pure Care', 'Everyday moisturising lotion for soft, healthy skin.', { rating: 4.6 }],
  ['Toothpaste 100ml', 'personal-care', 6000, 'care', 'Pure Care', 'Fresh mint toothpaste for daily oral care.', { rating: 4.4 }],

  ['Toilet Tissue (4 pack)', 'household-essentials', 8000, 'tissue', 'HomeSoft', 'Soft, strong toilet tissue for the family bathroom.', { rating: 4.5 }],
  ['Laundry Detergent 1kg', 'household-essentials', 12000, 'detergent', 'HomeSoft', 'Powerful detergent for clean, fresh laundry.', { bestseller: true, rating: 4.6 }],

  ['Multi-Surface Cleaner 1L', 'cleaning-products', 9000, 'cleaning-products', 'FreshHome', 'Cuts through grease on kitchen and bathroom surfaces.', { rating: 4.5 }],
  ['Dishwashing Liquid 750ml', 'cleaning-products', 7000, 'cleaning-products', 'FreshHome', 'Tough on grease, gentle on hands.', { rating: 4.4 }],

  ['Baby Diapers (Medium)', 'baby-products', 28000, 'baby-products', 'Little Steps', 'Soft, absorbent diapers for comfortable days and nights.', { featured: true, rating: 4.7 }],
  ['Baby Wipes (80)', 'baby-products', 8000, 'baby-products', 'Little Steps', 'Gentle wipes for quick, convenient clean-ups.', { rating: 4.6 }],
];

function seed() {
  const categories = CATEGORY_SEED.map(([name, image, blurb], i) => ({
    id: `cat_${slugify(name)}`,
    slug: slugify(name),
    name,
    image: `/img/${image}.jpg`,
    blurb,
    order: i,
    active: true,
  }));
  const catBySlug = Object.fromEntries(categories.map((c) => [c.slug, c]));

  const products = PRODUCT_SEED.map(([name, cat, price, image, brand, description, flags], i) => {
    const f = flags || {};
    return {
      id: `prd_${String(i + 1).padStart(3, '0')}`,
      slug: slugify(name),
      name,
      categoryId: catBySlug[cat].id,
      categorySlug: cat,
      brand,
      price,
      oldPrice: f.oldPrice || null,
      image: `/img/${image}.jpg`,
      images: [`/img/${image}.jpg`, `/img/${['shelves', 'store-interior', 'shopping'][i % 3]}.jpg`],
      description,
      specs: {
        Origin: cat === 'meat-poultry' ? 'Uganda' : 'Uganda',
        Storage: ['bakery', 'dairy-products', 'meat-poultry'].includes(cat) ? 'Keep refrigerated' : 'Store in a cool, dry place',
        Unit: 'per pack',
      },
      stock: 8 + ((i * 7) % 60),
      featured: !!f.featured,
      bestseller: !!f.bestseller,
      published: true,
      createdAt: new Date(Date.now() - i * 86400000).toISOString(),
      updatedAt: now(),
    };
  });

  return {
    meta: { version: 3, createdAt: now() },
    settings: {
      businessName: 'Asaba Classic Supermarket',
      tagline: 'Everything you need, all in one place.',
      phone: '0772 998386',
      phoneIntl: '+256 772 998386',
      whatsapp: '256772998386',
      email: 'hello@asabaclassicsupermarket.com',
      hours: 'Open 24 hours — subject to confirmation by management',
      town: 'Kyenjojo',
      country: 'Uganda',
      landmark: 'Near Kampala Highway Roundabout',
      address: 'Kyenjojo, near Kampala Highway Roundabout, Uganda',
      mapQuery: 'Asaba Classic Supermarket, Kyenjojo, Uganda',
      mapLat: '',
      mapLng: '',
      placeId: '',
      mapVerified: false,
      rating: 4.8,
      reviewCount: 4,
      deliveryFee: 5000,
      freeDeliveryOver: 150000,
      lowStockThreshold: 6,
      deliveryNote: 'Delivery within Kyenjojo town and nearby areas. Charges are confirmed by our team before dispatch.',
      announcement: 'Free delivery on orders above UGX 150,000 within Kyenjojo town.',
      socials: {
        facebook: 'https://facebook.com',
        instagram: 'https://instagram.com',
        tiktok: 'https://tiktok.com',
        youtube: 'https://youtube.com',
      },
      aboutStory:
        'Asaba Classic Supermarket is a local grocery destination in Kyenjojo, built around fresh produce, everyday essentials and convenient shopping. We bring the things your home needs closer to you, whether you shop in store, collect an order or ask for delivery.',
      mission:
        'To make quality groceries convenient for every household in Kyenjojo — through fresh products, fair prices and friendly, dependable service.',
      vision:
        'To become the most trusted shopping destination in the community, known for freshness, convenience and care.',
      paymentNote:
        'Mobile Money and card payments are arranged and confirmed by our team. Cash on delivery is available where approved. No card details are collected on this website.',
      promoBanner: {
        tag: 'This week at Asaba',
        title: 'Great Shopping Starts Here.',
        text: 'Fresh arrivals, everyday essentials and friendly prices — all under one roof in Kyenjojo.',
        ctaLabel: 'Shop Deals',
        ctaHref: '/offers',
        image: '/img/fruit-bowl.jpg',
      },
    },
    categories,
    products,
    discounts: [
      { id: 'dsc_welcome', code: 'WELCOME10', type: 'percent', value: 10, minSpend: 30000, active: true, label: '10% off your first order' },
      { id: 'dsc_fresh5', code: 'FRESH5', type: 'percent', value: 5, minSpend: 50000, active: true, label: '5% off orders above UGX 50,000' },
    ],
    // Real reviews only — customers submit these from a product page and an
    // administrator approves them. No sample reviews are seeded.
    reviews: [],
    users: [],
    staff: [],
    orders: [],
    messages: [],
    subscribers: [],
    stockMovements: [],
    auditLogs: [],
  };
}

/* ------------------------------------------------------------------ */
/* Store                                                               */
/* ------------------------------------------------------------------ */

let cache = null;

const PROMO_DEFAULT = {
  tag: 'This week at Asaba',
  title: 'Great Shopping Starts Here.',
  text: 'Fresh arrivals, everyday essentials and friendly prices — all under one roof in Kyenjojo.',
  ctaLabel: 'Shop Deals',
  ctaHref: '/offers',
  image: '/img/fruit-bowl.jpg',
};

function ensure() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(seed(), null, 2));
  }
}

/**
 * Brings an existing store up to the current schema without losing records.
 * Runs once per version bump and writes the result back to disk.
 */
function migrate(d) {
  const version = (d.meta && d.meta.version) || 1;
  if (version >= 3) return false;

  d.categories = (d.categories || []).map((c) => ({ active: true, ...c }));
  // Seeded sample reviews were never real customer feedback: drop anything
  // that is not tied to a registered customer.
  d.reviews = (d.reviews || []).filter((r) => r.userId);
  d.orders = (d.orders || []).map((o) => ({
    ...o,
    statusHistory:
      o.statusHistory && o.statusHistory.length
        ? o.statusHistory
        : [{ status: o.status || 'pending', at: o.createdAt, by: 'system' }],
  }));
  d.users = (d.users || []).map((u) => ({ addresses: [], ...u }));
  d.stockMovements = d.stockMovements || [];
  d.settings = d.settings || {};
  if (d.settings.lowStockThreshold === undefined) d.settings.lowStockThreshold = 6;
  if (!d.settings.promoBanner) d.settings.promoBanner = { ...PROMO_DEFAULT };
  d.meta = { ...(d.meta || {}), version: 3 };
  return true;
}

export function db() {
  const context = requestContext();
  if (context) return context.state;
  if (cache) return cache;
  ensure();
  cache = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  if (migrate(cache)) save();
  return cache;
}

export function save() {
  const context = requestContext();
  if (context) {
    context.dirty = true;
    return;
  }
  if (!cache) return;
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(cache, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

export function replaceCache(state) {
  cache = state;
  return cache;
}

export function nextId(prefix) {
  return id(prefix);
}

export function audit(action, detail = {}) {
  const d = db();
  d.auditLogs.unshift({ id: id('log'), action, detail, at: now() });
  d.auditLogs = d.auditLogs.slice(0, 500);
}

/* ------------------------------------------------------------------ */
/* Query helpers                                                       */
/* ------------------------------------------------------------------ */

export function categoryById(catId) {
  return db().categories.find((c) => c.id === catId);
}

export function productBySlug(slug) {
  return db().products.find((p) => p.slug === slug);
}

export function productById(prdId) {
  return db().products.find((p) => p.id === prdId);
}

export function publishedProducts() {
  return db().products.filter((p) => p.published);
}

export function activeCategories() {
  return db()
    .categories.filter((c) => c.active !== false)
    .sort((a, b) => (a.order || 0) - (b.order || 0));
}

export function approvedReviews(productId) {
  return db().reviews.filter((r) => r.productId === productId && r.approved);
}

/** Rating and review count derived from real, approved customer reviews only. */
export function reviewSummary(productId) {
  const list = approvedReviews(productId);
  if (!list.length) return { count: 0, rating: 0 };
  const avg = list.reduce((s, r) => s + r.rating, 0) / list.length;
  return { count: list.length, rating: Math.round(avg * 10) / 10 };
}

export function recordStock(product, delta, reason, by = 'system') {
  const d = db();
  d.stockMovements.unshift({
    id: id('mov'),
    productId: product.id,
    productName: product.name,
    delta,
    stockAfter: product.stock,
    reason,
    by,
    at: now(),
  });
  d.stockMovements = d.stockMovements.slice(0, 500);
}

export function relatedProducts(product, limit = 4) {
  return publishedProducts()
    .filter((p) => p.categoryId === product.categoryId && p.id !== product.id)
    .slice(0, limit);
}

export function orderByNumber(number) {
  return db().orders.find((o) => o.number === number);
}

export function findDiscount(code) {
  return db().discounts.find(
    (d) => d.active && d.code.toUpperCase() === String(code || '').toUpperCase(),
  );
}

export function createOrder(payload) {
  const d = db();
  let number = `ASB-${Date.now().toString().slice(-8)}`;
  while (d.orders.some((o) => o.number === number)) number = `ASB-${Date.now().toString().slice(-8)}${crypto.randomInt(10, 99)}`;
  const order = {
    id: id('ord'),
    number,
    createdAt: now(),
    status: 'pending',
    paymentStatus: 'pending',
    statusHistory: [{ status: 'pending', at: now(), by: 'customer' }],
    ...payload,
  };
  d.orders.unshift(order);
  for (const item of order.items) {
    const p = d.products.find((x) => x.id === item.productId);
    if (p) {
      const delta = Math.min(p.stock, item.qty);
      p.stock = Math.max(0, p.stock - item.qty);
      p.updatedAt = now();
      recordStock(p, -delta, `Order ${order.number}`, 'customer');
    }
  }
  audit('order.created', { number: order.number, total: order.total });
  save();
  return order;
}

export function settings() {
  return db().settings;
}

export { slugify, now };
