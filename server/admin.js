// Administrator dashboard shell (login + app). Data is loaded by /js/admin.js.
import { esc, logo, icon } from './layout.js';
import { settings } from './data.js';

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

const navItems = [
  ['overview', 'Overview', 'chart'],
  ['products', 'Products', 'box'],
  ['orders', 'Orders', 'bag'],
  ['customers', 'Customers', 'users'],
  ['messages', 'Messages', 'message'],
  ['settings', 'Store settings', 'settings'],
];

export function adminDashboardPage(admin) {
  const s = settings();
  return `${adminHead('Dashboard')}
<body class="admin-body">
  <div class="admin-shell">
    <aside class="admin-side">
      <a class="brand" href="/admin" style="text-decoration:none">
        ${logo(42)}
        <span class="brand-text"><span class="brand-name">ASABA</span><span class="brand-sub">Admin Console</span></span>
      </a>
      <nav class="admin-nav" aria-label="Admin">
        ${navItems.map(([key, label, ic], i) => `<a href="#${key}" class="admin-nav-link ${i === 0 ? 'active' : ''}" data-view="${key}">${icon(ic, 18)}<span>${label}</span></a>`).join('')}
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
          <p>Welcome back, ${esc(admin.name)} · <span style="text-transform:capitalize">${esc(admin.role.replace(/_/g, ' '))}</span></p>
        </div>
        <div style="display:flex;gap:8px;align-items:center">
          <span class="badge delivered">${esc(s.businessName)}</span>
          <a class="btn btn-ghost btn-sm" href="/" target="_blank">View storefront ${icon('arrowRight', 14)}</a>
        </div>
      </div>

      <section data-panel="overview">
        <div class="stat-grid" id="statGrid"></div>
        <div class="panel">
          <div class="panel-head"><h2>Sales overview</h2><span class="badge confirmed">Last 7 days</span></div>
          <div class="chart-wrap"><div class="chart-bars" id="salesChart"></div></div>
        </div>
        <div class="panel">
          <div class="panel-head"><h2>Recent orders</h2><a class="link-arrow" href="#orders" data-goto="orders">All orders ${icon('arrowRight', 14)}</a></div>
          <div id="recentOrders"></div>
        </div>
        <div class="panel">
          <div class="panel-head"><h2>Low stock alerts</h2></div>
          <div id="lowStock"></div>
        </div>
      </section>

      <section data-panel="products" hidden>
        <div class="panel">
          <div class="panel-head">
            <h2>Products</h2>
            <div style="display:flex;gap:8px">
              <input class="input" id="productSearch" placeholder="Search products…" style="width:220px" />
              <button class="btn btn-primary btn-sm" id="addProductBtn">${icon('plus', 15)} Add product</button>
            </div>
          </div>
          <div id="productsTable"></div>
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

      <section data-panel="customers" hidden>
        <div class="panel"><div class="panel-head"><h2>Customers</h2></div><div id="customersTable"></div></div>
      </section>

      <section data-panel="messages" hidden>
        <div class="panel"><div class="panel-head"><h2>Customer messages</h2></div><div id="messagesList"></div></div>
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

  <div class="admin-modal" id="productModal" aria-hidden="true">
    <div class="scrim" data-close-admin-modal></div>
    <div class="panel">
      <div class="panel-head"><h2 id="productModalTitle">Add product</h2><button class="icon-btn" data-close-admin-modal aria-label="Close">${icon('close', 18)}</button></div>
      <form id="productForm">
        <input type="hidden" name="id" />
        <div class="form-grid">
          <div class="field full"><label>Product name</label><input class="input" name="name" required /></div>
          <div class="field"><label>Category</label><select class="select" name="categoryId" id="pmCategory" required></select></div>
          <div class="field"><label>Brand</label><input class="input" name="brand" required /></div>
          <div class="field"><label>Price (UGX)</label><input class="input" name="price" type="number" min="0" required /></div>
          <div class="field"><label>Previous price (optional)</label><input class="input" name="oldPrice" type="number" min="0" /></div>
          <div class="field"><label>Stock</label><input class="input" name="stock" type="number" min="0" required /></div>
          <div class="field"><label>Rating (0–5)</label><input class="input" name="rating" type="number" min="0" max="5" step="0.1" /></div>
          <div class="field full"><label>Image</label>
            <div style="display:flex;gap:10px;align-items:center">
              <input class="input" name="image" placeholder="/img/apples.jpg" />
              <input type="file" accept="image/*" id="pmImageFile" style="font-size:0.8rem" />
            </div>
            <span class="summary-note">Upload a photo (stored on the server) or choose a library path.</span>
          </div>
          <div class="field full"><label>Description</label><textarea class="textarea" name="description" required></textarea></div>
          <div class="field"><label><input type="checkbox" name="featured" /> Featured</label></div>
          <div class="field"><label><input type="checkbox" name="bestseller" /> Best seller</label></div>
          <div class="field"><label><input type="checkbox" name="published" checked /> Published</label></div>
        </div>
        <div style="display:flex;gap:10px;margin-top:18px">
          <button class="btn btn-primary" type="submit">Save product</button>
          <button class="btn btn-ghost" type="button" data-close-admin-modal>Cancel</button>
        </div>
      </form>
    </div>
  </div>

  <div class="toast-wrap" id="toastWrap" aria-live="polite"></div>
  <script src="/js/admin.js" defer></script>
</body>
</html>`;
}
