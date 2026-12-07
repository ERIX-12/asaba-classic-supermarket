/* Asaba Classic Supermarket — admin console logic. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const money = (n) => 'UGX ' + Number(n || 0).toLocaleString('en-UG', { maximumFractionDigits: 0 });
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dateFmt = (d) => new Date(d).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const titleCase = (s) => String(s || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  let state = { products: [], categories: [], orders: [], settings: null, orderFilter: 'all' };

  function toast(msg) {
    const wrap = $('#toastWrap');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6L9 17l-5-5"/></svg><span></span>`;
    el.querySelector('span').textContent = msg;
    wrap.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 2600);
  }

  async function api(url, opts = {}) {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
      ...opts,
    });
    if (res.status === 401) {
      window.location.href = '/admin/login';
      throw new Error('Unauthorized');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

  /* ---------------- overview ---------------- */
  async function loadStats() {
    const s = await api('/api/admin/stats');
    $('#statGrid').innerHTML = [
      ['Total revenue', money(s.revenue), `${s.completed} completed orders`],
      ['Orders', s.orders, `${s.pending} pending`],
      ['Customers', s.customers, 'registered accounts'],
      ['Products', s.products, `${s.lowStock} low / out of stock`],
    ]
      .map(([label, value, hint]) => `<div class="stat-card"><div class="label">${label}</div><div class="value">${value}</div><div class="hint">${hint}</div></div>`)
      .join('');

    const max = Math.max(1, ...s.days.map((d) => d.total));
    $('#salesChart').innerHTML = s.days
      .map((d) => `<div class="bar" style="height:${Math.max(4, Math.round((d.total / max) * 100))}%" title="${money(d.total)}"><span>${esc(d.label)}</span></div>`)
      .join('');

    $('#recentOrders').innerHTML = s.recentOrders.length
      ? `<table class="admin-table"><thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Total</th><th>Status</th></tr></thead><tbody>${s.recentOrders
          .map((o) => `<tr><td><strong>${esc(o.number)}</strong></td><td>${esc(o.name)}</td><td>${dateFmt(o.createdAt)}</td><td>${money(o.total)}</td><td><span class="badge ${o.status}">${titleCase(o.status)}</span></td></tr>`)
          .join('')}</tbody></table>`
      : `<p style="color:var(--grey)">No orders yet. Orders placed on the storefront appear here.</p>`;

    $('#lowStock').innerHTML = s.lowStockItems.length
      ? `<table class="admin-table"><thead><tr><th>Product</th><th>Stock</th><th></th></tr></thead><tbody>${s.lowStockItems
          .map((p) => `<tr><td>${esc(p.name)}</td><td><span class="badge ${p.stock <= 0 ? 'out' : 'low'}">${p.stock <= 0 ? 'Out of stock' : p.stock + ' left'}</span></td><td><button class="btn btn-ghost btn-sm" data-edit-product="${p.id}">Restock</button></td></tr>`)
          .join('')}</tbody></table>`
      : `<p style="color:var(--grey)">All products are well stocked.</p>`;
  }

  /* ---------------- products ---------------- */
  async function loadProducts() {
    const data = await api('/api/admin/products');
    state.products = data.products;
    state.categories = data.categories;
    renderProducts();
    const sel = $('#pmCategory');
    if (sel) sel.innerHTML = data.categories.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
  }

  function renderProducts() {
    const q = ($('#productSearch')?.value || '').toLowerCase().trim();
    const list = state.products.filter((p) => !q || p.name.toLowerCase().includes(q) || p.brand.toLowerCase().includes(q));
    $('#productsTable').innerHTML = list.length
      ? `<div style="overflow-x:auto"><table class="admin-table"><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr></thead><tbody>${list
          .map(
            (p) => `<tr>
              <td><div style="display:flex;gap:10px;align-items:center"><img src="${esc(p.image)}" alt="" /><div><strong>${esc(p.name)}</strong><div style="color:var(--grey);font-size:0.76rem">${esc(p.brand)}</div></div></div></td>
              <td>${esc(p.categoryName)}</td>
              <td>${money(p.price)}${p.oldPrice ? `<div style="color:var(--grey);font-size:0.74rem;text-decoration:line-through">${money(p.oldPrice)}</div>` : ''}</td>
              <td><span class="badge ${p.stock <= 0 ? 'out' : p.stock <= 6 ? 'low' : 'delivered'}">${p.stock}</span></td>
              <td>${p.published ? '<span class="badge delivered">Published</span>' : '<span class="badge pending">Draft</span>'}</td>
              <td><div style="display:flex;gap:6px"><button class="btn btn-ghost btn-sm" data-edit-product="${p.id}">Edit</button><button class="btn btn-ghost btn-sm" data-del-product="${p.id}" style="color:var(--danger)">Delete</button></div></td>
            </tr>`,
          )
          .join('')}</tbody></table></div>`
      : `<p style="color:var(--grey)">No products match your search.</p>`;
  }

  function openProductModal(id) {
    const form = $('#productForm');
    form.reset();
    $('#productModalTitle').textContent = id ? 'Edit product' : 'Add product';
    form.elements.id.value = id || '';
    form.elements.published.checked = true;
    if (id) {
      const p = state.products.find((x) => x.id === id);
      if (p) {
        form.elements.name.value = p.name;
        form.elements.categoryId.value = p.categoryId;
        form.elements.brand.value = p.brand;
        form.elements.price.value = p.price;
        form.elements.oldPrice.value = p.oldPrice || '';
        form.elements.stock.value = p.stock;
        form.elements.rating.value = p.rating;
        form.elements.image.value = p.image;
        form.elements.description.value = p.description;
        form.elements.featured.checked = !!p.featured;
        form.elements.bestseller.checked = !!p.bestseller;
        form.elements.published.checked = !!p.published;
      }
    }
    $('#productModal').classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  function closeProductModal() {
    $('#productModal').classList.remove('open');
    document.body.style.overflow = '';
  }

  async function saveProduct(e) {
    e.preventDefault();
    const form = e.target;
    const f = form.elements;
    const id = f.id.value;
    const payload = {
      name: f.name.value,
      categoryId: f.categoryId.value,
      brand: f.brand.value,
      price: Number(f.price.value),
      oldPrice: f.oldPrice.value ? Number(f.oldPrice.value) : null,
      stock: Number(f.stock.value),
      rating: Number(f.rating.value || 4.5),
      image: f.image.value,
      description: f.description.value,
      featured: f.featured.checked,
      bestseller: f.bestseller.checked,
      published: f.published.checked,
    };
    try {
      if (id) await api(`/api/admin/products/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      else await api('/api/admin/products', { method: 'POST', body: JSON.stringify(payload) });
      toast(id ? 'Product updated' : 'Product added');
      closeProductModal();
      await loadProducts();
      loadStats();
    } catch (err) {
      toast(err.message);
    }
  }

  async function deleteProduct(id) {
    if (!confirm('Delete this product? This cannot be undone.')) return;
    try {
      await api(`/api/admin/products/${id}`, { method: 'DELETE' });
      toast('Product deleted');
      await loadProducts();
      loadStats();
    } catch (err) {
      toast(err.message);
    }
  }

  async function uploadImage(file) {
    if (!file) return;
    if (file.size > 5_000_000) return toast('Image must be under 5MB');
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const data = await api('/api/admin/upload', { method: 'POST', body: JSON.stringify({ dataUrl: reader.result }) });
        $('#productForm').elements.image.value = data.url;
        toast('Image uploaded');
      } catch (err) {
        toast(err.message);
      }
    };
    reader.readAsDataURL(file);
  }

  /* ---------------- orders ---------------- */
  async function loadOrders() {
    const data = await api('/api/admin/orders');
    state.orders = data.orders;
    renderOrders();
  }

  function renderOrders() {
    const filter = state.orderFilter;
    const list = state.orders.filter((o) => filter === 'all' || o.status === filter || (filter === 'processing' && ['confirmed', 'processing', 'ready_for_pickup', 'out_for_delivery'].includes(o.status)));
    $('#ordersTable').innerHTML = list.length
      ? `<div style="overflow-x:auto"><table class="admin-table"><thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th><th>Payment status</th></tr></thead><tbody>${list
          .map(
            (o) => `<tr>
              <td><strong>${esc(o.number)}</strong><div style="color:var(--grey);font-size:0.74rem">${dateFmt(o.createdAt)}</div></td>
              <td>${esc(o.customer.name)}<div style="color:var(--grey);font-size:0.74rem">${esc(o.customer.phone)}</div></td>
              <td>${o.items.reduce((s, i) => s + i.qty, 0)}</td>
              <td>${money(o.total)}</td>
              <td>${esc(o.paymentLabel)}<div style="color:var(--grey);font-size:0.72rem">${esc(o.fulfilment)}</div></td>
              <td><select class="select" data-order-status="${o.id}" style="padding:6px 10px;font-size:0.8rem">${['pending', 'confirmed', 'processing', 'ready_for_pickup', 'out_for_delivery', 'delivered', 'cancelled']
                .map((s) => `<option value="${s}" ${o.status === s ? 'selected' : ''}>${titleCase(s)}</option>`)
                .join('')}</select></td>
              <td><select class="select" data-order-payment="${o.id}" style="padding:6px 10px;font-size:0.8rem">${['pending', 'paid', 'failed', 'refunded']
                .map((s) => `<option value="${s}" ${o.paymentStatus === s ? 'selected' : ''}>${titleCase(s)}</option>`)
                .join('')}</select></td>
            </tr>`,
          )
          .join('')}</tbody></table></div>`
      : `<p style="color:var(--grey)">No orders in this view.</p>`;
  }

  async function updateOrder(id, patch) {
    try {
      await api(`/api/admin/orders/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
      toast('Order updated');
      await loadOrders();
      loadStats();
    } catch (err) {
      toast(err.message);
    }
  }

  /* ---------------- customers / messages ---------------- */
  async function loadCustomers() {
    const data = await api('/api/admin/customers');
    $('#customersTable').innerHTML = data.customers.length
      ? `<table class="admin-table"><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Orders</th><th>Joined</th></tr></thead><tbody>${data.customers
          .map((c) => `<tr><td><strong>${esc(c.name)}</strong></td><td>${esc(c.email)}</td><td>${esc(c.phone || '—')}</td><td>${c.orders}</td><td>${dateFmt(c.createdAt)}</td></tr>`)
          .join('')}</tbody></table>`
      : `<p style="color:var(--grey)">No registered customers yet. Guest orders still appear under Orders.</p>`;
  }

  async function loadMessages() {
    const data = await api('/api/admin/messages');
    $('#messagesList').innerHTML = data.messages.length
      ? data.messages
          .map(
            (m) => `<div class="why-item" style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><div><strong>${esc(m.name)}</strong> · <span style="color:var(--grey)">${esc(m.phone)}</span></div><span style="color:var(--grey);font-size:0.78rem">${dateFmt(m.at)}</span></div><div style="margin:6px 0;font-size:0.8rem;color:var(--emerald);font-weight:700;text-transform:uppercase;letter-spacing:0.08em">${esc(m.subject)}</div><p style="margin:0">${esc(m.message)}</p>${m.email ? `<a href="mailto:${esc(m.email)}" class="link-arrow" style="margin-top:8px">Reply by email</a>` : ''}</div>`,
          )
          .join('')
      : `<p style="color:var(--grey)">No messages yet.</p>`;
  }

  /* ---------------- settings ---------------- */
  const SETTING_FIELDS = [
    ['businessName', 'Business name'], ['phone', 'Phone (display)'], ['phoneIntl', 'Phone (international)'], ['whatsapp', 'WhatsApp (digits only)'],
    ['email', 'Email'], ['hours', 'Opening hours'], ['town', 'Town'], ['country', 'Country'], ['landmark', 'Landmark'],
    ['address', 'Full address'], ['mapQuery', 'Google Maps search query'], ['mapLat', 'Latitude (optional)'], ['mapLng', 'Longitude (optional)'],
    ['placeId', 'Google Place ID (optional)'], ['deliveryFee', 'Delivery fee (UGX)'], ['freeDeliveryOver', 'Free delivery over (UGX)'],
    ['announcement', 'Announcement bar'], ['deliveryNote', 'Delivery note'], ['paymentNote', 'Payment note'],
  ];

  async function loadSettings() {
    const data = await api('/api/admin/settings');
    state.settings = data.settings;
    const s = data.settings;
    const box = $('#settingsFields');
    box.innerHTML =
      SETTING_FIELDS.map(([key, label]) => {
        const val = s[key] ?? '';
        const type = key === 'deliveryFee' || key === 'freeDeliveryOver' ? 'number' : 'text';
        const full = ['announcement', 'address', 'deliveryNote', 'paymentNote', 'hours'].includes(key) ? ' full' : '';
        return `<div class="field${full}"><label for="st-${key}">${label}</label><input class="input" id="st-${key}" name="${key}" type="${type}" value="${esc(val)}" /></div>`;
      }).join('') +
      `<div class="field full"><label>About / story</label><textarea class="textarea" name="aboutStory">${esc(s.aboutStory || '')}</textarea></div>
       <div class="field full"><label>Mission</label><textarea class="textarea" name="mission">${esc(s.mission || '')}</textarea></div>
       <div class="field full"><label>Vision</label><textarea class="textarea" name="vision">${esc(s.vision || '')}</textarea></div>
       <div class="field"><label>Facebook URL</label><input class="input" name="socials.facebook" value="${esc(s.socials?.facebook || '')}" /></div>
       <div class="field"><label>Instagram URL</label><input class="input" name="socials.instagram" value="${esc(s.socials?.instagram || '')}" /></div>
       <div class="field"><label>TikTok URL</label><input class="input" name="socials.tiktok" value="${esc(s.socials?.tiktok || '')}" /></div>
       <div class="field"><label>YouTube URL</label><input class="input" name="socials.youtube" value="${esc(s.socials?.youtube || '')}" /></div>`;
  }

  async function saveSettings(e) {
    e.preventDefault();
    const form = e.target;
    const payload = {};
    SETTING_FIELDS.forEach(([key]) => {
      const el = form.elements[key];
      if (el) payload[key] = el.value;
    });
    payload.aboutStory = form.elements.aboutStory.value;
    payload.mission = form.elements.mission.value;
    payload.vision = form.elements.vision.value;
    payload.socials = {
      facebook: form.elements['socials.facebook'].value,
      instagram: form.elements['socials.instagram'].value,
      tiktok: form.elements['socials.tiktok'].value,
      youtube: form.elements['socials.youtube'].value,
    };
    try {
      await api('/api/admin/settings', { method: 'POST', body: JSON.stringify(payload) });
      toast('Settings saved');
    } catch (err) {
      toast(err.message);
    }
  }

  /* ---------------- navigation ---------------- */
  function showView(view) {
    $$('[data-panel]').forEach((p) => (p.hidden = p.dataset.panel !== view));
    $$('.admin-nav-link[data-view]').forEach((a) => a.classList.toggle('active', a.dataset.view === view));
    const titles = { overview: 'Overview', products: 'Products', orders: 'Orders', customers: 'Customers', messages: 'Messages', settings: 'Store settings' };
    $('#viewTitle').textContent = titles[view] || 'Overview';
    if (view === 'overview') loadStats();
    if (view === 'products') loadProducts();
    if (view === 'orders') loadOrders();
    if (view === 'customers') loadCustomers();
    if (view === 'messages') loadMessages();
    if (view === 'settings') loadSettings();
    window.scrollTo({ top: 0 });
  }

  /* ---------------- init ---------------- */
  function init() {
    $$('.admin-nav-link[data-view]').forEach((a) =>
      a.addEventListener('click', (e) => {
        e.preventDefault();
        location.hash = a.dataset.view;
        showView(a.dataset.view);
      }),
    );
    $$('[data-goto]').forEach((a) =>
      a.addEventListener('click', (e) => {
        e.preventDefault();
        showView(a.dataset.goto);
      }),
    );
    $('#adminLogout')?.addEventListener('click', (e) => {
      e.preventDefault();
      window.location.href = '/admin/logout';
    });

    $('#productSearch')?.addEventListener('input', renderProducts);
    $('#addProductBtn')?.addEventListener('click', () => openProductModal());
    $('#productForm')?.addEventListener('submit', saveProduct);
    $$('[data-close-admin-modal]').forEach((b) => b.addEventListener('click', closeProductModal));
    $('#pmImageFile')?.addEventListener('change', (e) => uploadImage(e.target.files[0]));

    document.addEventListener('click', (e) => {
      const edit = e.target.closest('[data-edit-product]');
      if (edit) return openProductModal(edit.dataset.editProduct);
      const del = e.target.closest('[data-del-product]');
      if (del) return deleteProduct(del.dataset.delProduct);
    });

    $('#ordersTable')?.addEventListener('change', (e) => {
      const s = e.target.closest('[data-order-status]');
      if (s) return updateOrder(s.dataset.orderStatus, { status: s.value });
      const p = e.target.closest('[data-order-payment]');
      if (p) return updateOrder(p.dataset.orderPayment, { paymentStatus: p.value });
    });

    $$('[data-order-filter]').forEach((b) =>
      b.addEventListener('click', () => {
        $$('[data-order-filter]').forEach((x) => x.classList.toggle('active', x === b));
        state.orderFilter = b.dataset.orderFilter;
        renderOrders();
      }),
    );

    $('#settingsForm')?.addEventListener('submit', saveSettings);

    const view = (location.hash || '#overview').slice(1);
    showView(['overview', 'products', 'orders', 'customers', 'messages', 'settings'].includes(view) ? view : 'overview');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
