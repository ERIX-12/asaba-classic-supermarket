// Administrator dashboard shell (login + app). Data is loaded by /js/admin*.js.
import { esc, logo, icon } from './layout.js';
import { settings } from './data.js';
import { ROLE_PERMISSIONS, ROLE_LABELS } from './auth.js';

const adminHead = (title) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)} · Asaba Admin</title>
  <meta name="robots" content="noindex,nofollow" />
  <link rel="icon" href="/img/app-icon.svg" type="image/svg+xml" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/css/styles.css" />
</head>`;

export function adminLoginPage(error = '') {
  return `${adminHead('Sign in')}
<body class="admin-body">
  <div class="admin-login">
    <div class="auth-card">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:22px">
        ${logo(46)}
        <span class="brand-text"><span class="brand-name">ASABA CLASSIC</span><span class="brand-sub">Admin Console</span></span>
      </div>
      <h2 style="font-size:1.4rem">Staff sign in</h2>
      <p class="muted">Authorised staff only. Customers should use the <a href="/account" style="color:var(--emerald)">store account</a>.</p>
      ${error ? `<div class="chip" style="background:var(--danger-soft);color:var(--danger);margin-bottom:14px;padding:10px 14px">${icon('info', 14)} ${esc(error)}</div>` : ''}
      <form method="post" action="/admin/login">
        <div class="field"><label for="a-email">Email</label><input class="input" id="a-email" name="email" type="email" required autocomplete="username" /></div>
        <div class="field"><label for="a-password">Password</label><input class="input" id="a-password" name="password" type="password" required autocomplete="current-password" /></div>
        <button class="btn btn-primary btn-block" type="submit" style="margin-top:8px">Sign in to dashboard</button>
      </form>
      <p class="summary-note" style="margin-top:16px">Access is role-based and audited. Contact the super administrator if you need access.</p>
    </div>
  </div>
</body>
</html>`;
}

// [key, label, icon, permission]
const navItems = [
  ['overview', 'Overview', 'chart', null],
  ['products', 'Products', 'box', 'products'],
  ['categories', 'Categories', 'grid', 'categories'],
  ['inventory', 'Inventory', 'clipboard', 'inventory'],
  ['orders', 'Orders', 'bag', 'orders'],
  ['promotions', 'Promotions', 'tag', 'promotions'],
  ['customers', 'Customers', 'users', 'customers'],
  ['reviews', 'Reviews', 'star', 'reviews'],
  ['messages', 'Messages', 'message', 'messages'],
  ['team', 'Team', 'users', 'staff'],
  ['settings', 'Store settings', 'settings', 'settings'],
];

const modal = (id, title, body, formAttrs = '') => `
  <div class="admin-modal" id="${id}" aria-hidden="true">
    <div class="scrim" data-close-admin-modal></div>
    <div class="panel" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="panel-head"><h2 id="${id}Title">${esc(title)}</h2><button class="icon-btn" data-close-admin-modal aria-label="Close">${icon('close', 18)}</button></div>
      <form ${formAttrs}>${body}</form>
    </div>
  </div>`;

export function adminDashboardPage(admin) {
  const s = settings();
  const allowed = ROLE_PERMISSIONS[admin.role] || [];
  const permits = (perm) => !perm || allowed.includes('*') || allowed.includes(perm);
  const items = navItems.filter(([, , , perm]) => permits(perm));
  const roleLabel = ROLE_LABELS[admin.role] || admin.role;

  return `${adminHead('Dashboard')}
<body class="admin-body">
  <div class="admin-shell">
    <aside class="admin-side">
      <a class="brand" href="/admin" style="text-decoration:none">
        ${logo(42)}
        <span class="brand-text"><span class="brand-name">ASABA</span><span class="brand-sub">Admin Console</span></span>
      </a>
      <nav class="admin-nav" aria-label="Admin">
        ${items.map(([key, label, ic], i) => `<a href="#${key}" class="admin-nav-link ${i === 0 ? 'active' : ''}" data-view="${key}">${icon(ic, 18)}<span>${label}</span></a>`).join('')}
      </nav>
      <div style="margin-top:auto;padding-top:20px;border-top:1px solid rgba(255,255,255,0.12)">
        <a href="/" class="admin-nav-link" style="display:flex;align-items:center;gap:10px;color:#cdd9d1;font-size:0.85rem;padding:8px 4px">${icon('store', 17)} View storefront</a>
        <a href="#" id="adminLogout" class="admin-nav-link" style="display:flex;align-items:center;gap:10px;color:#cdd9d1;font-size:0.85rem;padding:8px 4px">${icon('logout', 17)} Sign out</a>
      </div>
    </aside>

    <main class="admin-main">
      <div class="admin-top">
        <div>
          <h1 id="viewTitle">Overview</h1>
          <p>Welcome back, ${esc(admin.name)} · <span>${esc(roleLabel)}</span></p>
        </div>
        <div style="display:flex;gap:8px;align-items:center">
          <span class="badge delivered">${esc(s.businessName)}</span>
          <a class="btn btn-ghost btn-sm" href="/" target="_blank">View storefront ${icon('arrowRight', 14)}</a>
        </div>
      </div>

      <section data-panel="overview">
        <div class="stat-grid" id="statGrid"></div>
        <div class="panel">
          <div class="panel-head">
            <h2>Sales overview</h2>
            <div class="tabbar" id="rangeTabs" style="margin:0">
              <button class="active" data-range="7">7 days</button>
              <button data-range="30">30 days</button>
              <button data-range="90">90 days</button>
            </div>
          </div>
          <div class="chart-wrap"><div class="chart-bars" id="salesChart"></div></div>
        </div>
        <div class="panel">
          <div class="panel-head"><h2>Recent orders</h2><a class="link-arrow" href="#orders" data-goto="orders">All orders ${icon('arrowRight', 14)}</a></div>
          <div id="recentOrders"></div>
        </div>
        <div class="panel">
          <div class="panel-head"><h2>Low stock alerts</h2><a class="link-arrow" href="#inventory" data-goto="inventory">Inventory ${icon('arrowRight', 14)}</a></div>
          <div id="lowStock"></div>
        </div>
      </section>

      <section data-panel="products" hidden>
        <div class="panel">
          <div class="panel-head">
            <h2>Products</h2>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <input class="input" id="productSearch" placeholder="Search products…" style="width:220px" aria-label="Search products" />
              <button class="btn btn-primary btn-sm" id="addProductBtn">${icon('plus', 15)} Add product</button>
            </div>
          </div>
          <div id="productsTable"></div>
        </div>
      </section>

      <section data-panel="categories" hidden>
        <div class="panel">
          <div class="panel-head">
            <h2>Categories</h2>
            <button class="btn btn-primary btn-sm" id="addCategoryBtn">${icon('plus', 15)} Add category</button>
          </div>
          <div id="categoriesTable"></div>
        </div>
      </section>

      <section data-panel="inventory" hidden>
        <div class="panel">
          <div class="panel-head"><h2>Stock levels</h2><span class="badge confirmed" id="thresholdBadge"></span></div>
          <div id="inventoryTable"></div>
        </div>
        <div class="panel">
          <div class="panel-head"><h2>Stock movements</h2></div>
          <div id="movementsTable"></div>
        </div>
      </section>

      <section data-panel="orders" hidden>
        <div class="panel">
          <div class="panel-head">
            <h2>Orders</h2>
            <div class="tabbar" id="orderFilters" style="margin:0">
              <button class="active" data-order-filter="all">All</button>
              <button data-order-filter="pending">Pending</button>
              <button data-order-filter="processing">Processing</button>
              <button data-order-filter="delivered">Delivered</button>
              <button data-order-filter="cancelled">Cancelled</button>
            </div>
          </div>
          <div id="ordersTable"></div>
        </div>
      </section>

      <section data-panel="promotions" hidden>
        <div class="panel">
          <div class="panel-head">
            <h2>Promotions &amp; promo codes</h2>
            <button class="btn btn-primary btn-sm" id="addPromotionBtn">${icon('plus', 15)} Add promotion</button>
          </div>
          <div id="promotionsTable"></div>
        </div>
      </section>

      <section data-panel="customers" hidden>
        <div class="panel"><div class="panel-head"><h2>Customers</h2><input class="input" id="customerSearch" placeholder="Search customers…" style="width:220px" aria-label="Search customers" /></div><div id="customersTable"></div></div>
        <div class="panel"><div class="panel-head"><h2>Password reset requests</h2></div><div id="resetRequests"></div></div>
      </section>

      <section data-panel="reviews" hidden>
        <div class="panel">
          <div class="panel-head">
            <h2>Customer reviews</h2>
            <div class="tabbar" id="reviewFilters" style="margin:0">
              <button class="active" data-review-filter="pending">Awaiting approval</button>
              <button data-review-filter="approved">Published</button>
              <button data-review-filter="all">All</button>
            </div>
          </div>
          <div id="reviewsTable"></div>
        </div>
      </section>

      <section data-panel="messages" hidden>
        <div class="panel"><div class="panel-head"><h2>Customer messages</h2></div><div id="messagesList"></div></div>
      </section>

      <section data-panel="team" hidden>
        <div class="panel">
          <div class="panel-head"><h2>Staff &amp; permissions</h2><button class="btn btn-primary btn-sm" id="addStaffBtn">${icon('plus', 15)} Add staff</button></div>
          <div id="staffTable"></div>
          <p class="summary-note" style="margin-top:12px">Permissions are enforced on the server for every action, not just hidden in this dashboard.</p>
        </div>
      </section>

      <section data-panel="settings" hidden>
        <div class="panel">
          <div class="panel-head"><h2>Store settings</h2><span class="badge confirmed">Changes go live immediately</span></div>
          <form id="settingsForm">
            <div class="form-grid" id="settingsFields"></div>
            <button class="btn btn-primary" type="submit" style="margin-top:18px">Save settings</button>
          </form>
        </div>
      </section>
    </main>
  </div>

  ${modal(
    'productModal',
    'Add product',
    `<input type="hidden" name="id" />
     <div class="form-grid">
       <div class="field full"><label for="pm-name">Product name</label><input class="input" id="pm-name" name="name" required /></div>
       <div class="field"><label for="pm-category">Category</label><select class="select" name="categoryId" id="pmCategory" required></select></div>
       <div class="field"><label for="pm-brand">Brand</label><input class="input" id="pm-brand" name="brand" /></div>
       <div class="field"><label for="pm-sku">SKU (optional)</label><input class="input" id="pm-sku" name="sku" /></div>
       <div class="field"><label for="pm-price">Price (UGX)</label><input class="input" id="pm-price" name="price" type="number" min="0" required /></div>
       <div class="field"><label for="pm-oldPrice">Previous price (optional)</label><input class="input" id="pm-oldPrice" name="oldPrice" type="number" min="0" /></div>
       <div class="field"><label for="pm-stock">Stock</label><input class="input" id="pm-stock" name="stock" type="number" min="0" required /></div>
       <div class="field full"><label for="pm-image">Image</label>
         <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
           <input class="input" id="pm-image" name="image" placeholder="/img/apples.jpg" style="flex:1;min-width:180px" />
           <input type="file" accept="image/png,image/jpeg,image/webp" id="pmImageFile" style="font-size:0.8rem" aria-label="Upload product image" />
         </div>
         <span class="summary-note">Upload a photo (stored on the server) or use a library path.</span>
       </div>
       <div class="field full"><label for="pm-description">Description</label><textarea class="textarea" id="pm-description" name="description" required></textarea></div>
       <div class="field"><label><input type="checkbox" name="featured" /> Featured</label></div>
       <div class="field"><label><input type="checkbox" name="bestseller" /> Best seller</label></div>
       <div class="field"><label><input type="checkbox" name="published" checked /> Published</label></div>
     </div>
     <div style="display:flex;gap:10px;margin-top:18px">
       <button class="btn btn-primary" type="submit">Save product</button>
       <button class="btn btn-ghost" type="button" data-close-admin-modal>Cancel</button>
     </div>`,
    'id="productForm"',
  )}

  ${modal(
    'categoryModal',
    'Add category',
    `<input type="hidden" name="id" />
     <div class="form-grid">
       <div class="field full"><label for="cm-name">Category name</label><input class="input" id="cm-name" name="name" required maxlength="80" /></div>
       <div class="field full"><label for="cm-blurb">Short description</label><input class="input" id="cm-blurb" name="blurb" maxlength="200" /></div>
       <div class="field full"><label for="cm-image">Image</label>
         <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
           <input class="input" id="cm-image" name="image" placeholder="/img/shelves.jpg" style="flex:1;min-width:180px" />
           <input type="file" accept="image/png,image/jpeg,image/webp" id="cmImageFile" style="font-size:0.8rem" aria-label="Upload category image" />
         </div>
       </div>
       <div class="field"><label for="cm-order">Display order</label><input class="input" id="cm-order" name="order" type="number" min="0" /></div>
       <div class="field"><label><input type="checkbox" name="active" checked /> Active (visible in the shop)</label></div>
     </div>
     <div style="display:flex;gap:10px;margin-top:18px">
       <button class="btn btn-primary" type="submit">Save category</button>
       <button class="btn btn-ghost" type="button" data-close-admin-modal>Cancel</button>
     </div>`,
    'id="categoryForm"',
  )}

  ${modal(
    'promotionModal',
    'Add promotion',
    `<input type="hidden" name="id" />
     <div class="form-grid">
       <div class="field"><label for="pr-code">Promo code</label><input class="input" id="pr-code" name="code" required maxlength="30" placeholder="WELCOME10" /></div>
       <div class="field"><label for="pr-type">Discount type</label><select class="select" id="pr-type" name="type"><option value="percent">Percentage</option><option value="fixed">Fixed amount (UGX)</option></select></div>
       <div class="field"><label for="pr-value">Value</label><input class="input" id="pr-value" name="value" type="number" min="1" required /></div>
       <div class="field"><label for="pr-min">Minimum spend (UGX)</label><input class="input" id="pr-min" name="minSpend" type="number" min="0" /></div>
       <div class="field full"><label for="pr-label">Label shown to customers</label><input class="input" id="pr-label" name="label" maxlength="120" placeholder="10% off your first order" /></div>
       <div class="field"><label for="pr-expires">Expires on (optional)</label><input class="input" id="pr-expires" name="expiresAt" type="date" /></div>
       <div class="field"><label><input type="checkbox" name="active" checked /> Active</label></div>
     </div>
     <div style="display:flex;gap:10px;margin-top:18px">
       <button class="btn btn-primary" type="submit">Save promotion</button>
       <button class="btn btn-ghost" type="button" data-close-admin-modal>Cancel</button>
     </div>`,
    'id="promotionForm"',
  )}

  ${modal(
    'staffModal',
    'Add staff member',
    `<div class="form-grid">
       <div class="field full"><label for="sm-name">Full name</label><input class="input" id="sm-name" name="name" required maxlength="120" /></div>
       <div class="field full"><label for="sm-email">Email</label><input class="input" id="sm-email" name="email" type="email" required /></div>
       <div class="field"><label for="sm-role">Role</label>
         <select class="select" id="sm-role" name="role" required>
           <option value="store_manager">Store Manager</option>
           <option value="inventory_manager">Inventory Manager</option>
           <option value="order_manager">Order Manager</option>
           <option value="customer_support">Customer Support</option>
           <option value="super_admin">Super Administrator</option>
         </select>
       </div>
       <div class="field"><label for="sm-password">Temporary password</label><input class="input" id="sm-password" name="password" type="password" minlength="10" required autocomplete="new-password" /></div>
     </div>
     <div style="display:flex;gap:10px;margin-top:18px">
       <button class="btn btn-primary" type="submit">Create account</button>
       <button class="btn btn-ghost" type="button" data-close-admin-modal>Cancel</button>
     </div>`,
    'id="staffForm"',
  )}

  ${modal(
    'stockModal',
    'Adjust stock',
    `<input type="hidden" name="id" />
     <p class="summary-note" id="stockSummary"></p>
     <div class="form-grid">
       <div class="field"><label for="st-delta">Quantity change</label><input class="input" id="st-delta" name="delta" type="number" step="1" required placeholder="e.g. 24 or -3" /></div>
       <div class="field"><label for="st-reason">Reason</label><input class="input" id="st-reason" name="reason" maxlength="80" placeholder="Delivery received, damage, stock count…" /></div>
     </div>
     <div style="display:flex;gap:10px;margin-top:18px">
       <button class="btn btn-primary" type="submit">Update stock</button>
       <button class="btn btn-ghost" type="button" data-close-admin-modal>Cancel</button>
     </div>`,
    'id="stockForm"',
  )}

  <div class="admin-modal" id="orderModal" aria-hidden="true">
    <div class="scrim" data-close-admin-modal></div>
    <div class="panel" role="dialog" aria-modal="true" aria-label="Order details">
      <div class="panel-head"><h2>Order details</h2><button class="icon-btn" data-close-admin-modal aria-label="Close">${icon('close', 18)}</button></div>
      <div id="orderDetail"></div>
    </div>
  </div>

  <div class="toast-wrap" id="toastWrap" aria-live="polite"></div>
  <script>window.__ADMIN = ${JSON.stringify({ name: admin.name, email: admin.email, role: admin.role, permissions: allowed })};</script>
  <script src="/js/admin.js" defer></script>
  <script src="/js/admin-catalog.js" defer></script>
  <script src="/js/admin-orders.js" defer></script>
  <script src="/js/admin-content.js" defer></script>
</body>
</html>`;
}
