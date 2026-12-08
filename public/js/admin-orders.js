/* Asaba Classic Supermarket — admin orders, customers and messages. */
(() => {
  'use strict';
  const A = window.Admin;
  if (!A) return;
  const { $, $$, money, esc, dateFmt, titleCase, toast, api, state, openModal, reload } = A;

  const STATUSES = ['pending', 'confirmed', 'processing', 'ready_for_pickup', 'out_for_delivery', 'delivered', 'cancelled'];
  const PAYMENTS = ['pending', 'paid', 'failed', 'refunded'];

  /* ------------------------------ orders ------------------------------ */

  async function loadOrders() {
    const data = await api('/api/admin/orders');
    state.orders = data.orders;
  }

  function renderOrders() {
    const filter = state.orderFilter;
    const list = state.orders.filter(
      (o) =>
        filter === 'all' ||
        o.status === filter ||
        (filter === 'processing' && ['confirmed', 'processing', 'ready_for_pickup', 'out_for_delivery'].includes(o.status)),
    );
    $('#ordersTable').innerHTML = list.length
      ? `<div style="overflow-x:auto"><table class="admin-table"><thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th><th>Payment status</th></tr></thead><tbody>${list
          .map(
            (o) => `<tr>
              <td><button class="link-arrow" data-order-open="${esc(o.id)}" style="background:none;border:0;padding:0"><strong>${esc(o.number)}</strong></button><div style="color:var(--grey);font-size:0.74rem">${dateFmt(o.createdAt)}</div></td>
              <td>${esc(o.customer.name)}<div style="color:var(--grey);font-size:0.74rem">${esc(o.customer.phone)}</div></td>
              <td>${o.items.reduce((s, i) => s + i.qty, 0)}</td>
              <td>${money(o.total)}</td>
              <td>${esc(o.paymentLabel)}<div style="color:var(--grey);font-size:0.72rem">${esc(o.fulfilment)}</div></td>
              <td><select class="select" data-order-status="${esc(o.id)}" style="padding:6px 10px;font-size:0.8rem" aria-label="Order status">${STATUSES.map(
                (s) => `<option value="${s}" ${o.status === s ? 'selected' : ''}>${titleCase(s)}</option>`,
              ).join('')}</select></td>
              <td><select class="select" data-order-payment="${esc(o.id)}" style="padding:6px 10px;font-size:0.8rem" aria-label="Payment status">${PAYMENTS.map(
                (s) => `<option value="${s}" ${o.paymentStatus === s ? 'selected' : ''}>${titleCase(s)}</option>`,
              ).join('')}</select></td>
            </tr>`,
          )
          .join('')}</tbody></table></div>`
      : '<p style="color:var(--grey)">No orders in this view.</p>';
  }

  async function updateOrder(id, patch) {
    try {
      await api(`/api/admin/orders/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
      toast('Order updated');
      await loadOrders();
      renderOrders();
    } catch (err) {
      toast(err.message);
      await loadOrders();
      renderOrders();
    }
  }

  async function openOrder(id) {
    try {
      const data = await api(`/api/admin/orders/${id}`);
      const o = data.order;
      const history = (o.statusHistory || []).map(
        (h) => `<li><strong>${titleCase(h.status)}</strong> <span style="color:var(--grey)">${dateFmt(h.at)} · ${esc(h.by || 'system')}</span></li>`,
      );
      $('#orderDetail').innerHTML = `
        <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center;margin-bottom:16px">
          <div><strong style="font-size:1.1rem">${esc(o.number)}</strong><div style="color:var(--grey);font-size:0.8rem">${dateFmt(o.createdAt)}</div></div>
          <span class="badge ${esc(o.status)}">${titleCase(o.status)}</span>
        </div>
        <div class="pdp-meta" style="margin:0 0 16px">
          <div><span>Customer</span><span>${esc(o.customer.name)}</span></div>
          <div><span>Phone</span><span>${esc(o.customer.phone)}</span></div>
          <div><span>Email</span><span>${esc(o.customer.email || '—')}</span></div>
          <div><span>Fulfilment</span><span>${o.fulfilment === 'pickup' ? 'In-store pickup' : 'Home delivery'}</span></div>
          ${o.fulfilment === 'delivery' ? `<div><span>Address</span><span>${esc(o.address)}</span></div>` : ''}
          <div><span>Payment</span><span>${esc(o.paymentLabel)} · ${titleCase(o.paymentStatus)}</span></div>
          ${o.notes ? `<div><span>Customer notes</span><span>${esc(o.notes)}</span></div>` : ''}
        </div>
        <h3 style="font-size:1rem;margin-bottom:8px">Items</h3>
        ${o.items
          .map(
            (it) => `<div class="summary-line"><span>${esc(it.name)} × ${it.qty}</span><strong>${money(it.price * it.qty)}</strong></div>`,
          )
          .join('')}
        <div class="summary-line"><span>Subtotal</span><strong>${money(o.subtotal)}</strong></div>
        ${o.deliveryFee ? `<div class="summary-line"><span>Delivery</span><strong>${money(o.deliveryFee)}</strong></div>` : ''}
        ${o.discount ? `<div class="summary-line"><span>Discount ${esc(o.discountCode || '')}</span><strong>−${money(o.discount)}</strong></div>` : ''}
        <div class="summary-total"><span>Total</span><span>${money(o.total)}</span></div>
        <h3 style="font-size:1rem;margin:18px 0 8px">Status history</h3>
        <ol class="status-history">${history.join('') || '<li>No history recorded.</li>'}</ol>
        <h3 style="font-size:1rem;margin:18px 0 8px">Delivery &amp; internal notes</h3>
        <div class="form-grid">
          <div class="field"><label for="od-assigned">Assigned to</label><input class="input" id="od-assigned" value="${esc(o.assignedTo || '')}" placeholder="Rider or staff member" maxlength="80" /></div>
          <div class="field full"><label for="od-notes">Internal notes</label><input class="input" id="od-notes" value="${esc(o.adminNotes || '')}" placeholder="Visible to staff only" maxlength="500" /></div>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px">
          <button class="btn btn-primary btn-sm" data-save-order="${esc(o.id)}">Save order</button>
          <a class="btn btn-ghost btn-sm" href="/admin/invoice/${encodeURIComponent(o.number)}" target="_blank" rel="noopener">Print invoice</a>
          <a class="btn btn-ghost btn-sm" href="/track?order=${encodeURIComponent(o.number)}" target="_blank" rel="noopener">Customer tracking view</a>
        </div>`;
      openModal('orderModal');
    } catch (err) {
      toast(err.message);
    }
  }

  async function ordersView() {
    await loadOrders();
    renderOrders();
    const filters = $('#orderFilters');
    if (!filters.dataset.bound) {
      filters.dataset.bound = '1';
      $$('[data-order-filter]', filters).forEach((b) =>
        b.addEventListener('click', () => {
          $$('[data-order-filter]', filters).forEach((x) => x.classList.toggle('active', x === b));
          state.orderFilter = b.dataset.orderFilter;
          renderOrders();
        }),
      );
      $('#ordersTable').addEventListener('change', (e) => {
        const s = e.target.closest('[data-order-status]');
        if (s) return updateOrder(s.dataset.orderStatus, { status: s.value });
        const p = e.target.closest('[data-order-payment]');
        if (p) return updateOrder(p.dataset.orderPayment, { paymentStatus: p.value });
      });
      $('#orderDetail').addEventListener('click', async (e) => {
        const save = e.target.closest('[data-save-order]');
        if (!save) return;
        try {
          await api(`/api/admin/orders/${save.dataset.saveOrder}`, {
            method: 'PATCH',
            body: JSON.stringify({
              assignedTo: $('#od-assigned').value,
              adminNotes: $('#od-notes').value,
            }),
          });
          toast('Order saved');
          await loadOrders();
          renderOrders();
        } catch (err) {
          toast(err.message);
        }
      });
    }
  }

  /* ------------------------------ customers ------------------------------ */

  async function customersView() {
    const data = await api('/api/admin/customers');
    state.customers = data.customers;
    const render = () => {
      const q = ($('#customerSearch')?.value || '').toLowerCase().trim();
      const list = state.customers.filter(
        (c) => !q || c.name.toLowerCase().includes(q) || c.email.toLowerCase().includes(q) || (c.phone || '').includes(q),
      );
      $('#customersTable').innerHTML = list.length
        ? `<div style="overflow-x:auto"><table class="admin-table"><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Orders</th><th>Spend</th><th>Last order</th><th>Joined</th></tr></thead><tbody>${list
            .map(
              (c) => `<tr><td><strong>${esc(c.name)}</strong></td><td>${esc(c.email)}</td><td>${esc(c.phone || '—')}</td><td>${c.orders}</td><td>${money(c.spend)}</td><td>${c.lastOrder ? dateFmt(c.lastOrder) : '—'}</td><td>${dateFmt(c.createdAt)}</td></tr>`,
            )
            .join('')}</tbody></table></div>`
        : '<p style="color:var(--grey)">No registered customers match. Guest orders still appear under Orders.</p>';
    };
    render();
    if (!$('#customerSearch').dataset.bound) {
      $('#customerSearch').dataset.bound = '1';
      $('#customerSearch').addEventListener('input', render);
    }

    const resets = await api('/api/admin/reset-requests');
    $('#resetRequests').innerHTML = resets.requests.length
      ? `<div style="overflow-x:auto"><table class="admin-table"><thead><tr><th>Customer</th><th>Requested link expires</th><th>Share reset link</th></tr></thead><tbody>${resets.requests
          .map(
            (r) => `<tr><td><strong>${esc(r.name)}</strong><div style="color:var(--grey);font-size:0.76rem">${esc(r.email)}</div></td><td>${dateFmt(r.expires)}</td><td><button class="btn btn-ghost btn-sm" data-copy-reset="${esc(r.token)}">Copy link</button></td></tr>`,
          )
          .join('')}</tbody></table></div>
        <p class="summary-note">Send the link to the customer by phone or WhatsApp. Email delivery needs a mail provider to be configured.</p>`
      : '<p style="color:var(--grey)">No pending password reset requests.</p>';
  }

  /* ------------------------------ messages ------------------------------ */

  async function messagesView() {
    const data = await api('/api/admin/messages');
    state.messages = data.messages;
    $('#messagesList').innerHTML = data.messages.length
      ? data.messages
          .map(
            (m) => `<div class="why-item" style="margin-bottom:12px;${m.read ? '' : 'border-color:var(--gold)'}">
              <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap">
                <div><strong>${esc(m.name)}</strong> · <a href="tel:${esc(m.phone)}" style="color:var(--emerald)">${esc(m.phone)}</a>${m.read ? '' : ' <span class="badge pending">New</span>'}</div>
                <span style="color:var(--grey);font-size:0.78rem">${dateFmt(m.at)}</span>
              </div>
              <div style="margin:6px 0;font-size:0.8rem;color:var(--emerald);font-weight:700;text-transform:uppercase;letter-spacing:0.08em">${esc(m.subject)}</div>
              <p style="margin:0">${esc(m.message)}</p>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
                ${m.email ? `<a href="mailto:${esc(m.email)}" class="btn btn-ghost btn-sm">Reply by email</a>` : ''}
                ${m.read ? '' : `<button class="btn btn-ghost btn-sm" data-mark-read="${esc(m.id)}">Mark as read</button>`}
              </div>
            </div>`,
          )
          .join('')
      : '<p style="color:var(--grey)">No messages yet.</p>';

    if (!$('#messagesList').dataset.bound) {
      $('#messagesList').dataset.bound = '1';
      $('#messagesList').addEventListener('click', async (e) => {
        const b = e.target.closest('[data-mark-read]');
        if (!b) return;
        try {
          await api(`/api/admin/messages/${b.dataset.markRead}`, { method: 'PATCH', body: JSON.stringify({ read: true }) });
          await messagesView();
        } catch (err) {
          toast(err.message);
        }
      });
      document.addEventListener('click', async (e) => {
        const copy = e.target.closest('[data-copy-reset]');
        if (!copy) return;
        const link = `${location.origin}/reset?token=${copy.dataset.copyReset}`;
        try {
          await navigator.clipboard.writeText(link);
          toast('Reset link copied');
        } catch {
          window.prompt('Copy this reset link', link);
        }
      });
    }
  }

  A.views.orders = ordersView;
  A.views.customers = customersView;
  A.views.messages = messagesView;
  A.hooks.openOrder = openOrder;
})();
