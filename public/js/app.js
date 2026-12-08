/* Asaba Classic Supermarket — storefront interactions.
   Cart + wishlist persist in localStorage; product data is embedded by the server. */
(() => {
  'use strict';
  const PRODUCTS = window.__PRODUCTS || [];
  const STORE = window.__STORE || {};
  const byId = (id) => PRODUCTS.find((p) => p.id === id);
  const money = (n) => 'UGX ' + Number(n || 0).toLocaleString('en-UG', { maximumFractionDigits: 0 });
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- storage ---------------- */
  const CART_KEY = 'asaba_cart';
  const WISH_KEY = 'asaba_wishlist';
  const PROMO_KEY = 'asaba_promo';
  const read = (k, f) => {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? f;
    } catch {
      return f;
    }
  };
  const write = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  };
  let cart = read(CART_KEY, {});
  let wish = read(WISH_KEY, []);
  let promo = read(PROMO_KEY, '');

  const cartCount = () => Object.values(cart).reduce((s, q) => s + q, 0);
  const cartSubtotal = () =>
    Object.entries(cart).reduce((s, [id, q]) => {
      const p = byId(id);
      return s + (p ? p.price * q : 0);
    }, 0);
  const cartItems = () =>
    Object.entries(cart)
      .map(([id, qty]) => ({ product: byId(id), qty }))
      .filter((x) => x.product);

  function persist() {
    write(CART_KEY, cart);
    write(WISH_KEY, wish);
    write(PROMO_KEY, promo);
    syncCounts();
    renderDrawer();
    if ($('#cartPageList')) renderCartPage();
    if ($('#checkoutSummary')) renderCheckoutSummary();
    if ($('#wishlistGrid')) renderWishlist();
    markWishButtons();
  }

  function syncCounts() {
    const cc = cartCount();
    const wc = wish.length;
    const cEl = $('#cartCount');
    const wEl = $('#wishCount');
    if (cEl) {
      cEl.textContent = cc;
      cEl.hidden = cc === 0;
    }
    if (wEl) {
      wEl.textContent = wc;
      wEl.hidden = wc === 0;
    }
  }

  /* ---------------- toast ---------------- */
  function toast(msg, iconName = 'check') {
    const wrap = $('#toastWrap');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg><span></span>`;
    el.querySelector('span').textContent = msg;
    wrap.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => {
      el.classList.remove('show');
      setTimeout(() => el.remove(), 300);
    }, 2600);
  }

  /* ---------------- cart actions ---------------- */
  function addToCart(id, qty = 1) {
    const p = byId(id);
    if (!p) return;
    if (p.stock <= 0) return toast('This item is out of stock');
    const next = (cart[id] || 0) + qty;
    cart[id] = Math.min(next, p.stock);
    persist();
    toast(`${p.name} added to cart`);
  }
  function setQty(id, qty) {
    const p = byId(id);
    if (!p) return;
    if (qty <= 0) delete cart[id];
    else cart[id] = Math.min(qty, p.stock);
    persist();
  }
  function removeItem(id) {
    delete cart[id];
    persist();
  }
  function toggleWish(id) {
    const p = byId(id);
    if (!p) return;
    if (wish.includes(id)) {
      wish = wish.filter((x) => x !== id);
      toast('Removed from wishlist');
    } else {
      wish.push(id);
      toast(`${p.name} saved to wishlist`);
    }
    persist();
  }

  /* ---------------- drawer ---------------- */
  function renderDrawer() {
    const body = $('#cartDrawerBody');
    const sub = $('#drawerSubtotal');
    if (!body) return;
    const items = cartItems();
    if (!items.length) {
      body.innerHTML = `<div class="dr-empty"><div style="font-size:2rem">🛒</div><p style="margin-top:10px">Your cart is empty.</p><a class="btn btn-primary btn-sm" href="/shop">Start shopping</a></div>`;
    } else {
      body.innerHTML = items
        .map(
          ({ product: p, qty }) => `
        <div class="dr-item">
          <img src="${p.image}" alt="${escapeHtml(p.name)}" />
          <div>
            <div class="di-name">${escapeHtml(p.name)}</div>
            <div class="di-price">${money(p.price)}</div>
            <div class="dr-qty">
              <button data-cart-dec="${p.id}" aria-label="Decrease">−</button>
              <span>${qty}</span>
              <button data-cart-inc="${p.id}" aria-label="Increase">+</button>
            </div>
          </div>
          <button class="di-remove" data-cart-remove="${p.id}" aria-label="Remove">✕</button>
        </div>`,
        )
        .join('');
    }
    if (sub) sub.textContent = money(cartSubtotal());
  }

  function openCart() {
    $('#cartDrawer')?.classList.add('open');
    $('#cartDrawer')?.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }
  function closeCart() {
    $('#cartDrawer')?.classList.remove('open');
    $('#cartDrawer')?.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  /* ---------------- cart page ---------------- */
  function renderCartPage() {
    const list = $('#cartPageList');
    const summary = $('#cartSummary');
    if (!list || !summary) return;
    const items = cartItems();
    if (!items.length) {
      list.innerHTML = `<div class="empty-state" style="border:0"><div class="es-icon">🛍️</div><h3>Your cart is empty</h3><p>Browse our fresh produce and everyday essentials.</p><a class="btn btn-primary" href="/shop">Start shopping</a></div>`;
      summary.innerHTML = `<h3>Order summary</h3><p class="summary-note">Add items to see your total.</p>`;
      return;
    }
    list.innerHTML = items
      .map(
        ({ product: p, qty }) => `
      <div class="cart-row">
        <img src="${p.image}" alt="${escapeHtml(p.name)}" />
        <div>
          <div class="cr-brand">${escapeHtml(p.brand || '')}</div>
          <a class="cr-name" href="/product/${p.slug}">${escapeHtml(p.name)}</a>
          <div class="cr-price">${money(p.price)}</div>
          <button class="cr-remove" data-cart-remove="${p.id}">Remove</button>
        </div>
        <div class="cr-right">
          <div class="qty">
            <button data-cart-dec="${p.id}" aria-label="Decrease quantity">−</button>
            <input value="${qty}" readonly aria-label="Quantity" />
            <button data-cart-inc="${p.id}" aria-label="Increase quantity">+</button>
          </div>
          <strong style="color:var(--forest)">${money(p.price * qty)}</strong>
        </div>
      </div>`,
      )
      .join('');

    const sub = cartSubtotal();
    const dsc = promoDiscount(sub);
    const delivery = sub >= (STORE.freeDeliveryOver || 0) ? 0 : STORE.deliveryFee || 0;
    const total = Math.max(0, sub + delivery - dsc.amount);
    summary.innerHTML = `
      <h3>Order summary</h3>
      <div class="summary-line"><span>Subtotal (${cartCount()} items)</span><strong>${money(sub)}</strong></div>
      <div class="summary-line"><span>Delivery (estimate)</span><strong>${delivery ? money(delivery) : 'Free'}</strong></div>
      ${dsc.amount ? `<div class="summary-line"><span>Discount (${escapeHtml(dsc.code)})</span><strong>−${money(dsc.amount)}</strong></div>` : ''}
      <div class="summary-total"><span>Total</span><span>${money(total)}</span></div>
      <form class="discount-form" id="promoForm">
        <input name="code" placeholder="Promo code" value="${escapeHtml(promo)}" aria-label="Promo code" />
        <button class="btn btn-dark btn-sm" type="submit">Apply</button>
      </form>
      <p class="summary-note">${dsc.error ? `<span style="color:var(--danger)">${escapeHtml(dsc.error)}</span>` : 'Free delivery on qualifying orders within Kyenjojo town.'}</p>
      <a class="btn btn-primary btn-block" href="/checkout" style="margin-top:12px">Proceed to checkout</a>
      <a class="btn btn-ghost btn-block" href="/shop" style="margin-top:8px">Continue shopping</a>`;
    const pf = $('#promoForm');
    pf?.addEventListener('submit', (e) => {
      e.preventDefault();
      promo = pf.querySelector('input').value.trim();
      persist();
    });
  }

  function promoDiscount(subtotal) {
    if (!promo) return { amount: 0, code: '' };
    const list = STORE.discounts || [];
    const d = list.find((x) => x.code.toUpperCase() === promo.toUpperCase());
    if (!d) return { amount: 0, code: promo, error: 'That promo code is not valid.' };
    if (subtotal < (d.minSpend || 0)) return { amount: 0, code: promo, error: `Spend at least ${money(d.minSpend)} to use ${d.code}.` };
    const amount = d.type === 'percent' ? Math.round((subtotal * d.value) / 100) : d.value;
    return { amount, code: d.code };
  }

  /* ---------------- checkout ---------------- */
  function renderCheckoutSummary() {
    const box = $('#checkoutSummary');
    if (!box) return;
    const items = cartItems();
    if (!items.length) {
      box.innerHTML = `<p class="summary-note">Your cart is empty. <a href="/shop" style="color:var(--emerald);font-weight:700">Browse the shop</a>.</p>`;
      return;
    }
    const fulfilment = document.querySelector('input[name="fulfilment"]:checked')?.value || 'delivery';
    const sub = cartSubtotal();
    let delivery = fulfilment === 'delivery' ? STORE.deliveryFee || 0 : 0;
    if (fulfilment === 'delivery' && sub >= (STORE.freeDeliveryOver || 0)) delivery = 0;
    const dsc = promoDiscount(sub);
    const total = Math.max(0, sub + delivery - dsc.amount);
    box.innerHTML = `
      ${items
        .map(
          ({ product: p, qty }) => `<div class="order-mini"><img src="${p.image}" alt="${escapeHtml(p.name)}" /><div><div class="om-name">${escapeHtml(p.name)}</div><div class="om-qty">Qty ${qty}</div></div><div class="om-price">${money(p.price * qty)}</div></div>`,
        )
        .join('')}
      <div class="summary-line" style="margin-top:12px"><span>Subtotal</span><strong>${money(sub)}</strong></div>
      <div class="summary-line"><span>${fulfilment === 'delivery' ? 'Delivery' : 'Pickup'}</span><strong>${delivery ? money(delivery) : 'Free'}</strong></div>
      ${dsc.amount ? `<div class="summary-line"><span>Discount</span><strong>−${money(dsc.amount)}</strong></div>` : ''}
      <div class="summary-total"><span>Total</span><span>${money(total)}</span></div>`;
    const hidden = $('#checkoutItems');
    if (hidden) hidden.value = JSON.stringify(Object.entries(cart).map(([id, qty]) => ({ id, qty })));
  }

  function setupCheckout() {
    const form = $('#checkoutForm');
    if (!form) return;
    const show = (n) => {
      $$('.checkout-step', form).forEach((s) => s.classList.toggle('active', s.dataset.step === String(n)));
      $$('[data-step-pill]', form).forEach((p) => {
        const i = Number(p.dataset.stepPill);
        p.classList.toggle('active', i === n);
        p.classList.toggle('done', i < n);
      });
      window.scrollTo({ top: form.getBoundingClientRect().top + window.scrollY - 100, behavior: reduced ? 'auto' : 'smooth' });
    };
    $$('[data-next-step]', form).forEach((btn) =>
      btn.addEventListener('click', () => {
        const target = Number(btn.dataset.nextStep);
        if (target === 2) {
          const name = $('#co-name').value.trim();
          const phone = $('#co-phone').value.trim();
          if (!name || phone.length < 7) {
            toast('Please enter your name and a valid phone number');
            return;
          }
        }
        if (target === 3) {
          const fulfilment = document.querySelector('input[name="fulfilment"]:checked')?.value;
          if (fulfilment === 'delivery' && !$('#co-address').value.trim()) {
            toast('Please enter a delivery address');
            return;
          }
        }
        show(target);
      }),
    );
    $$('[data-prev-step]', form).forEach((btn) => btn.addEventListener('click', () => show(Number(btn.dataset.prevStep))));
    $$('input[name="fulfilment"]', form).forEach((r) => r.addEventListener('change', () => {
      const f = document.querySelector('input[name="fulfilment"]:checked')?.value;
      const df = $('#deliveryFields');
      if (df) df.style.display = f === 'delivery' ? '' : 'none';
      renderCheckoutSummary();
    }));
    form.addEventListener('submit', (e) => {
      if (!cartCount()) {
        e.preventDefault();
        toast('Your cart is empty');
        return;
      }
      if (!$('#co-name').value.trim() || !$('#co-phone').value.trim()) {
        e.preventDefault();
        show(1);
        toast('Please complete your details');
        return;
      }
      const fulfilment = document.querySelector('input[name="fulfilment"]:checked')?.value;
      if (fulfilment === 'delivery' && !$('#co-address').value.trim()) {
        e.preventDefault();
        show(2);
        toast('Please enter a delivery address');
        return;
      }
      renderCheckoutSummary();
      const btn = form.querySelector('button[type="submit"]');
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Placing order…';
      }
      // Cart is cleared on the order confirmation page, once the server has accepted it.
    });
    renderCheckoutSummary();
  }

  /* ---------------- wishlist ---------------- */
  function renderWishlist() {
    const grid = $('#wishlistGrid');
    if (!grid) return;
    const items = wish.map(byId).filter(Boolean);
    if (!items.length) {
      grid.innerHTML = `<div class="empty-state"><div class="es-icon">♡</div><h3>Your wishlist is empty</h3><p>Tap the heart on any product to save it here.</p><a class="btn btn-primary" href="/shop">Browse products</a></div>`;
      return;
    }
    grid.innerHTML = `<div class="product-grid">${items.map(cardHtml).join('')}</div>`;
    markWishButtons();
  }

  function cardHtml(p) {
    const discount = p.oldPrice ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
    const stockClass = p.stock <= 0 ? 'out' : p.stock <= 6 ? 'low' : 'in';
    const stockLabel = p.stock <= 0 ? 'Out of stock' : p.stock <= 6 ? `Only ${p.stock} left` : 'In stock';
    return `<article class="product-card" data-product-id="${p.id}">
      <div class="pc-media">
        <a href="/product/${p.slug}"><img src="${p.image}" alt="${escapeHtml(p.name)}" loading="lazy" /></a>
        ${discount ? `<span class="pc-badge">−${discount}%</span>` : ''}
        <div class="pc-actions">
          <button class="pc-act js-wish ${wish.includes(p.id) ? 'on' : ''}" data-id="${p.id}" aria-label="Wishlist">♡</button>
          <button class="pc-act js-quick" data-id="${p.id}" aria-label="Quick view">👁</button>
        </div>
      </div>
      <div class="pc-body">
        <span class="pc-brand">${escapeHtml(p.brand || '')}</span>
        <h3 class="pc-name"><a href="/product/${p.slug}">${escapeHtml(p.name)}</a></h3>
        <div class="pc-price"><span class="now">${money(p.price)}</span>${p.oldPrice ? `<span class="was">${money(p.oldPrice)}</span>` : ''}</div>
        <span class="pc-stock ${stockClass}">${stockLabel}</span>
        <div class="pc-foot"><button class="btn btn-primary btn-sm pc-add js-add" data-id="${p.id}" ${p.stock <= 0 ? 'disabled' : ''}>Add to cart</button></div>
      </div>
    </article>`;
  }

  function markWishButtons() {
    $$('.js-wish').forEach((b) => b.classList.toggle('on', wish.includes(b.dataset.id)));
  }

  /* ---------------- quick view ---------------- */
  function openQuick(id) {
    const p = byId(id);
    if (!p) return;
    const body = $('#quickViewBody');
    const discount = p.oldPrice ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
    body.innerHTML = `<div class="qv-grid">
      <div class="qv-media"><img src="${p.image}" alt="${escapeHtml(p.name)}" /></div>
      <div class="qv-body">
        <span class="pc-brand">${escapeHtml(p.brand || '')}</span>
        <h3>${escapeHtml(p.name)}</h3>
        <div class="pdp-rating">${p.reviews && p.reviews.count ? `${p.reviews.rating.toFixed(1)} ★ (${p.reviews.count} reviews)` : 'No customer reviews yet'} · ${p.stock > 0 ? 'In stock' : 'Out of stock'}</div>
        <div class="pdp-price"><span class="now">${money(p.price)}</span>${p.oldPrice ? `<span class="was">${money(p.oldPrice)}</span><span class="chip" style="background:var(--gold-soft);color:#7a5a14">Save ${discount}%</span>` : ''}</div>
        <p style="color:var(--grey);font-size:0.92rem">${escapeHtml(p.description || '')}</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px">
          <button class="btn btn-primary js-add" data-id="${p.id}" ${p.stock <= 0 ? 'disabled' : ''}>Add to cart</button>
          <a class="btn btn-ghost" href="/product/${p.slug}">Full details</a>
        </div>
      </div>
    </div>`;
    $('#quickView')?.classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  function closeQuick() {
    $('#quickView')?.classList.remove('open');
    document.body.style.overflow = '';
  }

  /* ---------------- search ---------------- */
  function setupSearch() {
    const input = $('#siteSearch');
    const box = $('#searchResults');
    if (!input || !box) return;
    let t;
    input.addEventListener('input', () => {
      clearTimeout(t);
      const q = input.value.trim();
      if (!q) {
        box.classList.remove('open');
        return;
      }
      t = setTimeout(async () => {
        try {
          const r = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
          const data = await r.json();
          if (!data.results.length) {
            box.innerHTML = `<div class="sr-empty">No products match “${escapeHtml(q)}”.</div>`;
          } else {
            box.innerHTML = data.results
              .map(
                (p) => `<a class="sr-item" href="/product/${p.slug}"><img src="${p.image}" alt="" /><div><strong>${escapeHtml(p.name)}</strong><span>${money(p.price)}</span></div></a>`,
              )
              .join('');
          }
          box.classList.add('open');
        } catch {}
      }, 180);
    });
    document.addEventListener('click', (e) => {
      if (!box.contains(e.target) && e.target !== input) box.classList.remove('open');
    });
  }

  /* ---------------- hero carousel ---------------- */
  function setupHero() {
    const slides = $$('.hero-slide');
    if (slides.length < 2) return;
    const dots = $$('[data-hero-dot]');
    let i = 0;
    let timer;
    const go = (n) => {
      i = (n + slides.length) % slides.length;
      slides.forEach((s, k) => s.classList.toggle('active', k === i));
      dots.forEach((d, k) => d.classList.toggle('active', k === i));
    };
    const start = () => {
      if (reduced) return;
      timer = setInterval(() => go(i + 1), 6500);
    };
    const stop = () => clearInterval(timer);
    $('#heroNext')?.addEventListener('click', () => {
      go(i + 1);
      stop();
      start();
    });
    $('#heroPrev')?.addEventListener('click', () => {
      go(i - 1);
      stop();
      start();
    });
    dots.forEach((d) => d.addEventListener('click', () => {
      go(Number(d.dataset.heroDot));
      stop();
      start();
    }));
    const hero = $('.hero');
    hero?.addEventListener('mouseenter', stop);
    hero?.addEventListener('mouseleave', start);
    start();
  }

  /* ---------------- homepage product tabs ---------------- */
  function setupHomeTabs() {
    const tabs = $$('[data-home-tab]');
    const panel = $('#homeTabPanel');
    if (!tabs.length || !panel) return;
    const lists = {
      featured: PRODUCTS.filter((p) => p.featured),
      bestsellers: PRODUCTS.filter((p) => p.bestseller),
      new: PRODUCTS.slice().sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)),
      offers: PRODUCTS.filter((p) => p.oldPrice),
    };
    const select = (tab) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.classList.toggle('active', on);
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
      });
      const key = tab.dataset.homeTab;
      const items = (lists[key] || []).slice(0, 8);
      panel.setAttribute('aria-labelledby', tab.id);
      panel.innerHTML = items.length
        ? items.map(cardHtml).join('')
        : `<div class="empty-state" style="grid-column:1/-1"><h3>Nothing here yet</h3><p>Check back soon — new products are added every week.</p><a class="btn btn-primary" href="/shop">Browse the shop</a></div>`;
      markWishButtons();
    };
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => select(tab));
      tab.addEventListener('keydown', (e) => {
        const i = tabs.indexOf(tab);
        let next = null;
        if (e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
        if (e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
        if (e.key === 'Home') next = tabs[0];
        if (e.key === 'End') next = tabs[tabs.length - 1];
        if (next) {
          e.preventDefault();
          next.focus();
          select(next);
        }
      });
    });
  }

  /* ---------------- reviews ---------------- */
  function setupReviewForm() {
    const form = $('[data-review-form]');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;
      try {
        const res = await fetch(`/api/products/${encodeURIComponent(form.dataset.productId)}/reviews`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(Object.fromEntries(new FormData(form))),
        });
        const data = await res.json();
        if (data.ok) {
          form.innerHTML = `<p class="summary-note">${escapeHtml(data.message || 'Thank you — your review is awaiting approval.')}</p>`;
          toast('Thank you for your review');
        } else {
          toast(data.error || 'Could not submit your review');
          if (btn) btn.disabled = false;
        }
      } catch {
        toast('Could not submit your review');
        if (btn) btn.disabled = false;
      }
    });
  }

  /* ---------------- account ---------------- */
  function setupAccountTabs() {
    const tabs = $$('[data-account-tab]');
    if (!tabs.length) return;
    const panels = $$('[data-account-panel]');
    const show = (name) => {
      tabs.forEach((t) => {
        const on = t.dataset.accountTab === name;
        t.classList.toggle('active', on);
        t.setAttribute('aria-selected', String(on));
      });
      panels.forEach((p) => (p.hidden = p.dataset.accountPanel !== name));
      if (name === 'wishlist') renderWishlist();
    };
    tabs.forEach((t) => {
      t.addEventListener('click', () => show(t.dataset.accountTab));
      t.addEventListener('keydown', (e) => {
        const i = tabs.indexOf(t);
        let next = null;
        if (e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
        if (e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
        if (next) {
          e.preventDefault();
          next.focus();
          show(next.dataset.accountTab);
        }
      });
    });

    const post = async (url, data) => {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
      return res.json();
    };

    const profile = $('[data-profile-form]');
    profile?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await post('/api/account/profile', Object.fromEntries(new FormData(profile)));
      toast(res.ok ? 'Your details were saved' : res.error || 'Could not save your details');
    });

    const pwd = $('[data-password-form]');
    pwd?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await post('/api/account/password', Object.fromEntries(new FormData(pwd)));
      if (res.ok) {
        pwd.reset();
        toast('Your password was updated');
      } else {
        toast(res.error || 'Could not update your password');
      }
    });

    const address = $('[data-address-form]');
    address?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await post('/api/account/addresses', Object.fromEntries(new FormData(address)));
      if (res.ok) {
        toast('Address saved');
        window.location.hash = '#addresses';
        window.location.reload();
      } else {
        toast(res.error || 'Could not save the address');
      }
    });

    const logout = $('#logoutLink2');
    logout?.addEventListener('click', async (e) => {
      e.preventDefault();
      await fetch('/api/auth/logout', { method: 'POST' });
      window.location.href = '/account';
    });

    const reset = $('[data-reset-request]');
    reset?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await post('/api/auth/reset-request', Object.fromEntries(new FormData(reset)));
      if (res.ok) {
        reset.reset();
        toast('Request received — our team will send you a reset link');
      } else {
        toast(res.error || 'Could not send the request');
      }
    });
  }

  /* ---------------- misc ---------------- */
  function setupBestCarousel() {
    const track = $('#bestTrack');
    if (!track) return;
    const step = () => Math.max(280, track.querySelector('div')?.offsetWidth || 280);
    $('#bestNext')?.addEventListener('click', () => track.scrollBy({ left: step() + 22, behavior: reduced ? 'auto' : 'smooth' }));
    $('#bestPrev')?.addEventListener('click', () => track.scrollBy({ left: -(step() + 22), behavior: reduced ? 'auto' : 'smooth' }));
  }

  function setupReveal() {
    const els = $$('.reveal');
    if (!els.length) return;
    if (reduced || !('IntersectionObserver' in window)) {
      els.forEach((e) => e.classList.add('in'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      }),
      { threshold: 0.12 },
    );
    els.forEach((e) => io.observe(e));
  }

  function setupPdp() {
    const main = $('#pdpMainImg');
    $$('[data-pdp-thumb]').forEach((b) =>
      b.addEventListener('click', () => {
        if (main) main.src = b.dataset.pdpThumb;
        $$('[data-pdp-thumb]').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
      }),
    );
    const qty = $('#pdpQty');
    $$('[data-qty-minus]').forEach((b) => b.addEventListener('click', () => {
      const v = Math.max(1, (parseInt(qty.value, 10) || 1) - 1);
      qty.value = v;
    }));
    $$('[data-qty-plus]').forEach((b) => b.addEventListener('click', () => {
      const v = Math.min(99, (parseInt(qty.value, 10) || 1) + 1);
      qty.value = v;
    }));
    const tabs = $$('.tab-btn');
    const panels = $$('.tab-panel');
    const activate = (btn, focus) => {
      tabs.forEach((x) => {
        const on = x === btn;
        x.classList.toggle('active', on);
        x.setAttribute('aria-selected', String(on));
        x.tabIndex = on ? 0 : -1;
      });
      panels.forEach((p) => {
        const on = p.dataset.panel === btn.dataset.tab;
        p.classList.toggle('active', on);
        p.hidden = !on;
      });
      if (focus) btn.focus();
    };
    tabs.forEach((b, i) => {
      b.addEventListener('click', () => activate(b));
      b.addEventListener('keydown', (e) => {
        let next = null;
        if (e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
        if (e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
        if (e.key === 'Home') next = tabs[0];
        if (e.key === 'End') next = tabs[tabs.length - 1];
        if (next) {
          e.preventDefault();
          activate(next, true);
        }
      });
    });
  }

  function setupHeader() {
    const header = $('#siteHeader');
    const onScroll = () => header?.classList.toggle('scrolled', window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    $('#mobileOpen')?.addEventListener('click', () => {
      $('#mobileDrawer')?.classList.add('open');
      document.body.style.overflow = 'hidden';
    });
    $$('[data-close-drawer]').forEach((b) => b.addEventListener('click', () => {
      $('#mobileDrawer')?.classList.remove('open');
      document.body.style.overflow = '';
    }));

    $('#cartOpen')?.addEventListener('click', openCart);
    $$('[data-close-cart]').forEach((b) => b.addEventListener('click', closeCart));
    $$('[data-close-modal]').forEach((b) => b.addEventListener('click', closeQuick));

    $('#filterToggle')?.addEventListener('click', () => $('#filtersPanel')?.classList.toggle('open'));

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeCart();
        closeQuick();
        $('#mobileDrawer')?.classList.remove('open');
        document.body.style.overflow = '';
      }
    });
  }

  /* ---------------- global click delegation ---------------- */
  document.addEventListener('click', (e) => {
    const add = e.target.closest('.js-add');
    if (add) {
      e.preventDefault();
      const src = add.dataset.qtySource;
      const q = src ? parseInt(document.getElementById(src)?.value, 10) || 1 : 1;
      addToCart(add.dataset.id, q);
      return;
    }
    const w = e.target.closest('.js-wish');
    if (w) {
      e.preventDefault();
      toggleWish(w.dataset.id);
      return;
    }
    const qv = e.target.closest('.js-quick');
    if (qv) {
      e.preventDefault();
      openQuick(qv.dataset.id);
      return;
    }
    const inc = e.target.closest('[data-cart-inc]');
    if (inc) {
      e.preventDefault();
      const id = inc.dataset.cartInc;
      setQty(id, (cart[id] || 0) + 1);
      return;
    }
    const dec = e.target.closest('[data-cart-dec]');
    if (dec) {
      e.preventDefault();
      const id = dec.dataset.cartDec;
      setQty(id, (cart[id] || 0) - 1);
      return;
    }
    const rm = e.target.closest('[data-cart-remove]');
    if (rm) {
      e.preventDefault();
      removeItem(rm.dataset.cartRemove);
      return;
    }
  });

  /* ---------------- newsletter ---------------- */
  function setupNewsletter() {
    $$('[data-newsletter]').forEach((form) =>
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = form.querySelector('input[name="email"]').value.trim();
        try {
          const r = await fetch('/api/newsletter', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email }),
          });
          const data = await r.json();
          if (data.ok) {
            toast('Thank you for subscribing');
            form.reset();
          } else {
            toast(data.error || 'Please enter a valid email');
          }
        } catch {
          toast('Could not subscribe right now');
        }
      }),
    );
  }

  /* ---------------- account auth ---------------- */
  function setupAccount() {
    const login = $('#loginForm');
    const register = $('#registerForm');
    if (!login && !register) return;
    $$('[data-auth-tab]').forEach((b) =>
      b.addEventListener('click', () => {
        $$('[data-auth-tab]').forEach((x) => x.classList.toggle('active', x === b));
        const tab = b.dataset.authTab;
        if (login) login.style.display = tab === 'login' ? '' : 'none';
        if (register) register.style.display = tab === 'register' ? '' : 'none';
      }),
    );
    const alert = (msg) => {
      const box = $('#authAlert');
      if (box) box.innerHTML = `<div class="chip" style="background:var(--danger-soft);color:var(--danger);margin-bottom:14px;padding:10px 14px">${escapeHtml(msg)}</div>`;
    };
    const post = async (url, data) => {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
      return r.json();
    };
    login?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(login));
      const res = await post('/api/auth/login', data);
      if (res.ok) window.location.reload();
      else alert(res.error || 'Could not sign in');
    });
    register?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(register));
      const res = await post('/api/auth/register', data);
      if (res.ok) window.location.reload();
      else alert(res.error || 'Could not create account');
    });
    $('#logoutLink')?.addEventListener('click', async (e) => {
      e.preventDefault();
      await fetch('/api/auth/logout', { method: 'POST' });
      window.location.href = '/account';
    });
  }

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* ---------------- init ---------------- */
  function init() {
    if (location.pathname.startsWith('/order/')) {
      cart = {};
      promo = '';
      write(CART_KEY, cart);
      write(PROMO_KEY, promo);
    }
    // Reconcile the saved cart with current prices, stock and availability so
    // the customer never checks out an item we cannot fulfil.
    let changed = false;
    Object.keys(cart).forEach((id) => {
      const p = byId(id);
      if (!p || p.stock <= 0) {
        delete cart[id];
        changed = true;
        return;
      }
      if (cart[id] > p.stock) {
        cart[id] = p.stock;
        changed = true;
      }
    });
    if (changed) write(CART_KEY, cart);
    syncCounts();
    renderDrawer();
    if ($('#cartPageList')) renderCartPage();
    if ($('#wishlistGrid')) renderWishlist();
    if ($('#checkoutSummary')) setupCheckout();
    setupSearch();
    setupHero();
    setupBestCarousel();
    setupHomeTabs();
    setupReveal();
    setupPdp();
    setupReviewForm();
    setupHeader();
    setupNewsletter();
    setupAccount();
    setupAccountTabs();
    markWishButtons();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
