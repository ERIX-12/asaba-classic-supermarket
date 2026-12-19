/* Asaba Classic Supermarket — admin console core.
   Shared helpers, view router and overview. Feature views register themselves
   from admin-catalog.js, admin-orders.js and admin-content.js. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const money = (n) => 'UGX ' + Number(n || 0).toLocaleString('en-UG', { maximumFractionDigits: 0 });
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dateFmt = (d) => (d ? new Date(d).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
  const titleCase = (s) => String(s || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const me = window.__ADMIN || { permissions: [] };
  const can = (permission) => me.permissions.includes('*') || me.permissions.includes(permission);

  const state = {
    products: [],
    categories: [],
    orders: [],
    customers: [],
    messages: [],
    settings: null,
    orderFilter: 'all',
    reviewFilter: 'pending',
    range: 7,
  };

  const views = {};
  const hooks = {};
  let current = 'overview';

  function toast(msg) {
    const wrap = $('#toastWrap');
    if (!wrap) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6L9 17l-5-5"/></svg><span></span>';
    el.querySelector('span').textContent = msg;
    wrap.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => {
      el.classList.remove('show');
      setTimeout(() => el.remove(), 300);
    }, 2800);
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

  function openModal(id) {
    $('#' + id)?.classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  function closeModal(id) {
    const el = id ? $('#' + id) : null;
    if (el) el.classList.remove('open');
    if (!$$('.admin-modal.open').length) document.body.style.overflow = '';
  }
  function closeAllModals() {
    $$('.admin-modal.open').forEach((m) => m.classList.remove('open'));
    document.body.style.overflow = '';
  }

  /* ---------------- overview ---------------- */
  async function renderOverview() {
    const s = await api(`/api/admin/stats?days=${state.range}`);
    const cards = [
      ['Order value', money(s.revenue), `${s.orders} orders placed`],
      ['Payments confirmed', money(s.paidRevenue), 'recorded by staff or gateway'],
      ['Orders', s.orders, `${s.pending} awaiting confirmation`],
      ['Customers', s.customers, 'registered accounts'],
      ['Products', s.products, `${s.lowStock} low or out of stock`],
      ['Inbox', s.unreadMessages, 'unread messages'],
    ];
    if (can('reviews')) cards.push(['Reviews', s.pendingReviews, 'awaiting approval']);
    $('#statGrid').innerHTML = cards
      .map(([label, value, hint]) => `<div class="stat-card"><div class="label">${esc(label)}</div><div class="value">${esc(String(value))}</div><div class="hint">${esc(hint)}</div></div>`)
      .join('');

    const max = Math.max(1, ...s.days.map((d) => d.total));
    $('#salesChart').innerHTML = s.days
      .map(
        (d) =>
          `<div class="bar" style="height:${Math.max(3, Math.round((d.total / max) * 100))}%" title="${esc(d.label)}: ${money(d.total)} from ${d.orders} order(s)"><span>${esc(d.label)}</span></div>`,
      )
      .join('');

    $('#recentOrders').innerHTML = s.recentOrders.length
      ? `<div style="overflow-x:auto"><table class="admin-table"><thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Total</th><th>Status</th></tr></thead><tbody>${s.recentOrders
          .map(
            (o) =>
              `<tr><td><button class="link-arrow" data-order-open="${esc(o.id)}" style="background:none;border:0;padding:0">${esc(o.number)}</button></td><td>${esc(o.name)}</td><td>${dateFmt(o.createdAt)}</td><td>${money(o.total)}</td><td><span class="badge ${esc(o.status)}">${titleCase(o.status)}</span></td></tr>`,
          )
          .join('')}</tbody></table></div>`
      : '<p style="color:var(--grey)">No orders yet. Orders placed on the storefront appear here.</p>';

    $('#lowStock').innerHTML = s.lowStockItems.length
      ? `<div style="overflow-x:auto"><table class="admin-table"><thead><tr><th>Product</th><th>Stock</th><th></th></tr></thead><tbody>${s.lowStockItems
          .map(
            (p) =>
              `<tr><td>${esc(p.name)}</td><td><span class="badge ${p.stock <= 0 ? 'out' : 'low'}">${p.stock <= 0 ? 'Out of stock' : p.stock + ' left'}</span></td><td>${can('inventory') ? `<button class="btn btn-ghost btn-sm" data-stock-adjust="${esc(p.id)}">Restock</button>` : ''}</td></tr>`,
          )
          .join('')}</tbody></table></div>`
      : '<p style="color:var(--grey)">All products are well stocked.</p>';
  }

  /* ---------------- router ---------------- */
  const TITLES = {
    overview: 'Overview',
    products: 'Products',
    categories: 'Categories',
    inventory: 'Inventory',
    orders: 'Orders',
    promotions: 'Promotions',
    customers: 'Customers',
    reviews: 'Reviews',
    messages: 'Messages',
    team: 'Team',
    settings: 'Store settings',
  };

  async function showView(view) {
    if (!views[view]) view = 'overview';
    current = view;
    $$('[data-panel]').forEach((p) => (p.hidden = p.dataset.panel !== view));
    $$('.admin-nav-link[data-view]').forEach((a) => a.classList.toggle('active', a.dataset.view === view));
    const title = $('#viewTitle');
    if (title) title.textContent = TITLES[view] || 'Overview';
    window.scrollTo({ top: 0 });
    try {
      await views[view]();
    } catch (err) {
      toast(err.message);
    }
  }

  function reload() {
    return showView(current);
  }

  /* ---------------- init ---------------- */
  function init() {
    $$('.admin-nav-link[data-view]').forEach((a) =>
      a.addEventListener('click', (e) => {
        e.preventDefault();
        if (location.hash !== '#' + a.dataset.view) location.hash = a.dataset.view;
        showView(a.dataset.view);
      }),
    );
    document.addEventListener('click', (e) => {
      const goto = e.target.closest('[data-goto]');
      if (goto) {
        e.preventDefault();
        showView(goto.dataset.goto);
        return;
      }
      if (e.target.closest('[data-close-admin-modal]')) closeAllModals();
      const orderOpen = e.target.closest('[data-order-open]');
      if (orderOpen && hooks.openOrder) hooks.openOrder(orderOpen.dataset.orderOpen);
      const stock = e.target.closest('[data-stock-adjust]');
      if (stock && hooks.openStock) hooks.openStock(stock.dataset.stockAdjust);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeAllModals();
    });

    $('#adminLogout')?.addEventListener('click', (e) => {
      e.preventDefault();
      window.location.href = '/admin/logout';
    });

    $$('[data-range]').forEach((b) =>
      b.addEventListener('click', () => {
        $$('[data-range]').forEach((x) => x.classList.toggle('active', x === b));
        state.range = Number(b.dataset.range);
        renderOverview().catch((err) => toast(err.message));
      }),
    );

    window.addEventListener('hashchange', () => {
      const view = (location.hash || '#overview').slice(1);
      if (view !== current) showView(view);
    });

    const view = (location.hash || '#overview').slice(1);
    showView(views[view] ? view : 'overview');
  }

  window.Admin = { $, $$, money, esc, dateFmt, titleCase, toast, api, state, views, hooks, can, openModal, closeModal, reload, showView };
  views.overview = renderOverview;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
