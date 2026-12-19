// Server-rendered pages for Asaba Classic Supermarket.

import {
  db,
  settings,
  publishedProducts,
  activeCategories,
  categoryById,
  productBySlug,
  approvedReviews,
  reviewSummary,
  relatedProducts,
  findDiscount,
  orderByNumber,
} from './data.js';
import {
  layout,
  esc,
  money,
  icon,
  productCard,
  categoryCard,
  pageHero,
  emptyState,
  stars,
} from './layout.js';

const S = () => settings();

const mapEmbed = (s = S()) =>
  `https://www.google.com/maps?q=${encodeURIComponent(s.mapQuery)}&output=embed`;
const directionsUrl = (s = S()) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(s.mapQuery)}`;

const STATUS_FLOW = [
  ['pending', 'Order received', 'We have received your order and will confirm it shortly.'],
  ['confirmed', 'Confirmed', 'Our team has confirmed your order and started preparing it.'],
  ['processing', 'Processing', 'Your items are being picked and packed.'],
  ['ready_for_pickup', 'Ready for pickup', 'Your order is ready to collect in store.'],
  ['out_for_delivery', 'Out for delivery', 'Your order is on its way to you.'],
  ['delivered', 'Delivered', 'Your order has been completed. Thank you for shopping with us.'],
];
const STATUS_LABEL = Object.fromEntries(STATUS_FLOW.map(([k, l]) => [k, l]));
STATUS_LABEL.cancelled = 'Cancelled';

export function statusLabel(k) {
  return STATUS_LABEL[k] || k;
}

/* ================================================================== */
/* HOME                                                               */
/* ================================================================== */

const HERO_SLIDES = [
  {
    image: 'hero-market',
    alt: 'Shelves stocked with kitchenware and home goods at Asaba Classic Supermarket',
    badge: 'Fresh · Local · Convenient',
    title: 'Everything You Need. <span class="accent">All in One Place.</span>',
    sub: 'Discover quality groceries, fresh produce and everyday essentials at Asaba Classic Supermarket. Convenient shopping and everything your home needs, all in one place.',
    primary: { href: '/shop', label: 'Shop Now' },
    secondary: { href: '/categories', label: 'Explore Categories' },
  },
  {
    image: 'veg-basket',
    alt: 'Fresh vegetables and produce on display',
    badge: 'Fresh produce daily',
    title: 'Farm-Fresh Produce, <span class="accent">Picked for You.</span>',
    sub: 'Crisp vegetables, ripe fruit and everyday staples selected with care — shop online or visit us in Kyenjojo.',
    primary: { href: '/shop?category=vegetables', label: 'Shop Fresh Produce' },
    secondary: { href: '/offers', label: 'See Today’s Offers' },
  },
  {
    image: 'store-interior',
    alt: 'The in-store bakery department at Asaba Classic Supermarket',
    badge: 'Pickup & delivery',
    title: 'Shop Your Way — <span class="accent">In Store or Online.</span>',
    sub: 'Collect in store, arrange delivery, or browse the aisles in person. Shopping that fits around your day.',
    primary: { href: '/shop', label: 'Start Shopping' },
    secondary: { href: '/find-us', label: 'Find Our Store' },
  },
];

export function home() {
  const s = S();
  const products = publishedProducts();
  const featured = products.filter((p) => p.featured).slice(0, 8);
  const best = products.filter((p) => p.bestseller).slice(0, 8);
  const cats = activeCategories();

  const benefits = [
    ['leaf', 'Quality Products', 'Fresh produce and trusted everyday brands, selected with care.'],
    ['bag', 'Convenient Shopping', 'Browse, search and order online in minutes — day or night.'],
    ['store', 'In-Store Pickup', 'Order ahead and collect your packed items at the store.'],
    ['truck', 'Home Delivery', 'Doorstep delivery around Kyenjojo, arranged by our team.'],
  ];

  const body = `
<section class="hero">
  <div class="container">
    <div class="hero-track">
      ${HERO_SLIDES.map(
        (slide, i) => `
      <div class="hero-slide ${i === 0 ? 'active' : ''}" data-slide="${i}">
        <div class="hero-copy">
          <span class="eyebrow">${esc(slide.badge)}</span>
          <h1 class="hero-title">${slide.title}</h1>
          <p class="hero-sub">${esc(slide.sub)}</p>
          <div class="hero-actions">
            <a class="btn btn-primary" href="${slide.primary.href}">${esc(slide.primary.label)} ${icon('arrowRight', 17)}</a>
            <a class="btn btn-ghost" href="${slide.secondary.href}">${esc(slide.secondary.label)}</a>
          </div>
        </div>
        <div class="hero-media">
          <div class="hero-frame">
            <span class="hero-badge">${icon('sparkles', 13)} ${esc(s.town)}</span>
            <img src="/img/${slide.image}.jpg" alt="${esc(slide.alt)}" ${i === 0 ? '' : 'loading="lazy"'} />
          </div>
          ${
            s.reviewCount > 0
              ? `<div class="hero-chip chip-a">
            <span class="hc-icon">${icon('star', 18)}</span>
            <span><strong>${s.rating} / 5 rating</strong><span>${s.reviewCount} Google reviews</span></span>
          </div>`
              : ''
          }
          <div class="hero-chip chip-b">
            <span class="hc-icon">${icon('clock', 18)}</span>
            <span><strong>Open 24 hours</strong><span>Subject to confirmation</span></span>
          </div>
        </div>
      </div>`,
      ).join('')}
      <div class="hero-controls">
        <div class="hero-dots" role="tablist" aria-label="Hero slides">
          ${HERO_SLIDES.map((_, i) => `<button class="hero-dot ${i === 0 ? 'active' : ''}" data-hero-dot="${i}" aria-label="Slide ${i + 1}"></button>`).join('')}
        </div>
        <div class="hero-arrows">
          <button class="hero-arrow" id="heroPrev" aria-label="Previous slide">${icon('arrowLeft', 18)}</button>
          <button class="hero-arrow" id="heroNext" aria-label="Next slide">${icon('arrowRight', 18)}</button>
        </div>
      </div>
    </div>
  </div>
</section>

<div class="trust-strip">
  <div class="container trust-row">
    <span class="trust-item">${icon('pin', 17)} ${esc(s.landmark)}, ${esc(s.town)}</span>
    <span class="trust-item">${icon('phone', 17)} ${esc(s.phoneIntl)}</span>
    <span class="trust-item">${icon('clock', 17)} Open 24 hours</span>
    <span class="trust-item">${icon('card', 17)} Mobile money &amp; card</span>
    <span class="trust-item">${icon('truck', 17)} Pickup &amp; delivery</span>
  </div>
</div>

<section class="section">
  <div class="container">
    <div class="benefits reveal">
      ${benefits
        .map(
          ([ic, title, text]) => `
        <div class="benefit-card">
          <div class="benefit-icon">${icon(ic, 25)}</div>
          <h3>${title}</h3>
          <p>${text}</p>
        </div>`,
        )
        .join('')}
    </div>
  </div>
</section>

<section class="section" style="padding-top:0">
  <div class="container">
    <div class="carousel-head reveal">
      <div class="section-head" style="margin-bottom:0">
        <span class="eyebrow">Shop by category</span>
        <h2 class="section-title">Find exactly what you need</h2>
        <p class="section-sub">From fresh produce to household essentials — browse the aisles of Asaba Classic.</p>
      </div>
      <a class="link-arrow" href="/categories">All categories ${icon('arrowRight', 16)}</a>
    </div>
    <div class="cat-grid reveal">
      ${cats.slice(0, 8).map(categoryCard).join('')}
    </div>
  </div>
</section>

<section class="section" style="padding-top:0">
  <div class="container">
    <div class="carousel-head reveal">
      <div class="section-head" style="margin-bottom:0">
        <span class="eyebrow">Shop the shelves</span>
        <h2 class="section-title">Selected for your home</h2>
      </div>
      <a class="link-arrow" href="/shop">Shop all ${icon('arrowRight', 16)}</a>
    </div>
    <div class="tabbar product-tabs" id="homeTabs" role="tablist" aria-label="Product collections">
      <button class="active" role="tab" aria-selected="true" aria-controls="homeTabPanel" id="homeTab-featured" data-home-tab="featured">Featured</button>
      <button role="tab" aria-selected="false" aria-controls="homeTabPanel" id="homeTab-bestsellers" data-home-tab="bestsellers">Best Sellers</button>
      <button role="tab" aria-selected="false" aria-controls="homeTabPanel" id="homeTab-new" data-home-tab="new">New Arrivals</button>
      <button role="tab" aria-selected="false" aria-controls="homeTabPanel" id="homeTab-offers" data-home-tab="offers">Special Offers</button>
    </div>
    <div class="product-grid reveal" id="homeTabPanel" role="tabpanel" aria-labelledby="homeTab-featured" tabindex="0">${featured.map(productCard).join('')}</div>
  </div>
</section>

<section class="section" style="padding-top:0">
  <div class="container">
    <div class="promo-banner reveal">
      <img src="${esc((s.promoBanner || {}).image || '/img/fruit-bowl.jpg')}" alt="${esc((s.promoBanner || {}).title || 'Current promotion')}" loading="lazy" />
      <div>
        <span class="promo-tag">${esc((s.promoBanner || {}).tag || 'This week at Asaba')}</span>
        <h2>${esc((s.promoBanner || {}).title || 'Great Shopping Starts Here.')}</h2>
        <p>${esc((s.promoBanner || {}).text || '')}</p>
        <a class="btn btn-gold" href="${esc((s.promoBanner || {}).ctaHref || '/offers')}">${esc((s.promoBanner || {}).ctaLabel || 'Shop Deals')} ${icon('arrowRight', 17)}</a>
      </div>
    </div>
  </div>
</section>

<section class="section" style="padding-top:0">
  <div class="container">
    <div class="carousel-head reveal">
      <div class="section-head" style="margin-bottom:0">
        <span class="eyebrow">Best sellers</span>
        <h2 class="section-title">Loved by our customers</h2>
      </div>
      <div class="carousel-nav">
        <button class="hero-arrow" id="bestPrev" aria-label="Scroll best sellers left">${icon('arrowLeft', 18)}</button>
        <button class="hero-arrow" id="bestNext" aria-label="Scroll best sellers right">${icon('arrowRight', 18)}</button>
      </div>
    </div>
    <div class="carousel-track reveal" id="bestTrack">
      ${best.map((p) => `<div>${productCard(p)}</div>`).join('')}
    </div>
  </div>
</section>

<section class="section" style="padding-top:0">
  <div class="container">
    <div class="split">
      <div class="about-media reveal">
        <div class="main-img"><img src="/img/store-interior.jpg" alt="Stocked bakery and grocery shelves inside Asaba Classic Supermarket" loading="lazy" /></div>
        <div class="float-img"><img src="/img/veg-basket.jpg" alt="Fresh vegetables on display" loading="lazy" /></div>
        ${s.reviewCount > 0 ? `<div class="gold-badge"><strong>${s.rating}/5</strong><span>${s.reviewCount} Google reviews</span></div>` : ''}
      </div>
      <div class="about-copy reveal">
        <span class="eyebrow">About Asaba Classic</span>
        <h2 class="section-title">A local supermarket built around your everyday needs.</h2>
        <p>${esc(s.aboutStory)}</p>
        <div class="stats-row">
          <div class="stat-block"><strong>24h</strong><span>Open hours*</span></div>
          <div class="stat-block"><strong>12</strong><span>Product categories</span></div>
          <div class="stat-block"><strong>${s.town}</strong><span>Our home</span></div>
        </div>
        <a class="btn btn-dark" href="/about">Discover Our Story ${icon('arrowRight', 17)}</a>
        <p class="summary-note" style="margin-top:14px">*Opening hours subject to confirmation by management.</p>
      </div>
    </div>
  </div>
</section>

<section class="section" style="padding-top:0">
  <div class="container">
    <div class="section-head center reveal">
      <span class="eyebrow">Why choose us</span>
      <h2 class="section-title">Shopping made simple and dependable</h2>
    </div>
    <div class="why-grid reveal">
      ${[
        ['Convenient location', `Right in ${s.town}, ${s.landmark.toLowerCase()} — easy to reach on your way through town.`],
        ['Fresh produce', 'Fruit and vegetables chosen for everyday freshness, not shelf life.'],
        ['Everyday essentials', 'Groceries, household and personal care items in one convenient place.'],
        ['Shopping convenience', 'Browse and order online, then pick up or arrange delivery.'],
        ['Pickup & delivery', 'Collect your packed order in store or have it brought to your door.'],
        ['Friendly service', 'A local team that knows the community and cares about your shop.'],
      ]
        .map(
          ([t, d], i) => `
        <div class="why-item">
          <span class="num">0${i + 1}</span>
          <h3>${esc(t)}</h3>
          <p>${esc(d)}</p>
        </div>`,
        )
        .join('')}
    </div>
  </div>
</section>

<section class="section map-section">
  <div class="container">
    <div class="map-split">
      <div class="reveal">
        <span class="eyebrow on-dark">Find our store</span>
        <h2 class="section-title">Visit us in ${esc(s.town)}</h2>
        <p>We are located ${esc(s.landmark.toLowerCase())}. Pop in for fresh produce and everyday essentials, or get directions below.</p>
        <div class="map-detail">${icon('pin', 20)}<span><strong>Location</strong><span>${esc(s.landmark)}, ${esc(s.town)}, ${esc(s.country)}</span></span></div>
        <div class="map-detail">${icon('phone', 20)}<span><strong>Call us</strong><span>${esc(s.phoneIntl)}</span></span></div>
        <div class="map-detail">${icon('clock', 20)}<span><strong>Opening hours</strong><span>${esc(s.hours)}</span></span></div>
        <div class="map-actions">
          <a class="btn btn-gold" href="${directionsUrl(s)}" target="_blank" rel="noopener">${icon('pin', 17)} Get Directions</a>
          <a class="btn btn-light" href="tel:${esc(s.phoneIntl.replace(/\s/g, ''))}">${icon('phone', 17)} Call Now</a>
        </div>
      </div>
      <div class="map-frame reveal">
        <iframe title="Map showing Asaba Classic Supermarket in Kyenjojo" src="${mapEmbed(s)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>
      </div>
    </div>
    <p class="summary-note" style="color:rgba(255,255,255,0.6);margin-top:18px">Map shows the ${esc(s.town)} area around ${esc(s.landmark)}. Exact pin to be confirmed by management.</p>
  </div>
</section>

<section class="section">
  <div class="container">
    <div class="newsletter reveal">
      <div class="newsletter-inner">
        <div>
          <span class="eyebrow">Stay in the loop</span>
          <h2>Fresh arrivals &amp; offers, straight to your inbox.</h2>
          <p>Join our newsletter for new products, seasonal offers and store news.</p>
        </div>
        <div>
          <form class="newsletter-form" data-newsletter>
            <input type="email" name="email" placeholder="Your email address" required aria-label="Email address" />
            <button class="btn btn-dark" type="submit">Subscribe</button>
          </form>
          <p class="newsletter-note">We respect your privacy. Unsubscribe at any time.</p>
        </div>
      </div>
    </div>
  </div>
</section>`;

  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'GroceryStore',
    name: s.businessName,
    telephone: s.phoneIntl,
    address: {
      '@type': 'PostalAddress',
      addressLocality: s.town,
      addressCountry: 'UG',
      streetAddress: s.landmark,
    },
    openingHours: 'Mo-Su 00:00-24:00',
    ...(s.reviewCount > 0
      ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: s.rating, reviewCount: s.reviewCount } }
      : {}),
  };

  return layout({
    title: 'Asaba Classic Supermarket · Kyenjojo, Uganda',
    description:
      'Shop quality groceries, fresh produce and everyday essentials online at Asaba Classic Supermarket in Kyenjojo, Uganda. Pickup and delivery available.',
    active: 'home',
    body,
    path: '/',
    structuredData,
  });
}

/* ================================================================== */
/* SHOP                                                               */
/* ================================================================== */

export function shop(query) {
  const s = S();
  const cats = activeCategories();
  const all = publishedProducts();

  const category = query.get('category') || '';
  const brand = query.get('brand') || '';
  const q = (query.get('q') || '').trim();
  const min = parseInt(query.get('min') || '0', 10) || 0;
  const max = parseInt(query.get('max') || '0', 10) || 0;
  const sort = query.get('sort') || 'featured';
  const inStock = query.get('stock') === 'in';
  const page = Math.max(1, parseInt(query.get('page') || '1', 10) || 1);
  const perPage = 12;

  let list = all.slice();
  if (category) list = list.filter((p) => p.categorySlug === category);
  if (brand) list = list.filter((p) => p.brand === brand);
  if (q) {
    const t = q.toLowerCase();
    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(t) ||
        p.brand.toLowerCase().includes(t) ||
        p.description.toLowerCase().includes(t),
    );
  }
  if (min) list = list.filter((p) => p.price >= min);
  if (max) list = list.filter((p) => p.price <= max);
  if (inStock) list = list.filter((p) => p.stock > 0);

  // "Popularity" is derived from real reviews and best-seller flags, never a
  // stored rating, so it cannot be inflated by seed data.
  const popularity = (p) => {
    const rev = reviewSummary(p.id);
    return rev.count * 10 + rev.rating + (p.bestseller ? 3 : 0);
  };
  if (sort === 'price-asc') list.sort((a, b) => a.price - b.price);
  else if (sort === 'price-desc') list.sort((a, b) => b.price - a.price);
  else if (sort === 'newest') list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  else if (sort === 'popular') list.sort((a, b) => popularity(b) - popularity(a));
  else list.sort((a, b) => Number(b.featured) - Number(a.featured) || popularity(b) - popularity(a));

  const total = list.length;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const current = Math.min(page, pages);
  const slice = list.slice((current - 1) * perPage, current * perPage);

  const brands = [...new Set(all.map((p) => p.brand))].sort();
  const activeCat = cats.find((c) => c.slug === category);
  const buildUrl = (over = {}) => {
    const u = new URLSearchParams(query);
    for (const [k, v] of Object.entries(over)) {
      if (v === '' || v == null) u.delete(k);
      else u.set(k, v);
    }
    const str = u.toString();
    return `/shop${str ? '?' + str : ''}`;
  };
  const chips = [];
  if (activeCat) chips.push({ label: activeCat.name, clear: buildUrl({ category: '', page: '' }) });
  if (brand) chips.push({ label: brand, clear: buildUrl({ brand: '', page: '' }) });
  if (q) chips.push({ label: `“${q}”`, clear: buildUrl({ q: '', page: '' }) });
  if (min) chips.push({ label: `From ${money(min)}`, clear: buildUrl({ min: '', page: '' }) });
  if (max) chips.push({ label: `Up to ${money(max)}`, clear: buildUrl({ max: '', page: '' }) });
  if (inStock) chips.push({ label: 'In stock only', clear: buildUrl({ stock: '', page: '' }) });

  const body = `
${pageHero({
  title: activeCat ? activeCat.name : q ? `Search results for “${q}”` : 'Shop the aisles',
  subtitle: activeCat ? activeCat.blurb : 'Quality groceries, fresh produce and everyday essentials — delivered or ready for pickup.',
  crumbs: [{ label: 'Shop' }],
})}
<section class="section">
  <div class="container">
    <div class="shop-layout">
      <aside class="filters" id="filtersPanel" aria-label="Filters">
        <div class="filter-head">
          <h3>Filters</h3>
          <a href="/shop" class="link-arrow" style="font-size:0.78rem">Reset</a>
        </div>
        <form method="get" action="/shop" id="filterForm">
          ${q ? `<input type="hidden" name="q" value="${esc(q)}" />` : ''}
          <div class="filter-group">
            <h4>Category</h4>
            <label class="filter-opt"><input type="radio" name="category" value="" ${!category ? 'checked' : ''} /> All categories</label>
            ${cats
              .map(
                (c) =>
                  `<label class="filter-opt"><input type="radio" name="category" value="${c.slug}" ${category === c.slug ? 'checked' : ''} /> ${esc(c.name)} <span class="count">${all.filter((p) => p.categorySlug === c.slug).length}</span></label>`,
              )
              .join('')}
          </div>
          <div class="filter-group">
            <h4>Brand</h4>
            <select class="select" name="brand">
              <option value="">All brands</option>
              ${brands.map((b) => `<option value="${esc(b)}" ${brand === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}
            </select>
          </div>
          <div class="filter-group">
            <h4>Price (UGX)</h4>
            <div class="price-inputs">
              <input type="number" name="min" placeholder="Min" min="0" value="${min || ''}" aria-label="Minimum price" />
              <span>–</span>
              <input type="number" name="max" placeholder="Max" min="0" value="${max || ''}" aria-label="Maximum price" />
            </div>
          </div>
          <div class="filter-group">
            <h4>Availability</h4>
            <label class="filter-opt"><input type="checkbox" name="stock" value="in" ${inStock ? 'checked' : ''} /> In stock only</label>
          </div>
          <button class="btn btn-primary btn-block" type="submit">Apply filters</button>
        </form>
      </aside>

      <div>
        <div class="shop-toolbar">
          <span class="result-count"><strong>${total}</strong> product${total === 1 ? '' : 's'}${activeCat ? ` in ${esc(activeCat.name)}` : ''}</span>
          <div class="toolbar-right">
            <button class="btn btn-ghost btn-sm filter-toggle" id="filterToggle">${icon('filter', 16)} Filters</button>
            <form method="get" action="/shop">
              ${[...query.entries()]
                .filter(([k]) => k !== 'sort' && k !== 'page')
                .map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}" />`)
                .join('')}
              <select class="sort-select" name="sort" onchange="this.form.submit()" aria-label="Sort products">
                <option value="featured" ${sort === 'featured' ? 'selected' : ''}>Featured</option>
                <option value="price-asc" ${sort === 'price-asc' ? 'selected' : ''}>Price: low to high</option>
                <option value="price-desc" ${sort === 'price-desc' ? 'selected' : ''}>Price: high to low</option>
                <option value="popular" ${sort === 'popular' ? 'selected' : ''}>Top rated</option>
                <option value="newest" ${sort === 'newest' ? 'selected' : ''}>Newest</option>
              </select>
            </form>
          </div>
        </div>

        ${chips.length ? `<div class="active-filters">${chips.map((c) => `<span class="chip">${esc(c.label)} <a href="${c.clear}" aria-label="Remove filter">${icon('close', 12)}</a></span>`).join('')}</div>` : ''}

        ${slice.length ? `<div class="product-grid three">${slice.map(productCard).join('')}</div>` : emptyState({ title: 'No products found', text: 'Try removing a filter or searching for something else.', iconName: 'search' })}

        ${
          pages > 1
            ? `<nav class="pagination" aria-label="Pagination">
                ${current > 1 ? `<a class="page-btn" href="${buildUrl({ page: current - 1 })}" aria-label="Previous page">${icon('arrowLeft', 16)}</a>` : ''}
                ${Array.from({ length: pages }, (_, i) => i + 1)
                  .map((n) => `<a class="page-btn ${n === current ? 'active' : ''}" href="${buildUrl({ page: n })}">${n}</a>`)
                  .join('')}
                ${current < pages ? `<a class="page-btn" href="${buildUrl({ page: current + 1 })}" aria-label="Next page">${icon('arrowRight', 16)}</a>` : ''}
              </nav>`
            : ''
        }
      </div>
    </div>
  </div>
</section>`;

  return layout({
    title: activeCat ? `${activeCat.name} · Shop` : 'Shop',
    description: `Shop ${activeCat ? activeCat.name.toLowerCase() : 'groceries and fresh produce'} at Asaba Classic Supermarket, Kyenjojo.`,
    active: 'shop',
    body,
    path: '/shop',
  });
}

/* ================================================================== */
/* CATEGORIES                                                         */
/* ================================================================== */

export function categories() {
  const cats = activeCategories();
  const body = `
${pageHero({
  title: 'Shop by category',
  subtitle: 'Everything your home needs, organised the way you shop.',
  crumbs: [{ label: 'Categories' }],
})}
<section class="section">
  <div class="container">
    <div class="cat-grid">
      ${cats.map(categoryCard).join('')}
    </div>
  </div>
</section>`;
  return layout({
    title: 'Categories',
    description: 'Browse all product categories at Asaba Classic Supermarket — fruit, vegetables, groceries, dairy, bakery, meat, household and more.',
    active: 'categories',
    body,
    path: '/categories',
  });
}

/* ================================================================== */
/* PRODUCT                                                            */
/* ================================================================== */

export function productPage(slug, user = null) {
  const p = productBySlug(slug);
  if (!p || !p.published) return null;
  const cat = categoryById(p.categoryId);
  const revs = approvedReviews(p.id);
  const summary = reviewSummary(p.id);
  const myReview = user ? db().reviews.find((r) => r.productId === p.id && r.userId === user.id) : null;
  const related = relatedProducts(p, 4);
  const discount = p.oldPrice ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
  const stockLabel = p.stock <= 0 ? 'Out of stock' : p.stock <= 6 ? `Only ${p.stock} left in stock` : 'In stock & ready';
  const stockClass = p.stock <= 0 ? 'out' : p.stock <= 6 ? 'low' : 'in';

  const body = `
<section class="section-tight">
  <div class="container">
    <nav class="breadcrumb" style="color:var(--grey)" aria-label="Breadcrumb">
      <a href="/">Home</a> ${icon('arrowRight', 12)}
      <a href="/shop">Shop</a> ${icon('arrowRight', 12)}
      <a href="/shop?category=${cat ? cat.slug : ''}">${cat ? esc(cat.name) : 'Products'}</a> ${icon('arrowRight', 12)}
      <span style="color:var(--forest)">${esc(p.name)}</span>
    </nav>

    <div class="pdp">
      <div class="pdp-gallery">
        <div class="pdp-main"><img id="pdpMainImg" src="${p.images[0]}" alt="${esc(p.name)}" /></div>
        <div class="pdp-thumbs">
          ${p.images
            .map(
              (img, i) =>
                `<button class="${i === 0 ? 'active' : ''}" data-pdp-thumb="${img}" aria-label="View image ${i + 1}"><img src="${img}" alt="${esc(p.name)} view ${i + 1}" loading="lazy" /></button>`,
            )
            .join('')}
        </div>
      </div>

      <div class="pdp-info">
        <span class="pc-brand">${esc(p.brand)} · ${cat ? esc(cat.name) : ''}</span>
        <h1>${esc(p.name)}</h1>
        <div class="pdp-rating">${
          summary.count
            ? `${stars(summary.rating)} <span>${summary.rating.toFixed(1)} · ${summary.count} customer review${summary.count === 1 ? '' : 's'}</span>`
            : '<span style="color:var(--grey)">No customer reviews yet</span>'
        }</div>
        <div class="pdp-price">
          <span class="now">${money(p.price)}</span>
          ${p.oldPrice ? `<span class="was">${money(p.oldPrice)}</span><span class="chip" style="background:var(--gold-soft);color:#7a5a14">Save ${discount}%</span>` : ''}
        </div>
        <span class="pc-stock ${stockClass}">${icon(stockClass === 'out' ? 'close' : 'check', 13)} ${stockLabel}</span>
        <p class="pdp-desc">${esc(p.description)}</p>

        <div class="pdp-meta">
          <div><span>Availability</span><span>${p.stock > 0 ? `${p.stock} in stock` : 'Out of stock'}</span></div>
          <div><span>Brand</span><span>${esc(p.brand)}</span></div>
          <div><span>Category</span><span>${cat ? esc(cat.name) : '—'}</span></div>
          <div><span>Storage</span><span>${esc(p.specs.Storage)}</span></div>
        </div>

        <div class="pdp-actions">
          <div class="qty" data-qty>
            <button type="button" data-qty-minus aria-label="Decrease quantity">${icon('minus', 16)}</button>
            <input type="text" value="1" inputmode="numeric" aria-label="Quantity" id="pdpQty" />
            <button type="button" data-qty-plus aria-label="Increase quantity">${icon('plus', 16)}</button>
          </div>
          <button class="btn btn-primary js-add" data-id="${p.id}" data-qty-source="pdpQty" ${p.stock <= 0 ? 'disabled' : ''}>
            ${icon('bag', 18)} Add to cart
          </button>
          <button class="btn btn-ghost js-wish" data-id="${p.id}" aria-label="Add to wishlist">${icon('heart', 18)} Wishlist</button>
        </div>

        <div class="pdp-assure">
          <span>${icon('truck', 16)} Delivery in Kyenjojo</span>
          <span>${icon('store', 16)} Free in-store pickup</span>
          <span>${icon('shield', 16)} Secure checkout</span>
        </div>
      </div>
    </div>

    <div class="tabs">
      <div class="tab-nav" role="tablist" aria-label="Product information">
        <button class="tab-btn active" role="tab" id="tab-desc" aria-selected="true" aria-controls="panel-desc" tabindex="0" data-tab="desc">Description</button>
        <button class="tab-btn" role="tab" id="tab-specs" aria-selected="false" aria-controls="panel-specs" tabindex="-1" data-tab="specs">Specifications</button>
        <button class="tab-btn" role="tab" id="tab-reviews" aria-selected="false" aria-controls="panel-reviews" tabindex="-1" data-tab="reviews">Reviews (${revs.length})</button>
      </div>
      <div class="tab-panel active" role="tabpanel" id="panel-desc" aria-labelledby="tab-desc" data-panel="desc">
        <p style="max-width:70ch;color:var(--grey)">${esc(p.description)}</p>
        <p style="max-width:70ch;color:var(--grey)">Every item is checked by our team before it reaches the shelf. If something isn’t right, contact us on ${esc(S().phoneIntl)} and we’ll make it right.</p>
      </div>
      <div class="tab-panel" role="tabpanel" id="panel-specs" aria-labelledby="tab-specs" data-panel="specs" hidden>
        <div class="pdp-meta" style="max-width:520px">
          ${Object.entries(p.specs).map(([k, v]) => `<div><span>${esc(k)}</span><span>${esc(v)}</span></div>`).join('')}
          <div><span>SKU</span><span>${esc(p.sku || p.id.toUpperCase())}</span></div>
        </div>
      </div>
      <div class="tab-panel" role="tabpanel" id="panel-reviews" aria-labelledby="tab-reviews" data-panel="reviews" hidden>
        ${
          revs.length
            ? revs
                .map(
                  (r) =>
                    `<div class="review"><div class="review-head"><strong>${esc(r.name)}</strong>${stars(r.rating)}${
                      r.verified ? '<span class="badge delivered">Verified purchase</span>' : ''
                    }<span style="color:var(--grey);font-size:0.78rem">${new Date(r.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span></div><p>${esc(r.text)}</p></div>`,
                )
                .join('')
            : `<p style="color:var(--grey)">No customer reviews yet. Reviews appear here once a customer has written one and our team has approved it.</p>`
        }
        ${
          user
            ? myReview
              ? `<p class="summary-note" style="margin-top:16px">${
                  myReview.approved ? 'Thank you — your review is published.' : 'Thank you — your review is awaiting approval.'
                }</p>`
              : `<form class="review-form" data-review-form data-product-id="${p.id}" style="margin-top:22px">
                  <h3 style="font-size:1rem;margin-bottom:10px">Write a review</h3>
                  <div class="field"><label for="rev-rating">Your rating</label>
                    <select class="select" id="rev-rating" name="rating" required>
                      <option value="5">5 — Excellent</option><option value="4">4 — Good</option><option value="3">3 — Average</option><option value="2">2 — Poor</option><option value="1">1 — Bad</option>
                    </select>
                  </div>
                  <div class="field"><label for="rev-text">Your experience</label><textarea class="textarea" id="rev-text" name="text" minlength="10" maxlength="800" required></textarea></div>
                  <button class="btn btn-primary" type="submit">Submit review</button>
                  <p class="summary-note">Reviews are checked by our team before they appear. Only customers can review.</p>
                </form>`
            : `<p style="margin-top:16px"><a href="/account" style="color:var(--emerald);font-weight:700">Sign in</a> to write a review of this product.</p>`
        }
      </div>
    </div>
  </div>
</section>

${
  related.length
    ? `<section class="section" style="padding-top:0"><div class="container"><div class="carousel-head"><div class="section-head" style="margin-bottom:0"><span class="eyebrow">You may also like</span><h2 class="section-title">Related products</h2></div><a class="link-arrow" href="/shop?category=${cat ? cat.slug : ''}">More in ${cat ? esc(cat.name) : 'shop'} ${icon('arrowRight', 16)}</a></div><div class="product-grid">${related.map(productCard).join('')}</div></div></section>`
    : ''
}`;

  return layout({
    title: p.name,
    description: `${p.description} Buy ${p.name} online at Asaba Classic Supermarket, Kyenjojo.`,
    active: 'shop',
    body,
    path: `/product/${p.slug}`,
    structuredData: {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: p.name,
      image: p.image,
      description: p.description,
      brand: { '@type': 'Brand', name: p.brand },
      offers: {
        '@type': 'Offer',
        priceCurrency: 'UGX',
        price: p.price,
        availability: p.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      },
      ...(summary.count
        ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: summary.rating, reviewCount: summary.count } }
        : {}),
    },
  });
}

/* ================================================================== */
/* OFFERS                                                             */
/* ================================================================== */

export function offers() {
  const all = publishedProducts();
  const deals = all.filter((p) => p.oldPrice).concat(all.filter((p) => !p.oldPrice && p.featured)).slice(0, 8);
  const codes = db().discounts.filter((d) => d.active);
  const body = `
${pageHero({
  title: 'Offers & promotions',
  subtitle: 'Genuine savings on the products your home needs — prices set by our team.',
  crumbs: [{ label: 'Offers' }],
})}
<section class="section">
  <div class="container">
    ${
      codes.length
        ? `<div class="why-grid" style="margin-bottom:40px">${codes
            .map(
              (d) => `<div class="why-item" style="border-color:rgba(213,173,87,0.5);background:linear-gradient(180deg,#fff,var(--gold-soft))">
                <span class="num">${icon('gift', 16)} PROMO CODE</span>
                <h3 style="font-size:1.4rem;letter-spacing:0.06em">${esc(d.code)}</h3>
                <p>${esc(d.label)}${d.minSpend ? ` · Min. spend ${money(d.minSpend)}` : ''}</p>
              </div>`,
            )
            .join('')}</div>`
        : ''
    }
    <div class="carousel-head">
      <div class="section-head" style="margin-bottom:0">
        <span class="eyebrow">Featured deals</span>
        <h2 class="section-title">This week’s best value</h2>
      </div>
    </div>
    <div class="product-grid">${deals.map(productCard).join('')}</div>
    <div style="margin-top:40px" class="promo-banner">
      <img src="/img/shelves.jpg" alt="Well-stocked supermarket shelves" loading="lazy" />
      <div>
        <span class="promo-tag">Fresh arrivals</span>
        <h2>New stock lands every week.</h2>
        <p>Check back often, or subscribe below to hear about new arrivals and seasonal offers.</p>
        <a class="btn btn-gold" href="/shop">Browse the shop ${icon('arrowRight', 17)}</a>
      </div>
    </div>
  </div>
</section>`;
  return layout({
    title: 'Offers & Promotions',
    description: 'Current offers, promo codes and featured deals at Asaba Classic Supermarket, Kyenjojo.',
    active: 'offers',
    body,
    path: '/offers',
  });
}

/* ================================================================== */
/* ABOUT                                                              */
/* ================================================================== */

export function about() {
  const s = S();
  const body = `
${pageHero({
  title: 'Welcome to Asaba Classic Supermarket.',
  subtitle: 'Your trusted shopping destination in Kyenjojo, bringing everyday essentials and convenient shopping closer to you.',
  crumbs: [{ label: 'About Us' }],
})}

<section class="section">
  <div class="container">
    <div class="split">
      <div class="about-media reveal">
        <div class="main-img"><img src="/img/store-interior.jpg" alt="Stocked bakery and grocery shelves inside Asaba Classic Supermarket" loading="lazy" /></div>
        <div class="float-img"><img src="/img/fruit-bowl.jpg" alt="Fresh fruit display" loading="lazy" /></div>
        ${s.reviewCount > 0 ? `<div class="gold-badge"><strong>${s.rating}/5</strong><span>${s.reviewCount} Google reviews</span></div>` : ''}
      </div>
      <div class="about-copy reveal">
        <span class="eyebrow">Our story</span>
        <h2 class="section-title">A neighbourhood supermarket in the heart of ${esc(s.town)}.</h2>
        <p>${esc(s.aboutStory)}</p>
        <p>We keep things simple: stock the things people actually need, keep the produce fresh, and make shopping convenient — whether you walk in, order for pickup, or ask us to deliver.</p>
        <a class="btn btn-dark" href="/shop">Start Shopping ${icon('arrowRight', 17)}</a>
      </div>
    </div>
  </div>
</section>

<section class="section" style="padding-top:0">
  <div class="container">
    <div class="why-grid">
      <div class="why-item" style="background:var(--forest);color:#fff;border-color:var(--forest)">
        <span class="num" style="color:var(--lime)">OUR MISSION</span>
        <p style="color:rgba(255,255,255,0.85);margin-top:12px">${esc(s.mission)}</p>
      </div>
      <div class="why-item">
        <span class="num">OUR VISION</span>
        <p style="color:var(--grey);margin-top:12px">${esc(s.vision)}</p>
      </div>
      <div class="why-item">
        <span class="num">OUR PROMISE</span>
        <p style="color:var(--grey);margin-top:12px">Friendly service, fair prices and a shop that feels like it belongs to the community.</p>
      </div>
    </div>
  </div>
</section>

<section class="section" style="padding-top:0">
  <div class="container">
    <div class="section-head center">
      <span class="eyebrow">Our values</span>
      <h2 class="section-title">What we stand for</h2>
    </div>
    <div class="benefits">
      ${[
        ['shield', 'Quality', 'We choose products we would put on our own table.'],
        ['heart', 'Customer satisfaction', 'Your shop matters to us, from first click to final delivery.'],
        ['bag', 'Convenience', 'Shop online, collect in store, or arrange delivery.'],
        ['check', 'Trust', 'Clear prices, honest availability and dependable service.'],
        ['truck', 'Reliability', 'Orders packed carefully and handled by a team that cares.'],
        ['gift', 'Value', 'Everyday essentials at prices that make sense for families.'],
      ]
        .map(
          ([ic, t, d]) => `<div class="benefit-card"><div class="benefit-icon">${icon(ic, 24)}</div><h3>${t}</h3><p>${d}</p></div>`,
        )
        .join('')}
    </div>
  </div>
</section>

<section class="section" style="padding-top:0">
  <div class="container">
    <div class="section-head center">
      <span class="eyebrow">What we offer</span>
      <h2 class="section-title">Products &amp; services</h2>
    </div>
    <div class="cat-grid">
      ${[
        ['veg-basket', 'Fresh produce', 'Fruit and vegetables chosen for everyday freshness.'],
        ['shelves', 'Grocery essentials', 'Pantry staples for the whole household.'],
        ['household', 'Household products', 'Practical items that keep a home running.'],
        ['care', 'Personal care', 'Everyday care for you and your family.'],
        ['store-interior', 'In-store shopping', 'Browse the aisles and shop at your own pace.'],
        ['bags', 'In-store pickup', 'Order ahead and collect a packed order.'],
        ['shopping', 'Home delivery', 'Arrange delivery around Kyenjojo.'],
        ['bread', 'Fresh bakery', 'Baked goods for breakfast and beyond.'],
      ]
        .map(
          ([img, t, d]) => `<div class="cat-card" style="cursor:default"><img src="/img/${img}.jpg" alt="${esc(t)}" loading="lazy" /><div class="cat-body"><h3>${esc(t)}</h3><span>${esc(d)}</span></div></div>`,
        )
        .join('')}
    </div>
  </div>
</section>

<section class="section map-section">
  <div class="container">
    <div class="map-split">
      <div>
        <span class="eyebrow on-dark">Visit our supermarket</span>
        <h2 class="section-title">Find us in ${esc(s.town)}</h2>
        <p>${esc(s.landmark)}, ${esc(s.town)}, ${esc(s.country)}. Open 24 hours, subject to confirmation by management.</p>
        <div class="map-detail">${icon('phone', 20)}<span><strong>Call</strong><span>${esc(s.phoneIntl)}</span></span></div>
        <div class="map-detail">${icon('pin', 20)}<span><strong>Directions</strong><span>${esc(s.landmark)}</span></span></div>
        <div class="map-actions">
          <a class="btn btn-gold" href="${directionsUrl(s)}" target="_blank" rel="noopener">${icon('pin', 17)} Get Directions</a>
          <a class="btn btn-light" href="/contact">Contact Us</a>
        </div>
      </div>
      <div class="map-frame"><iframe title="Asaba Classic Supermarket location map" src="${mapEmbed(s)}" loading="lazy"></iframe></div>
    </div>
  </div>
</section>

<section class="section">
  <div class="container">
    <div class="promo-banner">
      <img src="/img/veg-basket.jpg" alt="Fresh vegetables" loading="lazy" />
      <div>
        <span class="promo-tag">Come and see us</span>
        <h2>Your Next Shopping Experience Starts Here.</h2>
        <p>Browse the shop online, or visit us in store — we would love to welcome you.</p>
        <div style="display:flex;gap:12px;flex-wrap:wrap">
          <a class="btn btn-gold" href="/shop">Start Shopping ${icon('arrowRight', 17)}</a>
          <a class="btn btn-light" href="/contact">Contact Us</a>
        </div>
      </div>
    </div>
  </div>
</section>`;
  return layout({
    title: 'About Us',
    description: 'Learn about Asaba Classic Supermarket in Kyenjojo, Uganda — our story, mission, values and services.',
    active: 'about',
    body,
    path: '/about',
  });
}

/* ================================================================== */
/* CONTACT                                                            */
/* ================================================================== */

export function contact(query) {
  const s = S();
  const sent = query.get('sent') === '1';
  const failed = query.get('error') === '1';
  const body = `
${pageHero({
  title: 'We’d love to hear from you.',
  subtitle: 'Questions about a product, an order or delivery? Our team is here to help.',
  crumbs: [{ label: 'Contact Us' }],
})}
<section class="section">
  <div class="container">
    <div class="split" style="align-items:start">
      <div>
        <span class="eyebrow">Get in touch</span>
        <h2 class="section-title">Talk to Asaba Classic</h2>
        <p class="section-sub">Call us, send a message, or visit us in store. For order updates, please have your order number ready.</p>
        <div style="display:grid;gap:14px;margin-top:26px">
          <a class="why-item" href="tel:${esc(s.phoneIntl.replace(/\s/g, ''))}" style="display:flex;gap:14px;align-items:center">
            <div class="benefit-icon" style="margin:0;width:46px;height:46px">${icon('phone', 20)}</div>
            <div><span class="num">CALL US</span><h3 style="margin:4px 0 0;font-size:1rem">${esc(s.phoneIntl)}</h3></div>
          </a>
          <a class="why-item" href="https://wa.me/${esc(s.whatsapp)}" target="_blank" rel="noopener" style="display:flex;gap:14px;align-items:center">
            <div class="benefit-icon" style="margin:0;width:46px;height:46px">${icon('whatsapp', 20)}</div>
            <div><span class="num">WHATSAPP</span><h3 style="margin:4px 0 0;font-size:1rem">Chat with our team</h3></div>
          </a>
          <div class="why-item" style="display:flex;gap:14px;align-items:center">
            <div class="benefit-icon" style="margin:0;width:46px;height:46px">${icon('pin', 20)}</div>
            <div><span class="num">VISIT US</span><h3 style="margin:4px 0 0;font-size:1rem">${esc(s.landmark)}, ${esc(s.town)}</h3></div>
          </div>
          <div class="why-item" style="display:flex;gap:14px;align-items:center">
            <div class="benefit-icon" style="margin:0;width:46px;height:46px">${icon('clock', 20)}</div>
            <div><span class="num">OPENING HOURS</span><h3 style="margin:4px 0 0;font-size:1rem">${esc(s.hours)}</h3></div>
          </div>
        </div>
        <div class="map-frame" style="margin-top:22px;min-height:260px"><iframe title="Map of Asaba Classic Supermarket" src="${mapEmbed(s)}" loading="lazy"></iframe></div>
      </div>

      <div class="checkout-card">
        <h2 style="font-size:1.5rem;margin-bottom:6px">Send us a message</h2>
        <p style="color:var(--grey);font-size:0.92rem;margin-bottom:22px">We usually respond during store hours. Required fields are marked *.</p>
        ${sent ? `<div class="chip" style="background:var(--lime-soft);margin-bottom:18px;padding:10px 14px">${icon('check', 14)} Thank you — your message has been received.</div>` : ''}
        ${failed ? `<div class="notice" role="alert" style="margin-bottom:18px">${icon('info', 16)}<span>Please add your name, phone number and a message so we can reply.</span></div>` : ''}
        <form method="post" action="/contact" class="form-grid">
          <div class="field"><label for="c-name">Full name <span class="req">*</span></label><input class="input" id="c-name" name="name" required maxlength="120" /></div>
          <div class="field"><label for="c-phone">Phone <span class="req">*</span></label><input class="input" id="c-phone" name="phone" required maxlength="40" /></div>
          <div class="field full"><label for="c-email">Email</label><input class="input" id="c-email" type="email" name="email" maxlength="160" /></div>
          <div class="field full"><label for="c-subject">Subject</label>
            <select class="select" id="c-subject" name="subject">
              <option>Product enquiry</option><option>Delivery enquiry</option><option>Order support</option><option>Feedback</option><option>Other</option>
            </select>
          </div>
          <div class="field full"><label for="c-message">Message <span class="req">*</span></label><textarea class="textarea" id="c-message" name="message" required maxlength="2000"></textarea></div>
          <div class="field full"><button class="btn btn-primary btn-block" type="submit">Send message ${icon('arrowRight', 16)}</button></div>
        </form>
      </div>
    </div>
  </div>
</section>`;
  return layout({
    title: 'Contact Us',
    description: 'Contact Asaba Classic Supermarket in Kyenjojo, Uganda. Call +256 772 998386 or send us a message.',
    active: 'contact',
    body,
    path: '/contact',
  });
}

/* ================================================================== */
/* FIND US                                                            */
/* ================================================================== */

export function findUs() {
  const s = S();
  const body = `
${pageHero({
  title: 'Find Asaba Classic Supermarket.',
  subtitle: 'Visit us in Kyenjojo, near Kampala Highway Roundabout.',
  crumbs: [{ label: 'Find Our Store' }],
})}
<section class="section">
  <div class="container">
    <div class="map-split" style="color:var(--charcoal)">
      <div>
        <span class="eyebrow">Our location</span>
        <h2 class="section-title" style="color:var(--forest)">Easy to find, easy to shop.</h2>
        <p style="color:var(--grey)">We are located ${esc(s.landmark.toLowerCase())} in ${esc(s.town)}, ${esc(s.country)}.</p>
        <div class="map-detail" style="border-color:var(--line)">${icon('pin', 20)}<span><strong style="color:var(--emerald)">Address</strong><span>${esc(s.address)}</span></span></div>
        <div class="map-detail" style="border-color:var(--line)">${icon('phone', 20)}<span><strong style="color:var(--emerald)">Telephone</strong><span>${esc(s.phoneIntl)}</span></span></div>
        <div class="map-detail" style="border-color:var(--line)">${icon('clock', 20)}<span><strong style="color:var(--emerald)">Opening hours</strong><span>${esc(s.hours)}</span></span></div>
        <div class="map-actions">
          <a class="btn btn-primary" href="${directionsUrl(s)}" target="_blank" rel="noopener">${icon('pin', 17)} Get Directions</a>
          <a class="btn btn-ghost" href="tel:${esc(s.phoneIntl.replace(/\s/g, ''))}">${icon('phone', 17)} Call Now</a>
        </div>
        <p class="summary-note" style="margin-top:16px">Map shows the ${esc(s.town)} area around ${esc(s.landmark)}. Exact pin to be confirmed by management.</p>
      </div>
      <div class="map-frame" style="min-height:460px"><iframe title="Map to Asaba Classic Supermarket" src="${mapEmbed(s)}" loading="lazy" allowfullscreen></iframe></div>
    </div>
  </div>
</section>
<section class="section" style="padding-top:0">
  <div class="container">
    <div class="section-head"><span class="eyebrow">Around the store</span><h2 class="section-title">A look inside</h2></div>
    <div class="cat-grid">
      ${[
        ['store-interior', 'Bakery department'],
        ['shelves', 'Well-stocked shelves'],
        ['bread', 'Fresh bread from our bakery'],
        ['veg-basket', 'Fresh produce'],
      ]
        .map(([img, t]) => `<div class="cat-card" style="cursor:default"><img src="/img/${img}.jpg" alt="${esc(t)}" loading="lazy" /><div class="cat-body"><h3>${esc(t)}</h3></div></div>`)
        .join('')}
    </div>
  </div>
</section>`;
  return layout({
    title: 'Find Our Store',
    description: 'Find Asaba Classic Supermarket in Kyenjojo, near Kampala Highway Roundabout. Get directions and opening hours.',
    body,
    path: '/find-us',
  });
}

/* ================================================================== */
/* CART                                                               */
/* ================================================================== */

export function cart(query = new URLSearchParams()) {
  const adjusted = query.get('adjusted') === '1';
  const body = `
${pageHero({ title: 'Your shopping cart', subtitle: 'Review your items, apply a promo code and head to checkout.', crumbs: [{ label: 'Cart' }] })}
<section class="section">
  <div class="container">
    ${
      adjusted
        ? `<div class="notice" role="alert">${icon('info', 16)}<span>Some items in your cart are no longer available in the quantity you chose, so the cart has been updated. Please check the quantities below and place your order again.</span></div>`
        : ''
    }
    <div class="cart-layout">
      <div>
        <div class="cart-list" id="cartPageList"></div>
        <a href="/shop" class="link-arrow" style="margin-top:20px;display:inline-flex">${icon('arrowLeft', 16)} Continue shopping</a>
      </div>
      <aside class="cart-summary" id="cartSummary"></aside>
    </div>
  </div>
</section>`;
  return layout({
    title: 'Shopping Cart',
    description: 'Review your Asaba Classic Supermarket shopping cart.',
    body,
    path: '/cart',
    noindex: true,
  });
}

/* ================================================================== */
/* CHECKOUT                                                           */
/* ================================================================== */

export function checkout(query = new URLSearchParams()) {
  const s = S();
  const error = query.get('error');
  const errorText =
    error === 'details'
      ? 'Please enter your name and a valid phone number.'
      : error === 'address'
        ? 'Please enter a delivery address, or choose in-store pickup.'
        : '';
  const body = `
${pageHero({ title: 'Checkout', subtitle: 'A few details and we’ll get your order ready.', crumbs: [{ label: 'Cart', href: '/cart' }, { label: 'Checkout' }] })}
<section class="section">
  <div class="container">
    ${errorText ? `<div class="notice" role="alert">${icon('info', 16)}<span>${esc(errorText)}</span></div>` : ''}
    <div class="checkout-layout">
      <form class="checkout-card" method="post" action="/checkout" id="checkoutForm" novalidate>
        <div class="checkout-steps">
          <div class="step-pill active" data-step-pill="1"><span class="n">1</span><span>Your details</span></div>
          <div class="step-sep"></div>
          <div class="step-pill" data-step-pill="2"><span class="n">2</span><span>Delivery</span></div>
          <div class="step-sep"></div>
          <div class="step-pill" data-step-pill="3"><span class="n">3</span><span>Payment</span></div>
        </div>

        <div class="checkout-step active" data-step="1">
          <h2 style="font-size:1.35rem;margin-bottom:18px">Your details</h2>
          <div class="form-grid">
            <div class="field full"><label for="co-name">Full name <span class="req">*</span></label><input class="input" id="co-name" name="name" required maxlength="120" autocomplete="name" /></div>
            <div class="field"><label for="co-phone">Phone <span class="req">*</span></label><input class="input" id="co-phone" name="phone" required maxlength="40" autocomplete="tel" placeholder="07xx xxx xxx" /></div>
            <div class="field"><label for="co-email">Email</label><input class="input" id="co-email" type="email" name="email" maxlength="160" autocomplete="email" /></div>
          </div>
          <div class="checkout-actions"><span></span><button class="btn btn-primary" type="button" data-next-step="2">Continue ${icon('arrowRight', 16)}</button></div>
        </div>

        <div class="checkout-step" data-step="2">
          <h2 style="font-size:1.35rem;margin-bottom:18px">How would you like to receive your order?</h2>
          <div class="choice-row">
            <label class="choice"><input type="radio" name="fulfilment" value="delivery" checked /><span><strong>Home delivery</strong><span>Delivered around ${esc(s.town)}. Fee confirmed at checkout.</span></span></label>
            <label class="choice"><input type="radio" name="fulfilment" value="pickup" /><span><strong>In-store pickup</strong><span>Collect free from our store.</span></span></label>
          </div>
          <div id="deliveryFields" style="margin-top:18px">
            <div class="form-grid">
              <div class="field full"><label for="co-address">Delivery address <span class="req">*</span></label><input class="input" id="co-address" name="address" maxlength="200" autocomplete="street-address" placeholder="Street, area or landmark" /></div>
              <div class="field"><label for="co-area">Area / village</label><input class="input" id="co-area" name="area" maxlength="120" placeholder="e.g. Kyenjojo town" /></div>
              <div class="field"><label for="co-notes">Delivery notes</label><input class="input" id="co-notes" name="notes" maxlength="300" placeholder="Optional" /></div>
            </div>
          </div>
          <div class="checkout-actions"><button class="btn btn-ghost" type="button" data-prev-step="1">${icon('arrowLeft', 16)} Back</button><button class="btn btn-primary" type="button" data-next-step="3">Continue ${icon('arrowRight', 16)}</button></div>
        </div>

        <div class="checkout-step" data-step="3">
          <h2 style="font-size:1.35rem;margin-bottom:6px">Payment</h2>
          <p style="color:var(--grey);font-size:0.9rem;margin-bottom:18px">Payment is arranged manually with our team. This checkout does not collect money or process online payments.</p>
          <div style="display:grid;gap:12px">
            <label class="choice"><input type="radio" name="paymentMethod" value="mobile_money" /><span><strong>Mobile Money (manual)</strong><span>Our team will contact you with MTN or Airtel payment instructions. Your order remains unpaid until staff verify payment.</span></span></label>
            <label class="choice"><input type="radio" name="paymentMethod" value="card" /><span><strong>Card (arranged manually)</strong><span>Contact from our team is required to arrange payment. Card details are never collected on this website.</span></span></label>
            <label class="choice"><input type="radio" name="paymentMethod" value="cash_on_delivery" checked /><span><strong>Cash on delivery</strong><span>Pay in cash when your order is delivered, where delivery is available.</span></span></label>
          </div>
          <div class="field full" style="margin-top:18px"><label for="co-discount">Promo code</label><input class="input" id="co-discount" name="discount" maxlength="30" placeholder="e.g. WELCOME10" /></div>
          <input type="hidden" name="items" id="checkoutItems" />
          <p class="summary-note">${esc(s.paymentNote)}</p>
          <div class="checkout-actions"><button class="btn btn-ghost" type="button" data-prev-step="2">${icon('arrowLeft', 16)} Back</button><button class="btn btn-primary" type="submit">Place order ${icon('check', 17)}</button></div>
        </div>
      </form>

      <aside class="cart-summary">
        <h3>Order summary</h3>
        <div id="checkoutSummary"></div>
        <p class="summary-note">Prices in Uganda Shillings. Delivery charge is added for delivery orders and confirmed by our team.</p>
      </aside>
    </div>
  </div>
</section>`;
  return layout({
    title: 'Checkout',
    description: 'Complete your order at Asaba Classic Supermarket.',
    body,
    path: '/checkout',
    noindex: true,
  });
}

/* ================================================================== */
/* ACCOUNT                                                            */
/* ================================================================== */

export function account(user) {
  const s = S();
  const orders = user ? db().orders.filter((o) => o.customer.email && o.customer.email.toLowerCase() === user.email.toLowerCase()) : [];
  const body = `
${pageHero({ title: user ? `Hello, ${user.name.split(' ')[0]}.` : 'Your account', subtitle: user ? 'Manage your details and review your orders.' : 'Sign in to track orders, save your details and shop faster.', crumbs: [{ label: 'Account' }] })}
<section class="section">
  <div class="container">
    ${
      user
        ? `<div class="account-grid">
            <aside class="account-side">
              <div class="account-avatar">${esc(user.name.charAt(0).toUpperCase())}</div>
              <strong style="display:block">${esc(user.name)}</strong>
              <span style="color:var(--grey);font-size:0.85rem">${esc(user.email)}</span>
              <nav style="margin-top:18px">
                <a href="/track">Track an order</a>
                <a href="/wishlist">Wishlist page</a>
                <a href="/cart">Cart</a>
                <a href="#" id="logoutLink">Sign out</a>
              </nav>
            </aside>
            <div>
              <div class="tabbar account-tabs" role="tablist" aria-label="Account sections">
                <button class="active" role="tab" aria-selected="true" data-account-tab="profile">Profile</button>
                <button role="tab" aria-selected="false" data-account-tab="orders">Orders</button>
                <button role="tab" aria-selected="false" data-account-tab="addresses">Addresses</button>
                <button role="tab" aria-selected="false" data-account-tab="wishlist">Wishlist</button>
                <button role="tab" aria-selected="false" data-account-tab="settings">Settings</button>
              </div>

              <div class="account-panel" data-account-panel="profile">
                <h2 style="font-size:1.3rem;margin-bottom:6px">Your details</h2>
                <p style="color:var(--grey);font-size:0.9rem">Keep your contact details up to date so we can reach you about orders.</p>
                <form class="form-grid" data-profile-form style="margin-top:16px">
                  <div class="field"><label for="ac-name">Full name</label><input class="input" id="ac-name" name="name" value="${esc(user.name)}" required maxlength="120" /></div>
                  <div class="field"><label for="ac-phone">Phone</label><input class="input" id="ac-phone" name="phone" value="${esc(user.phone || '')}" maxlength="40" /></div>
                  <div class="field full"><label>Email</label><input class="input" value="${esc(user.email)}" disabled /><span class="summary-note">Contact us if you need to change your email address.</span></div>
                  <div class="field full"><button class="btn btn-primary" type="submit">Save details</button></div>
                </form>
              </div>

              <div class="account-panel" data-account-panel="orders" hidden>
                <h2 style="font-size:1.3rem;margin-bottom:14px">Order history</h2>
                ${
                  orders.length
                    ? orders
                        .map(
                          (o) => `<a class="order-history-item" href="/order/${o.number}">
                            <div><strong>${esc(o.number)}</strong><div style="color:var(--grey);font-size:0.82rem">${new Date(o.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} · ${o.items.length} item${o.items.length === 1 ? '' : 's'}</div></div>
                            <div style="text-align:right"><strong>${money(o.total)}</strong><div><span class="badge ${o.status}">${statusLabel(o.status)}</span></div></div>
                          </a>`,
                        )
                        .join('')
                    : `<p style="color:var(--grey)">No orders yet. <a href="/shop" style="color:var(--emerald);font-weight:700">Start shopping</a>.</p>`
                }
              </div>

              <div class="account-panel" data-account-panel="addresses" hidden>
                <h2 style="font-size:1.3rem;margin-bottom:6px">Saved addresses</h2>
                <p style="color:var(--grey);font-size:0.9rem">Save the places you order to most often — you can use them at checkout.</p>
                <div id="addressList" style="margin-top:14px">
                  ${
                    (user.addresses || []).length
                      ? (user.addresses || [])
                          .map(
                            (a) =>
                              `<div class="pdp-meta" style="margin-bottom:10px"><div><span>${esc(a.label)}</span><span>${esc(a.line)}${a.area ? ', ' + esc(a.area) : ''}<br /><span style="color:var(--grey);font-size:0.82rem">${esc(a.phone || '')}</span></span></div></div>`,
                          )
                          .join('')
                      : `<p style="color:var(--grey)">No saved addresses yet.</p>`
                  }
                </div>
                <form class="form-grid" data-address-form style="margin-top:16px">
                  <div class="field"><label for="ad-label">Label</label><input class="input" id="ad-label" name="label" placeholder="Home, Shop, Office…" maxlength="40" /></div>
                  <div class="field"><label for="ad-phone">Phone for this address</label><input class="input" id="ad-phone" name="phone" value="${esc(user.phone || '')}" maxlength="40" /></div>
                  <div class="field full"><label for="ad-line">Address</label><input class="input" id="ad-line" name="line" required maxlength="200" placeholder="Street, plot or landmark" /></div>
                  <div class="field full"><label for="ad-area">Area / village</label><input class="input" id="ad-area" name="area" maxlength="120" /></div>
                  <div class="field full"><button class="btn btn-primary" type="submit">Save address</button></div>
                </form>
              </div>

              <div class="account-panel" data-account-panel="wishlist" hidden>
                <h2 style="font-size:1.3rem;margin-bottom:14px">Your wishlist</h2>
                <div id="wishlistGrid"></div>
              </div>

              <div class="account-panel" data-account-panel="settings" hidden>
                <h2 style="font-size:1.3rem;margin-bottom:6px">Password &amp; security</h2>
                <form class="form-grid" data-password-form style="margin-top:16px">
                  <div class="field full"><label for="pw-current">Current password</label><input class="input" id="pw-current" name="current" type="password" required autocomplete="current-password" /></div>
                  <div class="field full"><label for="pw-next">New password</label><input class="input" id="pw-next" name="next" type="password" minlength="8" required autocomplete="new-password" /><span class="summary-note">At least 8 characters.</span></div>
                  <div class="field full"><button class="btn btn-primary" type="submit">Update password</button></div>
                </form>
                <div style="margin-top:22px;padding-top:18px;border-top:1px solid var(--line)">
                  <p style="color:var(--grey);font-size:0.9rem">Forgot your password? Sign out and use “Forgot password” on the sign-in screen — our team can send you a secure reset link.</p>
                  <a class="btn btn-ghost" href="#" id="logoutLink2">Sign out</a>
                </div>
              </div>
            </div>
          </div>`
        : `<div class="auth-wrap">
            <div class="auth-card">
              <div class="tabbar" style="justify-content:center">
                <button class="active" data-auth-tab="login">Sign in</button>
                <button data-auth-tab="register">Create account</button>
              </div>
              <div id="authAlert"></div>
              <form id="loginForm">
                <h2 style="font-size:1.4rem">Welcome back</h2>
                <p class="muted">Sign in to see your orders and saved details.</p>
                <div class="field"><label for="login-email">Email</label><input class="input" id="login-email" name="email" type="email" required autocomplete="email" /></div>
                <div class="field"><label for="login-password">Password</label><input class="input" id="login-password" name="password" type="password" required autocomplete="current-password" /></div>
                <button class="btn btn-primary btn-block" type="submit" style="margin-top:8px">Sign in</button>
              </form>
              <form id="registerForm" style="display:none">
                <h2 style="font-size:1.4rem">Create your account</h2>
                <p class="muted">Save your details for faster checkout and order tracking.</p>
                <div class="field"><label for="reg-name">Full name</label><input class="input" id="reg-name" name="name" required autocomplete="name" /></div>
                <div class="field"><label for="reg-email">Email</label><input class="input" id="reg-email" name="email" type="email" required autocomplete="email" /></div>
                <div class="field"><label for="reg-phone">Phone</label><input class="input" id="reg-phone" name="phone" autocomplete="tel" /></div>
                <div class="field"><label for="reg-password">Password</label><input class="input" id="reg-password" name="password" type="password" required minlength="8" autocomplete="new-password" /></div>
                <button class="btn btn-primary btn-block" type="submit" style="margin-top:8px">Create account</button>
              </form>
              <details class="reset-box">
                <summary>Forgot your password?</summary>
                <form data-reset-request class="form-grid" style="margin-top:12px">
                  <div class="field full"><label for="reset-email">Your email address</label><input class="input" id="reset-email" name="email" type="email" required autocomplete="email" /></div>
                  <div class="field full"><button class="btn btn-ghost btn-block" type="submit">Request a reset link</button></div>
                </form>
                <p class="summary-note">Our team will send you a secure reset link by phone or WhatsApp.</p>
              </details>
              <div class="auth-switch">You can also <a href="/track" style="color:var(--emerald);font-weight:700">track an order</a> without signing in.</div>
            </div>
          </div>`
    }
  </div>
</section>`;
  return layout({
    title: 'Your Account',
    description: 'Sign in to your Asaba Classic Supermarket account.',
    body,
    path: '/account',
    noindex: true,
  });
}

/* ================================================================== */
/* WISHLIST                                                           */
/* ================================================================== */

export function wishlist() {
  const body = `
${pageHero({ title: 'Your wishlist', subtitle: 'Keep the products you love close at hand.', crumbs: [{ label: 'Wishlist' }] })}
<section class="section">
  <div class="container">
    <div id="wishlistGrid"></div>
  </div>
</section>`;
  return layout({
    title: 'Wishlist',
    description: 'Your saved products at Asaba Classic Supermarket.',
    body,
    path: '/wishlist',
    noindex: true,
  });
}

/* ================================================================== */
/* ORDER TRACKING                                                     */
/* ================================================================== */

export function timeline(order) {
  const idx = STATUS_FLOW.findIndex(([k]) => k === order.status);
  const cancelled = order.status === 'cancelled';
  return `<div class="timeline">
    ${
      cancelled
        ? `<div class="tl-step done"><div class="tl-dot">${icon('close', 18)}</div><div><h4>Order cancelled</h4><p>This order has been cancelled. Please contact us if you need help.</p></div></div>`
        : STATUS_FLOW.map(([k, label, desc], i) => {
            const done = i < idx;
            const current = i === idx;
            return `<div class="tl-step ${done ? 'done' : ''} ${current ? 'current' : ''}">
              <div class="tl-dot">${done ? icon('check', 18) : current ? icon('clock', 18) : `<span style="font-size:0.8rem">${i + 1}</span>`}</div>
              <div><h4>${label}</h4><p>${desc}</p></div>
            </div>`;
          }).join('')
    }
  </div>`;
}

export function track(query) {
  const num = (query.get('order') || '').trim();
  const phoneSuffix = (query.get('phone') || '').replace(/\\D/g, '').slice(-4);
  const candidate = num ? orderByNumber(num) : null;
  const order = candidate && phoneSuffix && candidate.customer.phone.replace(/\\D/g, '').endsWith(phoneSuffix) ? candidate : null;
  const body = `
${pageHero({ title: 'Track your order', subtitle: 'Enter your order number to see the latest status.', crumbs: [{ label: 'Track Order' }] })}
<section class="section">
  <div class="container">
    <div style="max-width:720px;margin-inline:auto">
      <div class="checkout-card">
        <form method="get" action="/track" class="form-inline">
          <div class="field" style="flex:1"><label for="track-num">Order number</label><input class="input" id="track-num" name="order" placeholder="e.g. ASB-12345678" value="${esc(num)}" required /></div><div class="field" style="flex:1"><label for="track-phone">Last 4 digits of checkout phone</label><input class="input" id="track-phone" name="phone" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" placeholder="e.g. 1234" value="${esc(phoneSuffix)}" required /></div>
          <button class="btn btn-primary" type="submit">${icon('search', 16)} Track</button>
        </form>
        ${num && !order ? `<div class="chip" style="background:var(--danger-soft);color:var(--danger);margin-top:18px;padding:10px 14px">${icon('info', 14)} We couldn’t find an order with that number. Please check and try again.</div>` : ''}
      </div>

      ${
        order
          ? `<div class="checkout-card" style="margin-top:22px">
              <div style="display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;align-items:center">
                <div><span class="pc-brand">Order</span><h2 style="font-size:1.5rem">${esc(order.number)}</h2><p style="color:var(--grey);font-size:0.85rem;margin:0">Placed ${new Date(order.createdAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</p></div>
                <div style="text-align:right"><span class="badge ${order.status}">${statusLabel(order.status)}</span><div style="margin-top:8px;font-weight:800;color:var(--forest)">${money(order.total)}</div></div>
              </div>
              ${timeline(order)}
              <h3 style="font-size:1rem;margin-bottom:10px">Items</h3>
              ${order.items.map((it) => `<div class="summary-line"><span>${esc(it.name)} × ${it.qty}</span><strong>${money(it.price * it.qty)}</strong></div>`).join('')}
              <div class="summary-total"><span>Total</span><span>${money(order.total)}</span></div>
              <div style="margin-top:18px;display:flex;gap:10px;flex-wrap:wrap">
                <a class="btn btn-primary btn-sm" href="tel:${esc(S().phoneIntl.replace(/\s/g, ''))}">${icon('phone', 15)} Contact support</a>
                <a class="btn btn-ghost btn-sm" href="/shop">Continue shopping</a>
              </div>
            </div>`
          : ''
      }
    </div>
  </div>
</section>`;
  return layout({
    title: 'Track Order',
    description: 'Track the status of your Asaba Classic Supermarket order.',
    body,
    path: '/track',
    noindex: true,
  });
}

export function orderPage(order) {
  const body = `
<section class="section">
  <div class="container">
    <div class="order-success">
      <div class="success-icon">${icon('check', 36)}</div>
      <span class="eyebrow" style="justify-content:center">Order received</span>
      <h1 style="font-size:clamp(1.9rem,4vw,2.7rem)">Thank you, ${esc(order.customer.name.split(' ')[0])}.</h1>
      <p style="color:var(--grey);max-width:52ch;margin:14px auto 0">Your order <strong>${esc(order.number)}</strong> has been received. Our team will confirm it and contact you on ${esc(order.customer.phone)} about payment and ${order.fulfilment === 'pickup' ? 'collection' : 'delivery'}.</p>
    </div>

    <div style="display:grid;grid-template-columns:1.4fr 1fr;gap:26px;margin-top:40px" class="order-grid">
      <div class="checkout-card">
        <h2 style="font-size:1.2rem;margin-bottom:6px">Order progress</h2>
        ${timeline(order)}
        <h3 style="font-size:1rem;margin-bottom:10px">Items</h3>
        ${order.items
          .map(
            (it) => `<div class="order-mini"><img src="${it.image}" alt="${esc(it.name)}" /><div><div class="om-name">${esc(it.name)}</div><div class="om-qty">Qty ${it.qty} · ${money(it.price)}</div></div><div class="om-price">${money(it.price * it.qty)}</div></div>`,
          )
          .join('')}
        <div class="summary-line" style="margin-top:14px"><span>Subtotal</span><strong>${money(order.subtotal)}</strong></div>
        ${order.deliveryFee ? `<div class="summary-line"><span>Delivery</span><strong>${money(order.deliveryFee)}</strong></div>` : ''}
        ${order.discount ? `<div class="summary-line"><span>Discount</span><strong>−${money(order.discount)}</strong></div>` : ''}
        <div class="summary-total"><span>Total</span><span>${money(order.total)}</span></div>
      </div>
      <div class="checkout-card">
        <h2 style="font-size:1.2rem;margin-bottom:14px">Details</h2>
        <div class="pdp-meta" style="margin:0">
          <div><span>Order number</span><span>${esc(order.number)}</span></div>
          <div><span>Status</span><span><span class="badge ${order.status}">${statusLabel(order.status)}</span></span></div>
          <div><span>Payment</span><span>${esc(order.paymentLabel)}</span></div>
          <div><span>Payment status</span><span><span class="badge ${order.paymentStatus}">${esc(order.paymentStatus)}</span></span></div>
          <div><span>Fulfilment</span><span>${order.fulfilment === 'pickup' ? 'In-store pickup' : 'Home delivery'}</span></div>
          ${order.fulfilment === 'delivery' ? `<div><span>Address</span><span>${esc(order.address)}</span></div>` : ''}
          <div><span>Phone</span><span>${esc(order.customer.phone)}</span></div>
        </div>
        <a class="btn btn-primary btn-block" href="/track" style="margin-top:18px">${icon('refresh', 16)} Track this order</a>
        <a class="btn btn-ghost btn-block" href="/shop" style="margin-top:8px">Continue shopping</a>
        <p class="summary-note">Need help? Call ${esc(S().phoneIntl)} and quote your order number.</p>
      </div>
    </div>
  </div>
</section>
<style>@media(max-width:860px){.order-grid{grid-template-columns:1fr !important}}</style>`;
  return layout({
    title: `Order ${order.number}`,
    description: 'Your Asaba Classic Supermarket order confirmation.',
    body,
    path: `/order/${order.number}`,
    noindex: true,
  });
}

/* ================================================================== */
/* CONTENT PAGES                                                      */
/* ================================================================== */

export function faq() {
  const items = [
    ['Do you deliver?', 'Yes — home delivery can be arranged around Kyenjojo town and nearby areas. Add items to your cart and choose “Home delivery” at checkout. Our team confirms the delivery charge and timing with you before dispatch.'],
    ['Can I collect my order in store?', 'Yes. Choose “In-store pickup” at checkout and we will pack your order for collection at our store in Kyenjojo, near Kampala Highway Roundabout.'],
    ['How do I pay?', 'We support Mobile Money, card payments arranged through our team, and cash on delivery where approved. Card details are never collected on this website — payment is confirmed securely by our team.'],
    ['What are your opening hours?', `${S().hours}. Please call ${S().phoneIntl} to confirm before making a special trip.`],
    ['Can I change or cancel an order?', 'Contact us as soon as possible on ' + S().phoneIntl + ' with your order number. We can usually adjust an order before it is packed or dispatched.'],
    ['Where are you located?', `We are in ${S().town}, ${S().landmark.toLowerCase()}. Use the “Get Directions” button on our Find Our Store page.`],
    ['Do you have a minimum order?', 'There is no minimum order for pickup. Delivery availability and charges are confirmed by our team.'],
    ['Are product prices final?', 'Prices are shown in Uganda Shillings and are managed by our team. If a price or availability changes before your order is confirmed, we will contact you.'],
  ];
  const body = `
${pageHero({ title: 'Frequently asked questions', subtitle: 'Answers to the things customers ask us most.', crumbs: [{ label: 'FAQs' }] })}
<section class="section"><div class="container"><div class="faq">
  ${items.map(([q, a]) => `<details class="faq-item"><summary>${esc(q)}</summary><div class="faq-body">${esc(a)}</div></details>`).join('')}
  <div class="checkout-card" style="margin-top:26px;text-align:center">
    <h3 style="margin-bottom:6px">Still have a question?</h3>
    <p style="color:var(--grey)">Our team is happy to help.</p>
    <a class="btn btn-primary" href="/contact">Contact us ${icon('arrowRight', 16)}</a>
  </div>
</div></div></section>`;
  return layout({ title: 'FAQs', description: 'Frequently asked questions about shopping, delivery and payment at Asaba Classic Supermarket.', body, path: '/faq' });
}

export function privacy() {
  const s = S();
  const body = `
${pageHero({ title: 'Privacy Policy', subtitle: 'How we collect, use and protect your information.', crumbs: [{ label: 'Privacy Policy' }] })}
<section class="section"><div class="container"><div class="legal">
  <p class="updated">Last updated: ${new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</p>
  <p>Asaba Classic Supermarket respects your privacy. This policy explains what information we collect when you use this website and how we use it.</p>
  <h2>Information we collect</h2>
  <ul><li>Contact details you provide when placing an order or sending a message (name, phone, email, delivery address).</li><li>Order details, including the items you buy and your chosen fulfilment and payment method.</li><li>Basic technical information needed to operate and secure the website.</li></ul>
  <h2>How we use your information</h2>
  <ul><li>To process, pack and deliver your orders.</li><li>To contact you about your order, payment or delivery.</li><li>To respond to enquiries and improve our service.</li><li>To send newsletters and offers, only if you subscribe (you can unsubscribe at any time).</li></ul>
  <h2>Payments</h2>
  <p>${esc(s.paymentNote)} We do not store raw card details on this website.</p>
  <h2>Sharing</h2>
  <p>We do not sell your personal information. We share it only with team members and service providers who need it to fulfil your order, or where required by law.</p>
  <h2>Your choices</h2>
  <p>You can ask us to update or delete your information by contacting ${esc(s.phoneIntl)} or ${esc(s.email)}.</p>
  <h2>Contact</h2>
  <p>Asaba Classic Supermarket, ${esc(s.address)}. Telephone: ${esc(s.phoneIntl)}.</p>
</div></div></section>`;
  return layout({ title: 'Privacy Policy', description: 'Privacy policy for Asaba Classic Supermarket.', body, path: '/privacy' });
}

export function terms() {
  const s = S();
  const body = `
${pageHero({ title: 'Terms & Conditions', subtitle: 'The terms that apply when you shop with us.', crumbs: [{ label: 'Terms' }] })}
<section class="section"><div class="container"><div class="legal">
  <p class="updated">Last updated: ${new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</p>
  <p>By using this website and placing an order, you agree to these terms.</p>
  <h2>Orders</h2>
  <p>All orders are subject to confirmation and product availability. We will contact you if an item is unavailable or if details need to be clarified.</p>
  <h2>Prices and payment</h2>
  <p>Prices are shown in Uganda Shillings (UGX) and may change. Payment methods are confirmed by our team. Card details are never collected on this website.</p>
  <h2>Delivery and pickup</h2>
  <p>Delivery availability, timing and charges are confirmed by our team before dispatch. Pickup orders are held at our store in ${esc(s.town)}.</p>
  <h2>Cancellations and returns</h2>
  <p>Please contact us promptly if you need to change or cancel an order. For issues with a delivered item, contact us on ${esc(s.phoneIntl)} and we will work with you to resolve it.</p>
  <h2>Liability</h2>
  <p>We aim to keep product information accurate, but images are illustrative and packaging may vary. Nothing in these terms limits your statutory rights.</p>
  <h2>Contact</h2>
  <p>Asaba Classic Supermarket, ${esc(s.address)}. Telephone: ${esc(s.phoneIntl)}.</p>
</div></div></section>`;
  return layout({ title: 'Terms & Conditions', description: 'Terms and conditions for shopping at Asaba Classic Supermarket.', body, path: '/terms' });
}

export function delivery() {
  const s = S();
  const body = `
${pageHero({ title: 'Delivery information', subtitle: 'How delivery and pickup work at Asaba Classic.', crumbs: [{ label: 'Delivery' }] })}
<section class="section"><div class="container">
  <div class="split" style="align-items:start">
    <div class="legal" style="margin:0">
      <h2 style="margin-top:0">Home delivery</h2>
      <p>${esc(s.deliveryNote)}</p>
      <p>A delivery charge of ${money(s.deliveryFee)} applies to delivery orders, and delivery is free on orders above ${money(s.freeDeliveryOver)} within ${esc(s.town)} town. Our team confirms the final charge and timing with you before dispatch.</p>
      <h2>In-store pickup</h2>
      <p>Choose “In-store pickup” at checkout and we will pack your order for collection — free of charge — at our store in ${esc(s.town)}, ${esc(s.landmark.toLowerCase())}.</p>
      <h2>Order processing</h2>
      <p>Orders are confirmed and packed during store hours. We will contact you on the phone number you provide if anything needs clarifying.</p>
      <h2>Payment</h2>
      <p>${esc(s.paymentNote)}</p>
      <h2>Questions?</h2>
      <p>Call us on ${esc(s.phoneIntl)} — we are happy to help.</p>
    </div>
    <div class="about-media">
      <div class="main-img"><img src="/img/bags.jpg" alt="Packed grocery bags ready for delivery" loading="lazy" /></div>
      <div class="float-img"><img src="/img/shopping.jpg" alt="Shopping bags ready for delivery" loading="lazy" /></div>
    </div>
  </div>
</div></section>`;
  return layout({ title: 'Delivery Information', description: 'Delivery and pickup information for Asaba Classic Supermarket, Kyenjojo.', body, path: '/delivery' });
}

export function resetPassword(token = '', error = '') {
  const body = `
${pageHero({ title: 'Reset your password', subtitle: 'Choose a new password for your Asaba Classic account.', crumbs: [{ label: 'Account', href: '/account' }, { label: 'Reset password' }] })}
<section class="section">
  <div class="container">
    <div class="auth-wrap">
      <div class="auth-card">
        ${error ? `<div class="notice" role="alert" style="margin-bottom:16px">${icon('info', 16)}<span>${esc(error)}</span></div>` : ''}
        ${
          token
            ? `<form method="post" action="/reset">
                <h2 style="font-size:1.4rem">Choose a new password</h2>
                <p class="muted">Use at least 8 characters. This link can only be used once.</p>
                <input type="hidden" name="token" value="${esc(token)}" />
                <div class="field"><label for="new-password">New password</label><input class="input" id="new-password" name="password" type="password" minlength="8" required autocomplete="new-password" /></div>
                <button class="btn btn-primary btn-block" type="submit" style="margin-top:8px">Save new password</button>
              </form>`
            : `<h2 style="font-size:1.4rem">This link is incomplete</h2>
               <p class="muted">Open the reset link exactly as it was sent to you, or request a new one from the sign-in screen.</p>
               <a class="btn btn-primary btn-block" href="/account">Back to sign in</a>`
        }
      </div>
    </div>
  </div>
</section>`;
  return layout({
    title: 'Reset Password',
    description: 'Reset your Asaba Classic Supermarket account password.',
    body,
    path: '/reset',
    noindex: true,
  });
}

export function invoice(order) {
  const s = S();
  const rows = order.items
    .map(
      (it) => `<tr><td>${esc(it.name)}</td><td style="text-align:center">${it.qty}</td><td style="text-align:right">${money(it.price)}</td><td style="text-align:right">${money(it.price * it.qty)}</td></tr>`,
    )
    .join('');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Invoice ${esc(order.number)} · Asaba Classic Supermarket</title>
  <meta name="robots" content="noindex,nofollow" />
  <link rel="stylesheet" href="/css/styles.css" />
  <style>
    body { background: #fff; }
    .invoice { max-width: 820px; margin: 40px auto; padding: 32px; border: 1px solid #e3e6df; border-radius: 18px; }
    .invoice table { width: 100%; border-collapse: collapse; margin: 18px 0; }
    .invoice th, .invoice td { padding: 10px 8px; border-bottom: 1px solid #eceee8; text-align: left; font-size: 0.95rem; }
    .invoice .totals td { border: 0; padding: 4px 8px; }
    @media print { .no-print { display: none; } .invoice { border: 0; margin: 0; } }
  </style>
</head>
<body>
  <div class="invoice">
    <div style="display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap">
      <div>
        <h1 style="font-size:1.5rem;margin:0">${esc(s.businessName)}</h1>
        <p style="margin:6px 0 0;color:#55605a">${esc(s.address)}<br />${esc(s.phoneIntl)} · ${esc(s.email)}</p>
      </div>
      <div style="text-align:right">
        <strong>Invoice ${esc(order.number)}</strong>
        <p style="margin:6px 0 0;color:#55605a">${new Date(order.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
        <p style="margin:4px 0 0;color:#55605a">Status: ${esc(statusLabel(order.status))} · Payment: ${esc(order.paymentStatus)}</p>
      </div>
    </div>
    <hr style="border:0;border-top:1px solid #eceee8;margin:22px 0" />
    <div style="display:flex;gap:40px;flex-wrap:wrap">
      <div><strong>Customer</strong><p style="margin:6px 0 0;color:#55605a">${esc(order.customer.name)}<br />${esc(order.customer.phone)}${order.customer.email ? '<br />' + esc(order.customer.email) : ''}</p></div>
      <div><strong>${order.fulfilment === 'pickup' ? 'Collection' : 'Delivery'}</strong><p style="margin:6px 0 0;color:#55605a">${esc(order.address)}</p></div>
    </div>
    <table>
      <thead><tr><th>Item</th><th style="text-align:center">Qty</th><th style="text-align:right">Price</th><th style="text-align:right">Amount</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <table class="totals" style="max-width:320px;margin-left:auto">
      <tr><td>Subtotal</td><td style="text-align:right">${money(order.subtotal)}</td></tr>
      <tr><td>Delivery</td><td style="text-align:right">${order.deliveryFee ? money(order.deliveryFee) : 'Free'}</td></tr>
      ${order.discount ? `<tr><td>Discount ${esc(order.discountCode || '')}</td><td style="text-align:right">−${money(order.discount)}</td></tr>` : ''}
      <tr><td style="font-weight:800;padding-top:10px">Total</td><td style="text-align:right;font-weight:800;padding-top:10px">${money(order.total)}</td></tr>
    </table>
    <p style="color:#55605a;font-size:0.85rem;margin-top:22px">${esc(s.paymentNote)}</p>
    <button class="btn btn-primary no-print" onclick="window.print()" style="margin-top:10px">Print invoice</button>
  </div>
</body>
</html>`;
}

export function notFound() {
  const body = `
<section class="section" style="min-height:60vh;display:grid;place-items:center">
  <div class="container" style="text-align:center;max-width:560px">
    <div class="success-icon" style="background:var(--soft);color:var(--forest)">${icon('search', 34)}</div>
    <h1 style="font-size:2.4rem">Page not found</h1>
    <p style="color:var(--grey);margin:14px 0 24px">The page you are looking for may have moved. Let’s get you back to the shop.</p>
    <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap">
      <a class="btn btn-primary" href="/shop">Go to shop</a>
      <a class="btn btn-ghost" href="/">Back home</a>
    </div>
  </div>
</section>`;
  return layout({ title: 'Page Not Found', description: 'Page not found.', body, path: '/404', noindex: true });
}

export { findDiscount };
