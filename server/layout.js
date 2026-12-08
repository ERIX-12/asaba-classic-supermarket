// Shared layout, navigation, footer and reusable UI components.

import { db, settings as getSettings, categoryById, activeCategories, reviewSummary } from './data.js';

const ASSET_VERSION = process.env.ASSET_VERSION || '3';

export const esc = (s = '') =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const money = (n) =>
  'UGX ' + Number(n || 0).toLocaleString('en-UG', { maximumFractionDigits: 0 });

export const stars = (rating = 0) => {
  const full = Math.round(rating);
  let out = '';
  for (let i = 1; i <= 5; i++) {
    out += `<svg width="13" height="13" viewBox="0 0 24 24" fill="${i <= full ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 2.5l2.9 5.9 6.6.9-4.8 4.6 1.2 6.5L12 17.8 6.1 20.4l1.2-6.5L2.5 9.3l6.6-.9z"/></svg>`;
  }
  return `<span class="stars" aria-label="${rating} out of 5">${out}</span>`;
};

const P = {
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  arrowLeft: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
  chevronDown: '<path d="M6 9l6 6 6-6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
  heart: '<path d="M12 20s-7-4.6-9.3-8.4C1 8.3 3 5 6.4 5c2 0 3.4 1.1 4.2 2.3C11.4 6.1 12.8 5 14.8 5 18.2 5 20.2 8.3 21.3 11.6 19 15.4 12 20 12 20z"/>',
  bag: '<path d="M6 8h12l1 12H5L6 8z"/><path d="M9 8a3 3 0 0 1 6 0"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  truck: '<path d="M1 5h13v11H1z"/><path d="M14 8h4l3 3v5h-7"/><circle cx="5.5" cy="18.5" r="1.8"/><circle cx="17.5" cy="18.5" r="1.8"/>',
  store: '<path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v11h16V9"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M9 20v-6h6v6"/>',
  leaf: '<path d="M20 4c-9 0-16 4-16 11a5 5 0 0 0 5 5c7 0 11-7 11-16z"/><path d="M4 20C8 16 12 12 18 6"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  whatsapp: '<path d="M3 21l1.6-4.5A8.5 8.5 0 1 1 12 20.5c-1.6 0-3-.4-4.3-1.1L3 21z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5.6 0 1-.5 1-1l-1.4-.8-1 .8c-1-.5-1.8-1.3-2.3-2.3l.8-1L10.8 9c-.5 0-1.8.1-1.8.5z"/>',
  facebook: '<path d="M14 8h3V4h-3c-2.2 0-4 1.8-4 4v2H7v4h3v6h4v-6h3l1-4h-4V8.5c0-.3.2-.5.5-.5z"/>',
  instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1"/>',
  tiktok: '<path d="M14 4v9.5a3.5 3.5 0 1 1-3-3.5"/><path d="M14 4c.5 3 2.5 4.5 5 4.8"/>',
  youtube: '<rect x="2.5" y="6" width="19" height="12" rx="4"/><path d="M10 9.5l5 2.5-5 2.5z"/>',
  card: '<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19"/><path d="M6 15h4"/>',
  sparkles: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/>',
  box: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2 2 2 0 1 1-4 0 1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 4.6 15a2 2 0 1 1 0-4 1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 11.5 4a2 2 0 1 1 4 0 1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 22.4 11a2 2 0 1 1 0 4 1.7 1.7 0 0 0-1.2 2.9z"/>',
  users: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3.1-7 7-7s7 3 7 7"/><path d="M17 4a4 4 0 0 1 0 8M22 21c0-3-1.5-5.5-4-6.6"/>',
  message: '<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9 9 0 0 1-3.9-1L3 20l1.1-4.1a8.4 8.4 0 0 1-1-4A8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4 2v-8z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  gift: '<rect x="3" y="8" width="18" height="4"/><path d="M5 12v9h14v-9M12 8v13"/><path d="M12 8C12 5 10 3 8 3S5 5 7 6.5 12 8 12 8zM12 8c0-3 2-5 4-5s3 2 1 3.5S12 8 12 8z"/>',
  wallet: '<path d="M3 7a2 2 0 0 1 2-2h14v4"/><rect x="3" y="7" width="18" height="12" rx="2"/><path d="M16 13h3"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
  percent: '<path d="M19 5L5 19"/><circle cx="7.5" cy="7.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/>',
  location: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  tag: '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0l-7-7A2 2 0 0 1 3 12.2V5a2 2 0 0 1 2-2h7.2a2 2 0 0 1 1.4.6l7 7a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.4"/>',
  star: '<path d="M12 3l2.9 5.9 6.6.9-4.8 4.6 1.2 6.5L12 17.8 6.1 20.4l1.2-6.5L2.5 9.3l6.6-.9z"/>',
  clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2.8h6V4M9 10h6M9 14h6M9 18h4"/>',
  printer: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 17h12v4H6z"/>',
};

export const icon = (name, size = 20, extra = '') =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${P[name] || ''}</svg>`;

export const logo = (size = 46) => `
<svg class="brand-logo" width="${size}" height="${size}" viewBox="0 0 48 48" fill="none" role="img" aria-label="Asaba Classic Supermarket logo">
  <rect width="48" height="48" rx="13" fill="#164B35"/>
  <path d="M24 8c5.2 1.5 6.8 7 0 12.5C17.2 15 18.8 9.5 24 8z" fill="#B7D96C"/>
  <path d="M24 20.5V27" stroke="#F8F8F1" stroke-width="1.8" stroke-linecap="round"/>
  <path d="M13 26h22l-2.4 12.2a2 2 0 0 1-2 1.6H17.4a2 2 0 0 1-2-1.6L13 26z" fill="#F8F8F1"/>
  <path d="M17 30h14M18.2 34h11.6" stroke="#164B35" stroke-width="1.6" stroke-linecap="round"/>
  <circle cx="24" cy="26" r="1.4" fill="#D5AD57"/>
</svg>`;

const navLinks = [
  { href: '/', label: 'Home', key: 'home' },
  { href: '/shop', label: 'Shop', key: 'shop', mega: true },
  { href: '/categories', label: 'Categories', key: 'categories' },
  { href: '/offers', label: 'Offers', key: 'offers' },
  { href: '/about', label: 'About Us', key: 'about' },
  { href: '/contact', label: 'Contact', key: 'contact' },
];

function header(active = '') {
  const s = getSettings();
  const cats = activeCategories();
  return `
<div class="announce">
  <div class="container">${esc(s.announcement)} &nbsp;·&nbsp; <a href="/find-us">Find our store in ${esc(s.town)}</a></div>
</div>
<header class="site-header" id="siteHeader">
  <div class="container header-inner">
    <a class="brand" href="/" aria-label="Asaba Classic Supermarket home">
      ${logo(46)}
      <span class="brand-text">
        <span class="brand-name">ASABA CLASSIC</span>
        <span class="brand-sub">Supermarket</span>
      </span>
    </a>

    <nav class="nav" aria-label="Primary">
      ${navLinks
        .map(
          (l) => `
        <div class="nav-item ${l.mega ? 'has-mega' : ''}">
          <a class="nav-link ${active === l.key ? 'active' : ''}" href="${l.href}">${l.label}${
            l.mega ? icon('chevronDown', 15) : ''
          }</a>
          ${
            l.mega
              ? `<div class="mega" role="menu">
                  <div class="mega-grid">
                    ${cats
                      .map(
                        (c) =>
                          `<a class="mega-link" href="/shop?category=${c.slug}"><span class="dot"></span>${esc(
                            c.name,
                          )}</a>`,
                      )
                      .join('')}
                    <a class="mega-link" href="/shop"><span class="dot"></span>View all products</a>
                    <a class="mega-link" href="/offers"><span class="dot"></span>Today's offers</a>
                  </div>
                  <a class="mega-promo" href="/offers">
                    <img src="/img/fruit-bowl.jpg" alt="Fresh fruit selection at Asaba Classic Supermarket" loading="lazy" />
                    <div class="mega-promo-body">
                      <strong>Fresh every day</strong>
                      <span>Hand-picked produce &amp; everyday essentials</span>
                    </div>
                  </a>
                </div>`
              : ''
          }
        </div>`,
        )
        .join('')}
    </nav>

    <div class="header-actions">
      <div class="search-wrap">
        <form class="search-field" action="/shop" method="get" role="search">
          <input id="siteSearch" name="q" type="search" placeholder="Search products…" autocomplete="off" aria-label="Search products" />
          <button type="submit" aria-label="Search">${icon('search', 18)}</button>
        </form>
        <div class="search-results" id="searchResults" role="listbox"></div>
      </div>
      <a class="icon-btn" href="/account" aria-label="Your account">${icon('user', 19)}</a>
      <a class="icon-btn" href="/wishlist" aria-label="Wishlist">
        ${icon('heart', 19)}<span class="count-badge" id="wishCount" hidden>0</span>
      </a>
      <button class="icon-btn" id="cartOpen" aria-label="Open shopping cart">
        ${icon('bag', 19)}<span class="count-badge" id="cartCount" hidden>0</span>
      </button>
      <button class="icon-btn mobile-toggle" id="mobileOpen" aria-label="Open menu">${icon('menu', 20)}</button>
    </div>
  </div>
</header>

<div class="mobile-drawer" id="mobileDrawer">
  <div class="scrim" data-close-drawer></div>
  <aside class="drawer-panel" aria-label="Mobile menu">
    <div class="drawer-head">
      <span class="brand">${logo(40)}<span class="brand-text"><span class="brand-name">ASABA CLASSIC</span><span class="brand-sub">Supermarket</span></span></span>
      <button class="icon-btn" data-close-drawer aria-label="Close menu">${icon('close', 18)}</button>
    </div>
    <form class="search-field" action="/shop" method="get" style="width:100%;margin-bottom:10px">
      <input name="q" type="search" placeholder="Search products…" aria-label="Search products" />
      <button type="submit" aria-label="Search">${icon('search', 18)}</button>
    </form>
    <nav class="drawer-nav" aria-label="Mobile">
      ${navLinks.map((l) => `<a href="${l.href}">${l.label}</a>`).join('')}
      <a href="/find-us">Find Our Store</a>
      <a href="/track">Track Order</a>
      <a href="/faq">FAQs</a>
    </nav>
    <div class="drawer-foot">
      <a class="btn btn-primary btn-block" href="/shop">Start Shopping</a>
      <a class="btn btn-ghost btn-block" href="tel:${esc(s.phoneIntl.replace(/\s/g, ''))}">${icon('phone', 17)} Call ${esc(s.phone)}</a>
    </div>
  </aside>
</div>`;
}

function footer() {
  const s = getSettings();
  const cats = activeCategories().slice(0, 6);
  return `
<footer class="site-footer">
  <div class="container">
    <div class="footer-grid">
      <div class="footer-brand">
        <span class="brand">${logo(44)}<span class="brand-text"><span class="brand-name">ASABA CLASSIC</span><span class="brand-sub">Supermarket</span></span></span>
        <p>${esc(s.aboutStory.slice(0, 150))}…</p>
        <div class="social-row">
          <a href="${esc(s.socials.facebook)}" target="_blank" rel="noopener" aria-label="Facebook">${icon('facebook', 17)}</a>
          <a href="${esc(s.socials.instagram)}" target="_blank" rel="noopener" aria-label="Instagram">${icon('instagram', 17)}</a>
          <a href="${esc(s.socials.tiktok)}" target="_blank" rel="noopener" aria-label="TikTok">${icon('tiktok', 17)}</a>
          <a href="${esc(s.socials.youtube)}" target="_blank" rel="noopener" aria-label="YouTube">${icon('youtube', 17)}</a>
        </div>
      </div>
      <div class="footer-col">
        <h4>Shop</h4>
        <a href="/shop">All products</a>
        <a href="/categories">Categories</a>
        <a href="/offers">Offers &amp; deals</a>
        <a href="/wishlist">Wishlist</a>
        <a href="/cart">Shopping cart</a>
      </div>
      <div class="footer-col">
        <h4>Explore</h4>
        <a href="/about">About us</a>
        <a href="/find-us">Find our store</a>
        <a href="/delivery">Delivery information</a>
        <a href="/faq">FAQs</a>
        <a href="/track">Track your order</a>
      </div>
      <div class="footer-col">
        <h4>Visit &amp; contact</h4>
        <p>${esc(s.landmark)}<br />${esc(s.town)}, ${esc(s.country)}</p>
        <a href="tel:${esc(s.phoneIntl.replace(/\s/g, ''))}">${esc(s.phoneIntl)}</a>
        <a href="mailto:${esc(s.email)}">${esc(s.email)}</a>
        <p>${esc(s.hours)}</p>
      </div>
    </div>
    <div class="footer-bottom">
      <span>© ${new Date().getFullYear()} Asaba Classic Supermarket. All rights reserved.</span>
      <span>
        <a href="/privacy">Privacy</a> &nbsp;·&nbsp; <a href="/terms">Terms</a> &nbsp;·&nbsp; <a href="/delivery">Delivery</a>
      </span>
      <span class="footer-badge">${icon('shield', 15)} Secure checkout · UGX prices</span>
    </div>
  </div>
</footer>`;
}

export function productCard(p) {
  const cat = categoryById(p.categoryId);
  const discount = p.oldPrice ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
  const stockClass = p.stock <= 0 ? 'out' : p.stock <= 6 ? 'low' : 'in';
  const stockLabel = p.stock <= 0 ? 'Out of stock' : p.stock <= 6 ? `Only ${p.stock} left` : 'In stock';
  const rev = reviewSummary(p.id);
  return `
<article class="product-card" data-product-id="${p.id}">
  <div class="pc-media">
    <a href="/product/${p.slug}" aria-label="${esc(p.name)}">
      <img src="${p.image}" alt="${esc(p.name)}${cat ? ' — ' + esc(cat.name) : ''}" loading="lazy" />
    </a>
    ${discount ? `<span class="pc-badge">−${discount}%</span>` : p.featured ? `<span class="pc-badge lime">Featured</span>` : ''}
    <div class="pc-actions">
      <button class="pc-act js-wish" data-id="${p.id}" aria-label="Add ${esc(p.name)} to wishlist">${icon('heart', 17)}</button>
      <button class="pc-act js-quick" data-id="${p.id}" aria-label="Quick view ${esc(p.name)}">${icon('eye', 17)}</button>
    </div>
  </div>
  <div class="pc-body">
    <span class="pc-brand">${esc(p.brand)}</span>
    <h3 class="pc-name"><a href="/product/${p.slug}">${esc(p.name)}</a></h3>
    <div class="pc-rating">${rev.count ? `${stars(rev.rating)} <span>${rev.rating.toFixed(1)} (${rev.count})</span>` : '<span class="pc-norev">No reviews yet</span>'}</div>
    <div class="pc-price">
      <span class="now">${money(p.price)}</span>
      ${p.oldPrice ? `<span class="was">${money(p.oldPrice)}</span>` : ''}
    </div>
    <span class="pc-stock ${stockClass}">${icon(stockClass === 'out' ? 'close' : 'check', 12)} ${stockLabel}</span>
    <div class="pc-foot">
      <button class="btn btn-primary btn-sm pc-add js-add" data-id="${p.id}" ${p.stock <= 0 ? 'disabled' : ''}>
        ${icon('bag', 16)} ${p.stock <= 0 ? 'Sold out' : 'Add to cart'}
      </button>
    </div>
  </div>
</article>`;
}

export function categoryCard(c) {
  const count = db().products.filter((p) => p.categoryId === c.id && p.published).length;
  return `
<a class="cat-card" href="/shop?category=${c.slug}">
  <img src="${c.image}" alt="${esc(c.name)} — product category" loading="lazy" />
  <div class="cat-body">
    <h3>${esc(c.name)}</h3>
    <span>${count} products ${icon('arrowRight', 13)}</span>
  </div>
</a>`;
}

function drawers() {
  const s = getSettings();
  return `
<div class="cart-drawer" id="cartDrawer" aria-hidden="true">
  <div class="scrim" data-close-cart></div>
  <aside class="panel" aria-label="Shopping cart">
    <div class="cart-drawer-head">
      <h3>Your cart</h3>
      <button class="icon-btn" data-close-cart aria-label="Close cart">${icon('close', 18)}</button>
    </div>
    <div class="cart-drawer-body" id="cartDrawerBody"></div>
    <div class="cart-drawer-foot">
      <div class="summary-line"><span>Subtotal</span><strong id="drawerSubtotal">UGX 0</strong></div>
      <p class="summary-note">Delivery calculated at checkout. Free pickup available.</p>
      <a class="btn btn-primary btn-block" href="/checkout" style="margin-top:10px">Checkout ${icon('arrowRight', 16)}</a>
      <a class="btn btn-ghost btn-block" href="/cart" style="margin-top:8px">View cart</a>
    </div>
  </aside>
</div>

<div class="modal" id="quickView" aria-hidden="true" role="dialog" aria-label="Quick view">
  <div class="scrim" data-close-modal></div>
  <div class="modal-panel">
    <button class="modal-close" data-close-modal aria-label="Close">${icon('close', 18)}</button>
    <div id="quickViewBody"></div>
  </div>
</div>

<div class="support-fab">
  <a class="fab-btn fab-wa" href="https://wa.me/${esc(s.whatsapp)}" target="_blank" rel="noopener" aria-label="Chat on WhatsApp">${icon('whatsapp', 24)}</a>
  <a class="fab-btn fab-call" href="tel:${esc(s.phoneIntl.replace(/\s/g, ''))}" aria-label="Call the supermarket">${icon('phone', 22)}</a>
</div>

<div class="toast-wrap" id="toastWrap" aria-live="polite"></div>`;
}

export function layout({
  title,
  description = '',
  active = '',
  body = '',
  noindex = false,
  bodyClass = '',
  path = '/',
  structuredData = null,
}) {
  const s = getSettings();
  const products = db()
    .products.filter((p) => p.published)
    .map((p) => ({
      id: p.id,
      slug: p.slug,
      name: p.name,
      brand: p.brand,
      price: p.price,
      oldPrice: p.oldPrice,
      image: p.image,
      stock: p.stock,
      reviews: reviewSummary(p.id),
      categoryId: p.categoryId,
      categorySlug: p.categorySlug,
      description: p.description,
      featured: !!p.featured,
      bestseller: !!p.bestseller,
      createdAt: p.createdAt,
    }));
  const meta = {
    deliveryFee: s.deliveryFee,
    freeDeliveryOver: s.freeDeliveryOver,
    phone: s.phoneIntl,
    whatsapp: s.whatsapp,
    discounts: db()
      .discounts.filter((d) => d.active && (!d.expiresAt || new Date(d.expiresAt).getTime() >= Date.now()))
      .map((d) => ({ code: d.code, type: d.type, value: d.value, minSpend: d.minSpend, label: d.label })),
  };
  const fullTitle = title.includes('Asaba') ? title : `${title} · Asaba Classic Supermarket`;
  const doc = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(fullTitle)}</title>
  <meta name="description" content="${esc(description)}" />
  ${noindex ? '<meta name="robots" content="noindex,nofollow" />' : `<link rel="canonical" href="${esc(path)}" />`}
  <meta property="og:title" content="${esc(fullTitle)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:type" content="website" />
  <meta property="og:image" content="/img/hero-market.jpg" />
  <meta name="theme-color" content="#164B35" />
  <link rel="icon" href="/img/app-icon.svg" type="image/svg+xml" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/css/styles.css" />
  ${structuredData ? `<script type="application/ld+json">${JSON.stringify(structuredData)}</script>` : ''}
</head>
<body class="${esc(bodyClass)}">
  <a class="skip-link" href="#main">Skip to content</a>
  ${header(active)}
  <main id="main">${body}</main>
  ${footer()}
  ${drawers()}
  <script>window.__PRODUCTS = ${JSON.stringify(products)}; window.__STORE = ${JSON.stringify(meta)};</script>
  <script src="/js/app.js" defer></script>
</body>
</html>`;
  return doc.replace(/\/img\/([A-Za-z0-9_.-]+\.(?:jpg|jpeg|png|webp|svg))(?![?\w])/g, `/img/$1?v=${ASSET_VERSION}`);
}

export function pageHero({ title, subtitle, crumbs = [], image = '' }) {
  return `
<section class="page-hero">
  <div class="container">
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a href="/">Home</a>
      ${crumbs.map((c) => `${icon('arrowRight', 12)} ${c.href ? `<a href="${c.href}">${esc(c.label)}</a>` : `<span>${esc(c.label)}</span>`}`).join(' ')}
    </nav>
    <h1>${esc(title)}</h1>
    ${subtitle ? `<p>${esc(subtitle)}</p>` : ''}
  </div>
</section>`;
}

export function emptyState({ title, text, cta = '/shop', ctaLabel = 'Browse products', iconName = 'bag' }) {
  return `
<div class="empty-state">
  <div class="es-icon">${icon(iconName, 30)}</div>
  <h3>${esc(title)}</h3>
  <p>${esc(text)}</p>
  <a class="btn btn-primary" href="${cta}">${esc(ctaLabel)}</a>
</div>`;
}
