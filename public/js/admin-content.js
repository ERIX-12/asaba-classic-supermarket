/* Asaba Classic Supermarket — admin promotions, reviews, team and store settings. */
(() => {
  'use strict';
  const A = window.Admin;
  if (!A) return;
  const { $, $$, money, esc, dateFmt, titleCase, toast, api, state, openModal, closeModal } = A;

  /* ------------------------------ promotions ------------------------------ */

  async function promotionsView() {
    const data = await api('/api/admin/discounts');
    state.discounts = data.discounts;
    $('#promotionsTable').innerHTML = state.discounts.length
      ? `<div style="overflow-x:auto"><table class="admin-table"><thead><tr><th>Code</th><th>Discount</th><th>Min. spend</th><th>Expires</th><th>Status</th><th>Actions</th></tr></thead><tbody>${state.discounts
          .map((d) => {
            const expired = d.expiresAt && new Date(d.expiresAt).getTime() < Date.now();
            return `<tr>
              <td><strong style="letter-spacing:0.05em">${esc(d.code)}</strong><div style="color:var(--grey);font-size:0.76rem">${esc(d.label || '')}</div></td>
              <td>${d.type === 'percent' ? `${d.value}%` : money(d.value)}</td>
              <td>${d.minSpend ? money(d.minSpend) : '—'}</td>
              <td>${d.expiresAt ? new Date(d.expiresAt).toLocaleDateString('en-GB') : 'No expiry'}</td>
              <td>${expired ? '<span class="badge out">Expired</span>' : d.active ? '<span class="badge delivered">Active</span>' : '<span class="badge pending">Paused</span>'}</td>
              <td><div style="display:flex;gap:6px;flex-wrap:wrap">
                <button class="btn btn-ghost btn-sm" data-edit-promo="${esc(d.id)}">Edit</button>
                <button class="btn btn-ghost btn-sm" data-toggle-promo="${esc(d.id)}">${d.active ? 'Pause' : 'Activate'}</button>
                <button class="btn btn-ghost btn-sm" data-del-promo="${esc(d.id)}" style="color:var(--danger)">Delete</button>
              </div></td>
            </tr>`;
          })
          .join('')}</tbody></table></div>`
      : '<p style="color:var(--grey)">No promotions yet. Create a promo code to run a campaign.</p>';

    if (!$('#promotionsTable').dataset.bound) {
      $('#promotionsTable').dataset.bound = '1';
      $('#addPromotionBtn').addEventListener('click', () => openPromotion());
      $('#promotionForm').addEventListener('submit', savePromotion);
      $('#promotionsTable').addEventListener('click', async (e) => {
        const edit = e.target.closest('[data-edit-promo]');
        if (edit) return openPromotion(edit.dataset.editPromo);
        const del = e.target.closest('[data-del-promo]');
        if (del) {
          const d = state.discounts.find((x) => x.id === del.dataset.delPromo);
          if (!confirm(`Delete promo code ${d ? d.code : ''}?`)) return;
          try {
            await api(`/api/admin/discounts/${del.dataset.delPromo}`, { method: 'DELETE' });
            toast('Promotion deleted');
            await promotionsView();
          } catch (err) {
            toast(err.message);
          }
          return;
        }
        const toggle = e.target.closest('[data-toggle-promo]');
        if (toggle) {
          const d = state.discounts.find((x) => x.id === toggle.dataset.togglePromo);
          try {
            await api(`/api/admin/discounts/${toggle.dataset.togglePromo}`, {
              method: 'PATCH',
              body: JSON.stringify({ active: !d.active }),
            });
            toast(d.active ? 'Promotion paused' : 'Promotion activated');
            await promotionsView();
          } catch (err) {
            toast(err.message);
          }
        }
      });
    }
  }

  function openPromotion(id) {
    const form = $('#promotionForm');
    form.reset();
    form.elements.id.value = id || '';
    form.elements.active.checked = true;
    $('#promotionModalTitle').textContent = id ? 'Edit promotion' : 'Add promotion';
    form.elements.code.readOnly = !!id;
    if (id) {
      const d = state.discounts.find((x) => x.id === id);
      if (d) {
        form.elements.code.value = d.code;
        form.elements.type.value = d.type;
        form.elements.value.value = d.value;
        form.elements.minSpend.value = d.minSpend || '';
        form.elements.label.value = d.label || '';
        form.elements.expiresAt.value = d.expiresAt ? String(d.expiresAt).slice(0, 10) : '';
        form.elements.active.checked = !!d.active;
      }
    }
    openModal('promotionModal');
  }

  async function savePromotion(e) {
    e.preventDefault();
    const f = e.target.elements;
    const id = f.id.value;
    const payload = {
      code: f.code.value,
      type: f.type.value,
      value: Number(f.value.value),
      minSpend: Number(f.minSpend.value || 0),
      label: f.label.value,
      expiresAt: f.expiresAt.value || null,
      active: f.active.checked,
    };
    try {
      if (id) await api(`/api/admin/discounts/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      else await api('/api/admin/discounts', { method: 'POST', body: JSON.stringify(payload) });
      toast(id ? 'Promotion updated' : 'Promotion created');
      closeModal('promotionModal');
      await promotionsView();
    } catch (err) {
      toast(err.message);
    }
  }

  /* ------------------------------ reviews ------------------------------ */

  async function reviewsView() {
    const data = await api('/api/admin/reviews');
    state.reviews = data.reviews;
    const filter = state.reviewFilter;
    const list = state.reviews.filter((r) => filter === 'all' || (filter === 'pending' ? !r.approved : r.approved));
    $('#reviewsTable').innerHTML = list.length
      ? list
          .map(
            (r) => `<div class="why-item" style="margin-bottom:12px">
              <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center">
                <div><strong>${esc(r.productName)}</strong><div style="color:var(--grey);font-size:0.8rem">${esc(r.name)} · ${r.rating}/5 ${r.verified ? '<span class="badge delivered">Verified purchase</span>' : '<span class="badge pending">Unverified</span>'}</div></div>
                <span style="color:var(--grey);font-size:0.78rem">${dateFmt(r.date)}</span>
              </div>
              <p style="margin:8px 0">${esc(r.text)}</p>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                ${r.approved ? `<button class="btn btn-ghost btn-sm" data-review-unapprove="${esc(r.id)}">Unpublish</button>` : `<button class="btn btn-primary btn-sm" data-review-approve="${esc(r.id)}">Approve &amp; publish</button>`}
                <button class="btn btn-ghost btn-sm" data-review-delete="${esc(r.id)}" style="color:var(--danger)">Delete</button>
              </div>
            </div>`,
          )
          .join('')
      : '<p style="color:var(--grey)">No reviews in this view.</p>';

    const filters = $('#reviewFilters');
    if (!filters.dataset.bound) {
      filters.dataset.bound = '1';
      $$('[data-review-filter]', filters).forEach((b) =>
        b.addEventListener('click', () => {
          $$('[data-review-filter]', filters).forEach((x) => x.classList.toggle('active', x === b));
          state.reviewFilter = b.dataset.reviewFilter;
          reviewsView();
        }),
      );
      $('#reviewsTable').addEventListener('click', async (e) => {
        const approve = e.target.closest('[data-review-approve]');
        const unapprove = e.target.closest('[data-review-unapprove]');
        const del = e.target.closest('[data-review-delete]');
        try {
          if (approve) await api(`/api/admin/reviews/${approve.dataset.reviewApprove}`, { method: 'PATCH', body: JSON.stringify({ approved: true }) });
          else if (unapprove) await api(`/api/admin/reviews/${unapprove.dataset.reviewUnapprove}`, { method: 'PATCH', body: JSON.stringify({ approved: false }) });
          else if (del) {
            if (!confirm('Delete this review?')) return;
            await api(`/api/admin/reviews/${del.dataset.reviewDelete}`, { method: 'DELETE' });
          } else return;
          toast('Reviews updated');
          await reviewsView();
        } catch (err) {
          toast(err.message);
        }
      });
    }
  }

  /* ------------------------------ team ------------------------------ */

  async function teamView() {
    const data = await api('/api/admin/staff');
    state.staff = data.staff;
    const roles = ['super_admin', 'store_manager', 'inventory_manager', 'order_manager', 'customer_support'];
    $('#staffTable').innerHTML = `<div style="overflow-x:auto"><table class="admin-table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Added</th><th>Actions</th></tr></thead><tbody>${state.staff
      .map(
        (s) => `<tr>
          <td><strong>${esc(s.name)}</strong></td>
          <td>${esc(s.email)}</td>
          <td><select class="select" data-staff-role="${esc(s.id)}" style="padding:6px 10px;font-size:0.8rem" aria-label="Role">${roles
            .map((r) => `<option value="${r}" ${s.role === r ? 'selected' : ''}>${titleCase(r)}</option>`)
            .join('')}</select></td>
          <td>${dateFmt(s.createdAt)}</td>
          <td><div style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="btn btn-ghost btn-sm" data-staff-password="${esc(s.id)}">Reset password</button>
            <button class="btn btn-ghost btn-sm" data-staff-delete="${esc(s.id)}" style="color:var(--danger)">Remove</button>
          </div></td>
        </tr>`,
      )
      .join('')}</tbody></table></div>`;

    if (!$('#staffTable').dataset.bound) {
      $('#staffTable').dataset.bound = '1';
      $('#addStaffBtn').addEventListener('click', () => {
        $('#staffForm').reset();
        openModal('staffModal');
      });
      $('#staffForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = e.target.elements;
        try {
          await api('/api/admin/staff', {
            method: 'POST',
            body: JSON.stringify({ name: f.name.value, email: f.email.value, role: f.role.value, password: f.password.value }),
          });
          toast('Staff account created');
          closeModal('staffModal');
          await teamView();
        } catch (err) {
          toast(err.message);
        }
      });
      $('#staffTable').addEventListener('change', async (e) => {
        const sel = e.target.closest('[data-staff-role]');
        if (!sel) return;
        try {
          await api(`/api/admin/staff/${sel.dataset.staffRole}`, { method: 'PATCH', body: JSON.stringify({ role: sel.value }) });
          toast('Role updated');
        } catch (err) {
          toast(err.message);
          await teamView();
        }
      });
      $('#staffTable').addEventListener('click', async (e) => {
        const del = e.target.closest('[data-staff-delete]');
        const pwd = e.target.closest('[data-staff-password]');
        if (del) {
          if (!confirm('Remove this staff account?')) return;
          try {
            await api(`/api/admin/staff/${del.dataset.staffDelete}`, { method: 'DELETE' });
            toast('Staff account removed');
            await teamView();
          } catch (err) {
            toast(err.message);
          }
        }
        if (pwd) {
          const next = window.prompt('Enter a new password (at least 10 characters)');
          if (!next) return;
          try {
            await api(`/api/admin/staff/${pwd.dataset.staffPassword}`, { method: 'PATCH', body: JSON.stringify({ password: next }) });
            toast('Password updated');
          } catch (err) {
            toast(err.message);
          }
        }
      });
    }
  }

  /* ------------------------------ settings ------------------------------ */

  const SETTING_FIELDS = [
    ['businessName', 'Business name'], ['tagline', 'Tagline'], ['phone', 'Phone (display)'], ['phoneIntl', 'Phone (international)'],
    ['whatsapp', 'WhatsApp (digits only)'], ['email', 'Email'], ['hours', 'Opening hours'], ['town', 'Town'], ['country', 'Country'],
    ['landmark', 'Landmark'], ['address', 'Full address'], ['mapQuery', 'Google Maps search query'], ['mapLat', 'Latitude (optional)'],
    ['mapLng', 'Longitude (optional)'], ['placeId', 'Google Place ID (optional)'], ['deliveryFee', 'Delivery fee (UGX)'],
    ['freeDeliveryOver', 'Free delivery over (UGX)'], ['lowStockThreshold', 'Low stock alert at'],
    ['rating', 'Google rating shown on the site (0 hides it)'], ['reviewCount', 'Google review count (0 hides it)'],
    ['announcement', 'Announcement bar'],
    ['deliveryNote', 'Delivery note'], ['paymentNote', 'Payment note'],
  ];
  const BANNER_FIELDS = [
    ['tag', 'Banner tag'], ['title', 'Banner headline'], ['text', 'Banner text'], ['ctaLabel', 'Banner button label'],
    ['ctaHref', 'Banner button link'], ['image', 'Banner image'],
  ];

  async function settingsView() {
    const data = await api('/api/admin/settings');
    const s = data.settings;
    state.settings = s;
    const box = $('#settingsFields');
    box.innerHTML =
      SETTING_FIELDS.map(([key, label]) => {
        const val = s[key] ?? '';
        const type = ['deliveryFee', 'freeDeliveryOver', 'lowStockThreshold'].includes(key) ? 'number' : 'text';
        const full = ['announcement', 'address', 'deliveryNote', 'paymentNote', 'hours', 'tagline', 'mapQuery'].includes(key) ? ' full' : '';
        return `<div class="field${full}"><label for="st-${key}">${esc(label)}</label><input class="input" id="st-${key}" name="${key}" type="${type}" value="${esc(val)}" /></div>`;
      }).join('') +
      `<div class="field full" style="grid-column:1/-1"><h3 style="font-size:1rem">Homepage promotional banner</h3></div>` +
      BANNER_FIELDS.map(([key, label]) => {
        const val = (s.promoBanner || {})[key] || '';
        const full = ['title', 'text', 'ctaHref', 'image'].includes(key) ? ' full' : '';
        return `<div class="field${full}"><label for="pb-${key}">${esc(label)}</label><input class="input" id="pb-${key}" name="promoBanner.${key}" value="${esc(val)}" /></div>`;
      }).join('') +
      `<div class="field full"><label for="st-about">About / story</label><textarea class="textarea" id="st-about" name="aboutStory">${esc(s.aboutStory || '')}</textarea></div>
       <div class="field full"><label for="st-mission">Mission</label><textarea class="textarea" id="st-mission" name="mission">${esc(s.mission || '')}</textarea></div>
       <div class="field full"><label for="st-vision">Vision</label><textarea class="textarea" id="st-vision" name="vision">${esc(s.vision || '')}</textarea></div>
       <div class="field"><label for="st-fb">Facebook URL</label><input class="input" id="st-fb" name="socials.facebook" value="${esc(s.socials?.facebook || '')}" /></div>
       <div class="field"><label for="st-ig">Instagram URL</label><input class="input" id="st-ig" name="socials.instagram" value="${esc(s.socials?.instagram || '')}" /></div>
       <div class="field"><label for="st-tt">TikTok URL</label><input class="input" id="st-tt" name="socials.tiktok" value="${esc(s.socials?.tiktok || '')}" /></div>
       <div class="field"><label for="st-yt">YouTube URL</label><input class="input" id="st-yt" name="socials.youtube" value="${esc(s.socials?.youtube || '')}" /></div>
       <div class="field full"><label><input type="checkbox" id="st-mapVerified" name="mapVerified" ${s.mapVerified ? 'checked' : ''} /> Store location verified by management</label></div>`;

    const form = $('#settingsForm');
    if (!form.dataset.bound) {
      form.dataset.bound = '1';
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const f = form.elements;
        const payload = {};
        SETTING_FIELDS.forEach(([key]) => {
          if (f[key]) payload[key] = f[key].value;
        });
        payload.aboutStory = f.aboutStory.value;
        payload.mission = f.mission.value;
        payload.vision = f.vision.value;
        payload.mapVerified = f.mapVerified.checked;
        payload.socials = {
          facebook: f['socials.facebook'].value,
          instagram: f['socials.instagram'].value,
          tiktok: f['socials.tiktok'].value,
          youtube: f['socials.youtube'].value,
        };
        payload.promoBanner = {};
        BANNER_FIELDS.forEach(([key]) => {
          payload.promoBanner[key] = f['promoBanner.' + key].value;
        });
        try {
          await api('/api/admin/settings', { method: 'POST', body: JSON.stringify(payload) });
          toast('Settings saved');
        } catch (err) {
          toast(err.message);
        }
      });
    }
  }

  A.views.promotions = promotionsView;
  A.views.reviews = reviewsView;
  A.views.team = teamView;
  A.views.settings = settingsView;
})();
