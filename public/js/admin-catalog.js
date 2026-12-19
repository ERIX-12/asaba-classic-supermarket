/* Asaba Classic Supermarket — admin catalogue: products, categories, inventory. */
(() => {
  'use strict';
  const A = window.Admin;
  if (!A) return;
  const { $, money, esc, dateFmt, toast, api, state, can, openModal, closeModal, reload } = A;

  async function uploadImage(file, targetInput) {
    if (!file) return;
    if (file.size > 5_000_000) return toast('Image must be under 5MB');
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const data = await api('/api/admin/upload', { method: 'POST', body: JSON.stringify({ dataUrl: reader.result }) });
        const input = document.querySelector(targetInput);
        if (input) input.value = data.url;
        toast('Image uploaded');
      } catch (err) {
        toast(err.message);
      }
    };
    reader.readAsDataURL(file);
  }

  /* ------------------------------ products ------------------------------ */

  async function loadProducts() {
    const data = await api('/api/admin/products');
    state.products = data.products;
    state.categories = data.categories;
    const sel = $('#pmCategory');
    if (sel) {
      sel.innerHTML = data.categories
        .filter((c) => c.active !== false)
        .map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`)
        .join('');
    }
  }

  function renderProducts() {
    const q = ($('#productSearch')?.value || '').toLowerCase().trim();
    const list = state.products.filter((p) => !q || p.name.toLowerCase().includes(q) || (p.brand || '').toLowerCase().includes(q));
    $('#productsTable').innerHTML = list.length
      ? `<div style="overflow-x:auto"><table class="admin-table"><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr></thead><tbody>${list
          .map(
            (p) => `<tr>
              <td><div style="display:flex;gap:10px;align-items:center"><img src="${esc(p.image)}" alt="" /><div><strong>${esc(p.name)}</strong><div style="color:var(--grey);font-size:0.76rem">${esc(p.brand)} · ${esc(p.sku || p.id)}</div></div></div></td>
              <td>${esc(p.categoryName)}</td>
              <td>${money(p.price)}${p.oldPrice ? `<div style="color:var(--grey);font-size:0.74rem;text-decoration:line-through">${money(p.oldPrice)}</div>` : ''}</td>
              <td><span class="badge ${p.stock <= 0 ? 'out' : p.stock <= 6 ? 'low' : 'delivered'}">${p.stock}</span></td>
              <td>${p.published ? '<span class="badge delivered">Published</span>' : '<span class="badge pending">Draft</span>'}</td>
              <td><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" data-edit-product="${esc(p.id)}">Edit</button><button class="btn btn-ghost btn-sm" data-del-product="${esc(p.id)}" style="color:var(--danger)">Delete</button></div></td>
            </tr>`,
          )
          .join('')}</tbody></table></div>`
      : '<p style="color:var(--grey)">No products match your search.</p>';
  }

  function openProductModal(id) {
    const form = $('#productForm');
    if (!form) return;
    form.reset();
    $('#productModalTitle').textContent = id ? 'Edit product' : 'Add product';
    form.elements.id.value = id || '';
    form.elements.published.checked = true;
    if (id) {
      const p = state.products.find((x) => x.id === id);
      if (p) {
        form.elements.name.value = p.name;
        form.elements.categoryId.value = p.categoryId;
        form.elements.brand.value = p.brand || '';
        form.elements.sku.value = p.sku || '';
        form.elements.price.value = p.price;
        form.elements.oldPrice.value = p.oldPrice || '';
        form.elements.stock.value = p.stock;
        form.elements.image.value = p.image;
        form.elements.description.value = p.description || '';
        form.elements.featured.checked = !!p.featured;
        form.elements.bestseller.checked = !!p.bestseller;
        form.elements.published.checked = !!p.published;
      }
    }
    openModal('productModal');
  }

  async function saveProduct(e) {
    e.preventDefault();
    const f = e.target.elements;
    const id = f.id.value;
    const payload = {
      name: f.name.value,
      categoryId: f.categoryId.value,
      brand: f.brand.value,
      sku: f.sku.value,
      price: Number(f.price.value),
      oldPrice: f.oldPrice.value ? Number(f.oldPrice.value) : null,
      stock: Number(f.stock.value),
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
      closeModal('productModal');
      await loadProducts();
      renderProducts();
    } catch (err) {
      toast(err.message);
    }
  }

  async function deleteProduct(id) {
    const p = state.products.find((x) => x.id === id);
    if (!confirm(`Delete “${p ? p.name : 'this product'}”? This cannot be undone.`)) return;
    try {
      await api(`/api/admin/products/${id}`, { method: 'DELETE' });
      toast('Product deleted');
      await loadProducts();
      renderProducts();
    } catch (err) {
      toast(err.message);
    }
  }

  async function productsView() {
    await loadProducts();
    renderProducts();
    if (!$('#productSearch').dataset.bound) {
      $('#productSearch').dataset.bound = '1';
      $('#productSearch').addEventListener('input', renderProducts);
      $('#addProductBtn')?.addEventListener('click', () => openProductModal());
      $('#productForm')?.addEventListener('submit', saveProduct);
      $('#pmImageFile')?.addEventListener('change', (e) => uploadImage(e.target.files[0], '#pm-image'));
      $('#productsTable').addEventListener('click', (e) => {
        const edit = e.target.closest('[data-edit-product]');
        if (edit) return openProductModal(edit.dataset.editProduct);
        const del = e.target.closest('[data-del-product]');
        if (del) return deleteProduct(del.dataset.delProduct);
      });
    }
  }

  /* ------------------------------ categories ------------------------------ */

  function renderCategories() {
    const list = state.categoryList || [];
    $('#categoriesTable').innerHTML = list.length
      ? `<div style="overflow-x:auto"><table class="admin-table"><thead><tr><th>Category</th><th>Slug</th><th>Products</th><th>Order</th><th>Status</th><th>Actions</th></tr></thead><tbody>${list
          .map(
            (c) => `<tr>
              <td><div style="display:flex;gap:10px;align-items:center"><img src="${esc(c.image)}" alt="" /><strong>${esc(c.name)}</strong></div></td>
              <td><code style="font-size:0.78rem">${esc(c.slug)}</code></td>
              <td>${c.productCount}</td>
              <td>${c.order || 0}</td>
              <td>${c.active === false ? '<span class="badge pending">Hidden</span>' : '<span class="badge delivered">Active</span>'}</td>
              <td><div style="display:flex;gap:6px;flex-wrap:wrap">
                <button class="btn btn-ghost btn-sm" data-edit-category="${esc(c.id)}">Edit</button>
                <button class="btn btn-ghost btn-sm" data-toggle-category="${esc(c.id)}">${c.active === false ? 'Show' : 'Hide'}</button>
                <button class="btn btn-ghost btn-sm" data-del-category="${esc(c.id)}" style="color:var(--danger)">Delete</button>
              </div></td>
            </tr>`,
          )
          .join('')}</tbody></table></div>`
      : '<p style="color:var(--grey)">No categories yet.</p>';
  }

  function openCategoryModal(id) {
    const form = $('#categoryForm');
    form.reset();
    $('#categoryModalTitle').textContent = id ? 'Edit category' : 'Add category';
    form.elements.id.value = id || '';
    form.elements.active.checked = true;
    if (id) {
      const c = (state.categoryList || []).find((x) => x.id === id);
      if (c) {
        form.elements.name.value = c.name;
        form.elements.blurb.value = c.blurb || '';
        form.elements.image.value = c.image || '';
        form.elements.order.value = c.order || 0;
        form.elements.active.checked = c.active !== false;
      }
    }
    openModal('categoryModal');
  }

  async function saveCategory(e) {
    e.preventDefault();
    const f = e.target.elements;
    const id = f.id.value;
    const payload = {
      name: f.name.value,
      blurb: f.blurb.value,
      image: f.image.value,
      order: Number(f.order.value || 0),
      active: f.active.checked,
    };
    try {
      if (id) await api(`/api/admin/categories/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      else await api('/api/admin/categories', { method: 'POST', body: JSON.stringify(payload) });
      toast(id ? 'Category updated' : 'Category added');
      closeModal('categoryModal');
      await categoriesView(true);
    } catch (err) {
      toast(err.message);
    }
  }

  async function categoriesView(force) {
    const data = await api('/api/admin/categories');
    state.categoryList = data.categories;
    renderCategories();
    const btn = $('#addCategoryBtn');
    if (force || !btn.dataset.bound) {
      btn.dataset.bound = '1';
      btn.onclick = () => openCategoryModal();
      $('#categoryForm').onsubmit = saveCategory;
      $('#cmImageFile').onchange = (e) => uploadImage(e.target.files[0], '#cm-image');
      $('#categoriesTable').onclick = async (e) => {
        const edit = e.target.closest('[data-edit-category]');
        if (edit) return openCategoryModal(edit.dataset.editCategory);
        const del = e.target.closest('[data-del-category]');
        if (del) {
          const c = (state.categoryList || []).find((x) => x.id === del.dataset.delCategory);
          if (!confirm(`Delete category “${c ? c.name : ''}”?`)) return;
          try {
            await api(`/api/admin/categories/${del.dataset.delCategory}`, { method: 'DELETE' });
            toast('Category deleted');
            await categoriesView(true);
          } catch (err) {
            toast(err.message);
          }
          return;
        }
        const toggle = e.target.closest('[data-toggle-category]');
        if (toggle) {
          const c = (state.categoryList || []).find((x) => x.id === toggle.dataset.toggleCategory);
          try {
            await api(`/api/admin/categories/${toggle.dataset.toggleCategory}`, {
              method: 'PATCH',
              body: JSON.stringify({ active: c.active === false }),
            });
            toast(c.active === false ? 'Category is now visible' : 'Category hidden from the shop');
            await categoriesView(true);
          } catch (err) {
            toast(err.message);
          }
        }
      };
    }
  }

  /* ------------------------------ inventory ------------------------------ */

  async function inventoryView() {
    if (!state.products.length) await loadProducts();
    const data = await api('/api/admin/stock-movements');
    const threshold = data.threshold || 6;
    $('#thresholdBadge').textContent = `Low stock at ${threshold} or fewer`;
    const list = state.products.slice().sort((a, b) => a.stock - b.stock);
    $('#inventoryTable').innerHTML = `<div style="overflow-x:auto"><table class="admin-table"><thead><tr><th>Product</th><th>SKU</th><th>Stock</th><th>Status</th><th></th></tr></thead><tbody>${list
      .map(
        (p) => `<tr>
          <td>${esc(p.name)}</td>
          <td><code style="font-size:0.76rem">${esc(p.sku || p.id)}</code></td>
          <td><strong>${p.stock}</strong></td>
          <td><span class="badge ${p.stock <= 0 ? 'out' : p.stock <= threshold ? 'low' : 'delivered'}">${p.stock <= 0 ? 'Out of stock' : p.stock <= threshold ? 'Low' : 'Healthy'}</span></td>
          <td><button class="btn btn-ghost btn-sm" data-stock-adjust="${esc(p.id)}">Adjust</button></td>
        </tr>`,
      )
      .join('')}</tbody></table></div>`;

    $('#movementsTable').innerHTML = data.movements.length
      ? `<div style="overflow-x:auto"><table class="admin-table"><thead><tr><th>When</th><th>Product</th><th>Change</th><th>Stock after</th><th>Reason</th><th>By</th></tr></thead><tbody>${data.movements
          .map(
            (m) => `<tr><td>${dateFmt(m.at)}</td><td>${esc(m.productName)}</td><td style="color:${m.delta < 0 ? 'var(--danger)' : 'var(--emerald)'};font-weight:700">${m.delta > 0 ? '+' : ''}${m.delta}</td><td>${m.stockAfter}</td><td>${esc(m.reason)}</td><td>${esc(m.by)}</td></tr>`,
          )
          .join('')}</tbody></table></div>`
      : '<p style="color:var(--grey)">No stock movements recorded yet.</p>';

    $('#stockForm').onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target.elements;
      try {
        await api(`/api/admin/products/${f.id.value}/stock`, {
          method: 'POST',
          body: JSON.stringify({ delta: Number(f.delta.value), reason: f.reason.value }),
        });
        toast('Stock updated');
        closeModal('stockModal');
        await inventoryView();
      } catch (err) {
        toast(err.message);
      }
    };
  }

  function openStock(id) {
    const p = state.products.find((x) => x.id === id);
    if (!p) return;
    const form = $('#stockForm');
    form.reset();
    form.elements.id.value = p.id;
    $('#stockSummary').textContent = `${p.name} — currently ${p.stock} in stock.`;
    openModal('stockModal');
  }

  A.views.products = productsView;
  A.views.categories = categoriesView;
  A.views.inventory = inventoryView;
  A.hooks.openStock = openStock;
})();
