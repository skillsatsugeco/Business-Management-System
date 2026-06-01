// ============================================================
// ShopERP — script.js  v1.0
// ============================================================

// ---- CONFIG — paste your deployed Apps Script URL here ----
const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbynuRlj-pmfIuywc6w4xO7lUB43En_JO2uCVXAs_OlUnAA1yrU52wGlYe71poioHjuP/exec';

// ============================================================
// APP STATE
// ============================================================
const State = {
    user: null,
    products: [],
    sales: [],
    saleItems: [],
    purchases: [],
    expenses: [],
    customers: [],
    suppliers: [],
    movements: [],
    settings: { shop_name: 'My Shop', currency: 'TZS', tax_rate: 0 },
    cart: [],
    currentPage: 'dashboard',
    dashboardData: null,
    notifiedDemo: false,
};

// ============================================================
// API LAYER
// ============================================================
async function api(params) {
    try {
        const resp = await fetch(SCRIPT_URL, {
            method: 'POST',
            mode: 'cors',
            headers: { 'Content-Type': 'text/plain' }, // Using text/plain to avoid preflight issues in some environments
            body: JSON.stringify(params),
        });
        const json = await resp.json();
        if (!json.success) throw new Error(json.error || 'Server error');
        return json.data;
    } catch (err) {
        console.warn('API call failed — running in demo mode:', err.message);
        // Only show toast once to avoid spam
        if (!State.notifiedDemo) {
            toast('⚠️ Connection failed. App is running in "Demo Mode" (data is not saved to Google Sheets). Check your SCRIPT_URL and Deployment settings.', 'warning', 6000);
            State.notifiedDemo = true;
        }
        return demoFallback(params);
    }
}

// Demo in-memory fallback so app works without backend
function demoFallback(params) {
    const { action } = params;
    if (action === 'login') {
        const users = [
            { id: 'u1', name: 'Admin', email: 'admin@shop.com', role: 'admin', password: 'admin123' },
            { id: 'u2', name: 'Cashier', email: 'cashier@shop.com', role: 'cashier', password: 'cashier123' },
            { id: 'u3', name: 'Manager', email: 'manager@shop.com', role: 'manager', password: 'manager123' },
        ];
        const u = users.find(x => x.email === params.email && x.password === params.password);
        if (!u) throw new Error('Invalid credentials');
        return { id: u.id, name: u.name, email: u.email, role: u.role };
    }
    if (action === 'getDashboard') return getDemoDashboard();
    if (action === 'getProducts') return State.products;
    if (action === 'getSales') return State.sales;
    if (action === 'getSaleItems') return State.saleItems.filter(si => !params.sale_id || si.sale_id === params.sale_id);
    if (action === 'getPurchases') return State.purchases;
    if (action === 'getExpenses') return State.expenses;
    if (action === 'getCustomers') return State.customers;
    if (action === 'getSuppliers') return State.suppliers;
    if (action === 'getMovements') return State.movements;
    if (action === 'addProduct') {
        const p = { ...params, id: genLocalId(), quantity: Number(params.quantity || 0), active: true, created_at: new Date().toISOString() };
        State.products.push(p); return { id: p.id };
    }
    if (action === 'updateProduct') {
        const i = State.products.findIndex(p => p.id === params.id);
        if (i >= 0) State.products[i] = { ...State.products[i], ...params };
        return { updated: true };
    }
    if (action === 'deleteProduct') {
        const i = State.products.findIndex(p => p.id === params.id);
        if (i >= 0) State.products[i].active = false;
        return { updated: true };
    }
    if (action === 'addSale') return demoAddSale(params);
    if (action === 'addPurchase') return demoAddPurchase(params);
    if (action === 'addExpense') {
        const e = { ...params, id: genLocalId(), created_at: new Date().toISOString() };
        State.expenses.push(e); return { id: e.id };
    }
    if (action === 'addCustomer') {
        const c = { ...params, id: genLocalId(), outstanding_balance: 0, total_purchases: 0 };
        State.customers.push(c); return { id: c.id };
    }
    if (action === 'updateCustomer') {
        const i = State.customers.findIndex(c => c.id === params.id);
        if (i >= 0) State.customers[i] = { ...State.customers[i], ...params };
        return { updated: true };
    }
    if (action === 'addSupplier') {
        const s = { ...params, id: genLocalId() };
        State.suppliers.push(s); return { id: s.id };
    }
    if (action === 'addMovement') return demoAddMovement(params);
    if (action === 'getProfitLoss') return demoProfitLoss(params);
    if (action === 'setupSheets') return { message: 'Demo mode — no sheets to setup' };
    return {};
}

function getDemoDashboard() {
    const todaySales = State.sales.filter(s => s.date?.substring(0, 10) === today());
    const weekSales = State.sales.filter(s => s.date?.substring(0, 10) >= weekStart());
    const monthSales = State.sales.filter(s => s.date?.substring(0, 10) >= monthStart());
    const todayExp = State.expenses.filter(e => e.date?.substring(0, 10) === today());
    const lowStock = State.products.filter(p => p.active !== false && Number(p.quantity) <= Number(p.min_stock || 5));
    const stockVal = State.products.reduce((s, p) => s + (Number(p.quantity) * Number(p.buying_price || 0)), 0);
    const dayLabels = getLast7Days();
    const dailyChart = dayLabels.map(d => {
        const ds = State.sales.filter(s => s.date?.substring(0, 10) === d);
        return { date: d, revenue: ds.reduce((s, r) => s + Number(r.total || 0), 0), profit: ds.reduce((s, r) => s + Number(r.profit || 0), 0) };
    });
    const itemMap = {};
    State.saleItems.forEach(si => {
        itemMap[si.product_name] = itemMap[si.product_name] || { qty: 0, revenue: 0 };
        itemMap[si.product_name].qty += Number(si.qty || 0);
        itemMap[si.product_name].revenue += Number(si.total || 0);
    });
    const bestSelling = Object.entries(itemMap).map(([name, v]) => ({ name, ...v })).sort((a, b) => b.qty - a.qty).slice(0, 5);
    return {
        today: { sales: sum(todaySales, 'total'), profit: sum(todaySales, 'profit'), expenses: sum(todayExp, 'amount'), transactions: todaySales.length },
        week: { sales: sum(weekSales, 'total'), profit: sum(weekSales, 'profit') },
        month: { sales: sum(monthSales, 'total'), profit: sum(monthSales, 'profit') },
        inventory: { total_products: State.products.filter(p => p.active !== false).length, stock_value: stockVal, low_stock_count: lowStock.length },
        outstanding: State.customers.reduce((s, c) => s + Number(c.outstanding_balance || 0), 0),
        best_selling: bestSelling,
        low_stock: lowStock.slice(0, 5),
        daily_chart: dailyChart,
    };
}

function demoAddSale(params) {
    const saleId = genLocalId();
    const now = new Date().toISOString();
    let subtotal = 0, profit = 0;
    for (const item of (params.items || [])) {
        const p = State.products.find(x => x.id === item.product_id);
        if (!p) continue;
        if (Number(p.quantity) < Number(item.qty)) throw new Error('Insufficient stock for: ' + p.name);
        const itemTotal = Number(item.selling_price) * Number(item.qty) - Number(item.discount || 0);
        const itemProfit = (Number(item.selling_price) - Number(p.buying_price)) * Number(item.qty) - Number(item.discount || 0);
        subtotal += itemTotal; profit += itemProfit;
        p.quantity = Number(p.quantity) - Number(item.qty);
        const si = { id: genLocalId(), sale_id: saleId, product_id: p.id, product_name: p.name, qty: item.qty, buying_price: p.buying_price, selling_price: item.selling_price, discount: item.discount || 0, total: itemTotal, profit: itemProfit };
        State.saleItems.push(si);
        State.movements.push({ id: genLocalId(), date: now, product_id: p.id, product_name: p.name, type: 'SALE', qty_before: Number(p.quantity) + Number(item.qty), qty_change: -Number(item.qty), qty_after: p.quantity, reason: 'Sale: ' + saleId, user: params.user || 'cashier', reference_id: saleId, created_at: now });
    }
    const discount = Number(params.discount || 0); const tax = Number(params.tax || 0);
    const total = subtotal - discount + tax;
    const sale = { id: saleId, date: now, customer_id: params.customer_id || '', customer_name: params.customer_name || 'Walk-in', subtotal, discount, tax, total, payment_method: params.payment_method || 'cash', payment_status: 'paid', notes: params.notes || '', user: params.user || 'cashier', profit, created_at: now };
    State.sales.push(sale);
    if (params.customer_id && params.payment_method === 'credit') {
        const c = State.customers.find(x => x.id === params.customer_id);
        if (c) { c.outstanding_balance = Number(c.outstanding_balance || 0) + total; c.total_purchases = Number(c.total_purchases || 0) + total; }
    }
    return { id: saleId, total, profit };
}

function demoAddPurchase(params) {
    const id = genLocalId(); const now = new Date().toISOString();
    const total = Number(params.qty) * Number(params.unit_cost);
    const pur = { ...params, id, total_cost: total, date: now, created_at: now };
    State.purchases.push(pur);
    const p = State.products.find(x => x.id === params.product_id);
    if (p) {
        const qb = Number(p.quantity);
        p.quantity = qb + Number(params.qty);
        if (params.unit_cost) p.buying_price = Number(params.unit_cost);
        State.movements.push({ id: genLocalId(), date: now, product_id: p.id, product_name: p.name, type: 'PURCHASE', qty_before: qb, qty_change: Number(params.qty), qty_after: p.quantity, reason: 'Purchase: ' + id, user: params.user || '', reference_id: id, created_at: now });
    }
    return { id, total };
}

function demoAddMovement(params) {
    const p = State.products.find(x => x.id === params.product_id);
    if (!p) throw new Error('Product not found');
    const qb = Number(p.quantity);
    const qc = Number(params.qty_change);
    const qa = qb + qc;
    if (qa < 0) throw new Error('Cannot reduce stock below zero');
    p.quantity = qa;
    const m = { id: genLocalId(), date: new Date().toISOString(), product_id: p.id, product_name: p.name, type: params.type, qty_before: qb, qty_change: qc, qty_after: qa, reason: params.reason || '', user: params.user || '', reference_id: '', created_at: new Date().toISOString() };
    State.movements.push(m);
    return { id: m.id, qty_after: qa };
}

function demoProfitLoss(params) {
    let s = State.sales, e = State.expenses, pur = State.purchases;
    if (params.date_from) { s = s.filter(x => (x.date || '').substring(0, 10) >= params.date_from); e = e.filter(x => (x.date || '').substring(0, 10) >= params.date_from); pur = pur.filter(x => (x.date || '').substring(0, 10) >= params.date_from); }
    if (params.date_to) { s = s.filter(x => (x.date || '').substring(0, 10) <= params.date_to); e = e.filter(x => (x.date || '').substring(0, 10) <= params.date_to); pur = pur.filter(x => (x.date || '').substring(0, 10) <= params.date_to); }
    const revenue = sum(s, 'total'), cogs = sum(s, 'total') - sum(s, 'profit');
    const grossProfit = revenue - cogs, totalExpenses = sum(e, 'amount'), netProfit = grossProfit - totalExpenses;
    const expByCat = {};
    e.forEach(x => { expByCat[x.category] = (expByCat[x.category] || 0) + Number(x.amount || 0); });
    return { revenue, cogs, gross_profit: grossProfit, total_expenses: totalExpenses, net_profit: netProfit, total_purchases: sum(pur, 'total_cost'), expense_by_category: expByCat, sales_count: s.length, expenses_count: e.length };
}

// ============================================================
// HELPERS
// ============================================================
const fmt = (n) => {
    const cur = State.settings.currency || 'TZS';
    return cur + ' ' + Number(n || 0).toLocaleString('en-TZ', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
};
const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const fmtTime = (d) => d ? new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '—';
const today = () => new Date().toISOString().split('T')[0];
const weekStart = () => { const d = new Date(); d.setDate(d.getDate() - d.getDay()); return d.toISOString().split('T')[0]; };
const monthStart = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().split('T')[0]; };
const getLast7Days = () => { const arr = []; for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); arr.push(d.toISOString().split('T')[0]); } return arr; };
const sum = (arr, field) => arr.reduce((s, r) => s + (Number(r[field]) || 0), 0);
const genLocalId = () => 'loc_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
const escape = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ============================================================
// TOAST
// ============================================================
function toast(msg, type = 'success', dur = 3500) {
    const icons = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `<span>${icons[type] || 'ℹ️'}</span><span>${msg}</span>`;
    document.getElementById('toast-container').appendChild(el);
    setTimeout(() => { el.style.transition = 'opacity 0.4s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 400); }, dur);
}

// ============================================================
// MODAL HELPERS
// ============================================================
function openModal(id) { document.getElementById(id).classList.add('show'); }
function closeModal(id) { document.getElementById(id).classList.remove('show'); }
document.addEventListener('click', e => { if (e.target.classList.contains('modal-overlay')) closeModal(e.target.id); });

// ============================================================
// NAVIGATION
// ============================================================
const PAGE_META = {
    dashboard: { title: 'Dashboard', subtitle: 'Overview of your business' },
    pos: { title: 'Point of Sale', subtitle: 'Process sales quickly' },
    sales: { title: 'Sales History', subtitle: 'All transactions' },
    inventory: { title: 'Inventory', subtitle: 'Manage your products & stock' },
    purchases: { title: 'Purchases', subtitle: 'Supplier purchase records' },
    expenses: { title: 'Expenses', subtitle: 'Track operational costs' },
    customers: { title: 'Customers', subtitle: 'Customer accounts & credit' },
    suppliers: { title: 'Suppliers', subtitle: 'Supplier directory' },
    movements: { title: 'Stock Movements', subtitle: 'Full stock movement history' },
    reports: { title: 'Reports', subtitle: 'Financial analytics & P&L' },
    settings: { title: 'Settings', subtitle: 'Configure your shop' },
};

function navigate(page) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    const el = document.getElementById('page-' + page);
    const nav = document.getElementById('nav-' + page);
    if (el) el.classList.add('active');
    if (nav) nav.classList.add('active');
    const meta = PAGE_META[page] || {};
    document.getElementById('page-title').textContent = meta.title || page;
    document.getElementById('page-subtitle').textContent = meta.subtitle || '';
    State.currentPage = page;
    closeSidebar();
    loadPage(page);
}

async function loadPage(page) {
    switch (page) {
        case 'dashboard': await loadDashboard(); break;
        case 'pos': await loadPOS(); break;
        case 'sales': await loadSales(); break;
        case 'inventory': await loadInventory(); break;
        case 'purchases': await loadPurchases(); break;
        case 'expenses': await loadExpenses(); break;
        case 'customers': await loadCustomers(); break;
        case 'suppliers': await loadSuppliers(); break;
        case 'movements': await loadMovements(); break;
        case 'settings': loadSettingsPage(); break;
    }
}

function refreshCurrentPage() { loadPage(State.currentPage); }

// ============================================================
// AUTH
// ============================================================
document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('login-btn');
    const errEl = document.getElementById('login-error');
    errEl.style.display = 'none';
    btn.disabled = true;
    document.getElementById('login-btn-text').textContent = 'Signing in...';
    try {
        const email = document.getElementById('login-email').value.trim();
        const pwd = document.getElementById('login-password').value;
        const user = await api({ action: 'login', email, password: pwd });
        State.user = user;
        document.getElementById('login-page').style.display = 'none';
        document.getElementById('app').style.display = 'flex';
        document.getElementById('sidebar-user-name').textContent = user.name;
        document.getElementById('sidebar-user-role').textContent = user.role;
        document.getElementById('user-avatar-text').textContent = user.name[0].toUpperCase();
        if (user.role === 'admin') {
            document.getElementById('admin-section').style.display = 'block';
            document.getElementById('nav-settings').style.display = 'flex';
        }
        await loadInitialData();
        navigate('dashboard');
        toast(`Welcome back, ${user.name}! 👋`);
    } catch (err) {
        errEl.textContent = err.message;
        errEl.style.display = 'block';
    } finally {
        btn.disabled = false;
        document.getElementById('login-btn-text').textContent = 'Sign In';
    }
});

function logout() {
    if (!confirm('Are you sure you want to sign out?')) return;
    State.user = null;
    document.getElementById('app').style.display = 'none';
    document.getElementById('login-page').style.display = 'flex';
    toast('Signed out successfully', 'info');
}

function showUserMenu() { navigate('settings'); }

// ============================================================
// INITIAL DATA LOAD
// ============================================================
async function loadInitialData() {
    try {
        const [products, customers, suppliers] = await Promise.all([
            api({ action: 'getProducts' }),
            api({ action: 'getCustomers' }),
            api({ action: 'getSuppliers' }),
        ]);
        State.products = products || [];
        State.customers = customers || [];
        State.suppliers = suppliers || [];
        populateCartCustomers();
        updateCategoryDatalist();
    } catch (err) { console.warn('Initial data load error:', err); }
}

// ============================================================
// DASHBOARD
// ============================================================
async function loadDashboard() {
    try {
        const data = await api({ action: 'getDashboard' });
        State.dashboardData = data;

        // Stats
        document.getElementById('d-today-sales').textContent = fmt(data.today.sales);
        document.getElementById('d-sales-count').textContent = `${data.today.transactions} transactions today`;
        document.getElementById('d-today-profit').textContent = fmt(data.today.profit);
        document.getElementById('d-month-profit').textContent = `Month: ${fmt(data.month.profit)}`;
        document.getElementById('d-today-expenses').textContent = fmt(data.today.expenses);
        document.getElementById('d-stock-value').textContent = fmt(data.inventory.stock_value);
        document.getElementById('d-products-count').textContent = `${data.inventory.total_products} products`;
        document.getElementById('d-low-stock').textContent = data.inventory.low_stock_count;
        document.getElementById('d-outstanding').textContent = fmt(data.outstanding);
        document.getElementById('d-week-sales').textContent = fmt(data.week.sales);
        document.getElementById('d-week-profit').textContent = `Profit: ${fmt(data.week.profit)}`;
        document.getElementById('d-month-sales').textContent = fmt(data.month.sales);
        document.getElementById('d-month-profit2').textContent = `Profit: ${fmt(data.month.profit)}`;

        // Low stock badge
        const badge = document.getElementById('low-stock-badge');
        if (data.inventory.low_stock_count > 0) { badge.textContent = data.inventory.low_stock_count; badge.style.display = 'flex'; }
        else badge.style.display = 'none';

        // Revenue chart
        renderRevenueChart(data.daily_chart || []);

        // Best selling
        renderBestSelling(data.best_selling || []);

        // Low stock table
        renderLowStockTable(data.low_stock || []);

    } catch (err) { toast('Failed to load dashboard: ' + err.message, 'error'); }
}

function renderRevenueChart(data) {
    const barsEl = document.getElementById('revenue-chart-bars');
    const labelsEl = document.getElementById('revenue-chart-labels');
    if (!data.length) { barsEl.innerHTML = '<div class="empty-state" style="padding:20px;font-size:12px;">No data yet</div>'; return; }
    const maxVal = Math.max(...data.map(d => Math.max(d.revenue, d.profit)), 1);
    barsEl.innerHTML = data.map(d => `
    <div style="flex:1;display:flex;gap:2px;align-items:flex-end;">
      <div class="chart-bar" style="flex:1;height:${Math.max(4, (d.revenue / maxVal * 100))}px;background:linear-gradient(to top,var(--accent-blue),rgba(59,130,246,0.4));" data-value="${fmt(d.revenue)}" title="Revenue: ${fmt(d.revenue)}"></div>
      <div class="chart-bar" style="flex:1;height:${Math.max(4, (d.profit / maxVal * 100))}px;background:linear-gradient(to top,var(--accent-green),rgba(16,185,129,0.4));" data-value="${fmt(d.profit)}" title="Profit: ${fmt(d.profit)}"></div>
    </div>
  `).join('');
    labelsEl.innerHTML = data.map(d => `<div class="chart-label">${d.date.slice(5)}</div>`).join('');
}

function renderBestSelling(items) {
    const el = document.getElementById('best-selling-list');
    if (!items.length) { el.innerHTML = '<div class="empty-state" style="padding:20px;"><div class="empty-icon">📦</div><div class="empty-title">No sales yet</div></div>'; return; }
    const max = Math.max(...items.map(i => i.qty), 1);
    el.innerHTML = items.map((item, idx) => `
    <div style="display:flex;align-items:center;gap:12px;">
      <div style="width:24px;height:24px;border-radius:6px;background:${['rgba(59,130,246,0.2)', 'rgba(16,185,129,0.2)', 'rgba(245,158,11,0.2)', 'rgba(139,92,246,0.2)', 'rgba(6,182,212,0.2)'][idx]};display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:var(--text-secondary);">${idx + 1}</div>
      <div style="flex:1;min-width:0;">
        <div style="font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escape(item.name)}</div>
        <div class="progress-bar" style="margin-top:4px;"><div class="progress-fill" style="width:${(item.qty / max * 100).toFixed(0)}%;background:var(--accent-blue);"></div></div>
      </div>
      <div style="text-align:right;flex-shrink:0;">
        <div style="font-size:13px;font-weight:700;color:var(--accent-green);">${fmt(item.revenue)}</div>
        <div style="font-size:11px;color:var(--text-muted);">${item.qty} units</div>
      </div>
    </div>
  `).join('');
}

function renderLowStockTable(items) {
    const el = document.getElementById('low-stock-list');
    if (!items.length) { el.innerHTML = '<div class="empty-state"><div class="empty-icon">✅</div><div class="empty-title">All stock levels are fine!</div></div>'; return; }
    el.innerHTML = `
    <div class="table-wrapper">
      <table class="table">
        <thead><tr><th>Product</th><th>SKU</th><th>Category</th><th>Current Stock</th><th>Min Level</th><th>Status</th></tr></thead>
        <tbody>${items.map(p => `
          <tr>
            <td><div style="font-weight:600;">${escape(p.name)}</div></td>
            <td><span style="font-size:12px;color:var(--text-muted);">${escape(p.sku || '—')}</span></td>
            <td>${escape(p.category || '—')}</td>
            <td><strong style="color:${Number(p.quantity) === 0 ? 'var(--accent-red)' : 'var(--accent-amber)'};">${p.quantity}</strong> ${escape(p.unit || 'pcs')}</td>
            <td>${p.min_stock || 5}</td>
            <td>${Number(p.quantity) === 0 ? '<span class="badge badge-danger">Out of Stock</span>' : '<span class="badge badge-warning">Low Stock</span>'}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`;
}

// ============================================================
// INVENTORY
// ============================================================
async function loadInventory() {
    try {
        State.products = await api({ action: 'getProducts' });
        renderInventory(State.products);
        updateCategoryFilters();
        updateCategoryDatalist();
    } catch (err) { toast('Failed to load inventory: ' + err.message, 'error'); }
}

function renderInventory(products) {
    const tbody = document.getElementById('inventory-tbody');
    const active = products.filter(p => p.active !== false && p.active !== 'FALSE');
    if (!active.length) { tbody.innerHTML = '<tr><td colspan="10"><div class="empty-state"><div class="empty-icon">📦</div><div class="empty-title">No products yet</div><div class="empty-desc">Click "Add Product" to get started</div></div></td></tr>'; return; }
    tbody.innerHTML = active.map(p => {
        const qty = Number(p.quantity || 0);
        const min = Number(p.min_stock || 5);
        const stockStatus = qty === 0 ? '<span class="badge badge-danger">Out of Stock</span>' : qty <= min ? '<span class="badge badge-warning">Low Stock</span>' : '<span class="badge badge-success">In Stock</span>';
        const profit_margin = p.selling_price > 0 ? (((p.selling_price - p.buying_price) / p.selling_price) * 100).toFixed(0) : 0;
        return `<tr>
      <td><span style="font-size:12px;font-family:monospace;color:var(--text-muted);">${escape(p.sku || '—')}</span></td>
      <td><div style="font-weight:600;">${escape(p.name)}</div><div style="font-size:11px;color:var(--text-muted);">${escape(p.description || '')}</div></td>
      <td><span class="badge badge-blue">${escape(p.category || '—')}</span></td>
      <td><strong style="font-size:15px;color:${qty === 0 ? 'var(--accent-red)' : qty <= min ? 'var(--accent-amber)' : 'var(--text-primary)'};">${qty}</strong> <span style="font-size:11px;color:var(--text-muted);">${escape(p.unit || 'pcs')}</span></td>
      <td style="color:var(--text-muted);">${min}</td>
      <td>${fmt(p.buying_price)}</td>
      <td>${fmt(p.selling_price)} <span style="font-size:10px;color:var(--accent-green);">(${profit_margin}%↑)</span></td>
      <td style="font-weight:600;">${fmt(qty * Number(p.buying_price || 0))}</td>
      <td>${stockStatus}</td>
      <td>
        <div style="display:flex;gap:6px;">
          <button class="btn btn-sm btn-outline" onclick='editProduct(${JSON.stringify(p)})'>✏️</button>
          <button class="btn btn-sm btn-outline" onclick="printProductQR('${p.id}', '${escape(p.name)}', '${escape(p.sku || '')}')" title="Print QR Code">🖨️</button>
          <button class="btn btn-sm btn-outline" onclick="viewProductMovements('${p.id}','${escape(p.name)}')">📋</button>
          <button class="btn btn-sm btn-danger" onclick="deleteProduct('${p.id}','${escape(p.name)}')">🗑️</button>
        </div>
      </td>
    </tr>`;
    }).join('');
}

function filterInventory() {
    const q = document.getElementById('inv-search').value.toLowerCase();
    const cat = document.getElementById('inv-category-filter').value;
    const stk = document.getElementById('inv-stock-filter').value;
    const filtered = State.products.filter(p => {
        if (p.active === false || p.active === 'FALSE') return false;
        if (q && !p.name?.toLowerCase().includes(q) && !p.sku?.toLowerCase().includes(q) && !p.category?.toLowerCase().includes(q)) return false;
        if (cat && p.category !== cat) return false;
        const qty = Number(p.quantity || 0), min = Number(p.min_stock || 5);
        if (stk === 'low' && !(qty > 0 && qty <= min)) return false;
        if (stk === 'out' && qty !== 0) return false;
        if (stk === 'ok' && qty <= min) return false;
        return true;
    });
    renderInventory(filtered);
}

function updateCategoryFilters() {
    const cats = [...new Set(State.products.filter(p => p.active !== false && p.active !== 'FALSE').map(p => p.category).filter(Boolean))];
    ['inv-category-filter', 'pos-category'].forEach(id => {
        const el = document.getElementById(id); if (!el) return;
        const cur = el.value;
        el.innerHTML = '<option value="">All Categories</option>' + cats.map(c => `<option value="${escape(c)}">${escape(c)}</option>`).join('');
        el.value = cur;
    });
}

function updateCategoryDatalist() {
    const cats = [...new Set(State.products.filter(p => p.active !== false && p.active !== 'FALSE').map(p => p.category).filter(Boolean))];
    const dl = document.getElementById('category-list'); if (!dl) return;
    dl.innerHTML = cats.map(c => `<option value="${escape(c)}">`).join('');
}

function openProductModal(product = null) {
    document.getElementById('product-modal-title').textContent = product ? 'Edit Product' : 'Add New Product';
    document.getElementById('pm-id').value = product?.id || '';
    document.getElementById('pm-name').value = product?.name || '';
    document.getElementById('pm-sku').value = product?.sku || '';
    document.getElementById('pm-category').value = product?.category || '';
    document.getElementById('pm-unit').value = product?.unit || 'pcs';
    document.getElementById('pm-buying-price').value = product?.buying_price || '';
    document.getElementById('pm-selling-price').value = product?.selling_price || '';
    document.getElementById('pm-quantity').value = product?.quantity || '0';
    document.getElementById('pm-min-stock').value = product?.min_stock || '5';
    document.getElementById('pm-expiry').value = product?.expiry_date || '';
    document.getElementById('pm-description').value = product?.description || '';
    openModal('product-modal-overlay');
}

function editProduct(p) { openProductModal(p); }

async function saveProduct() {
    const id = document.getElementById('pm-id').value;
    const name = document.getElementById('pm-name').value.trim();
    const bp = document.getElementById('pm-buying-price').value;
    const sp = document.getElementById('pm-selling-price').value;
    if (!name || !bp || !sp) { toast('Please fill all required fields', 'warning'); return; }
    const payload = {
        action: id ? 'updateProduct' : 'addProduct', id,
        name, sku: document.getElementById('pm-sku').value.trim(),
        category: document.getElementById('pm-category').value.trim(),
        unit: document.getElementById('pm-unit').value,
        buying_price: bp, selling_price: sp,
        quantity: document.getElementById('pm-quantity').value || 0,
        min_stock: document.getElementById('pm-min-stock').value || 5,
        expiry_date: document.getElementById('pm-expiry').value,
        description: document.getElementById('pm-description').value.trim(),
    };
    try {
        await api(payload);
        toast(id ? 'Product updated!' : 'Product added! ✅');
        closeModal('product-modal-overlay');
        await loadInventory();
        if (State.currentPage === 'pos') renderPOSGrid();
    } catch (err) { toast(err.message, 'error'); }
}

async function deleteProduct(id, name) {
    if (!confirm(`Delete "${name}"? This cannot be undone.`)) return;
    try {
        await api({ action: 'deleteProduct', id });
        toast('Product deleted');
        await loadInventory();
    } catch (err) { toast(err.message, 'error'); }
}

async function viewProductMovements(productId, productName) {
    try {
        State.movements = await api({ action: 'getMovements', product_id: productId });
        navigate('movements');
        document.getElementById('mov-search').value = productName;
        filterMovements();
    } catch (err) { toast('Failed to load movements', 'error'); }
}

function exportInventoryCSV() {
    const rows = [['SKU', 'Name', 'Category', 'Quantity', 'Unit', 'Min Stock', 'Buying Price', 'Selling Price', 'Stock Value'],
    ...State.products.filter(p => p.active !== false && p.active !== 'FALSE').map(p => [p.sku, p.name, p.category, p.quantity, p.unit, p.min_stock, p.buying_price, p.selling_price, (Number(p.quantity) * Number(p.buying_price)).toFixed(0)])];
    downloadCSV(rows, 'inventory_' + today() + '.csv');
}

// ============================================================
// POS — Point of Sale
// ============================================================
async function loadPOS() {
    if (!State.products.length) State.products = await api({ action: 'getProducts' });
    if (!State.customers.length) State.customers = await api({ action: 'getCustomers' });
    renderPOSGrid();
    populateCartCustomers();
    updateCategoryFilters();
}

function renderPOSGrid(products) {
    const list = products || State.products.filter(p => p.active !== false && p.active !== 'FALSE');
    const grid = document.getElementById('pos-product-grid');
    if (!list.length) { grid.innerHTML = '<div class="empty-state"><div class="empty-icon">📦</div><div class="empty-title">No products found</div></div>'; return; }
    grid.innerHTML = list.map(p => {
        const qty = Number(p.quantity || 0);
        const isOut = qty === 0;
        const isLow = qty > 0 && qty <= Number(p.min_stock || 5);
        return `<div class="product-tile ${isOut ? 'out-of-stock' : ''}" onclick="${isOut ? '' : `addToCart('${p.id}')`}">
      <div class="pt-name">${escape(p.name)}</div>
      <div class="pt-sku">${escape(p.sku || '')}</div>
      <div class="pt-price">${fmt(p.selling_price)}</div>
      <div class="pt-stock ${isOut ? 'out' : isLow ? 'low' : ''}">${isOut ? '❌ Out of stock' : isLow ? `⚠️ ${qty} left` : `✅ ${qty} in stock`}</div>
    </div>`;
    }).join('');
}

function filterPOSProducts() {
    const q = document.getElementById('pos-search').value.toLowerCase();
    const cat = document.getElementById('pos-category').value;
    const filtered = State.products.filter(p => {
        if (p.active === false || p.active === 'FALSE') return false;
        if (q && !p.name?.toLowerCase().includes(q) && !p.sku?.toLowerCase().includes(q)) return false;
        if (cat && p.category !== cat) return false;
        return true;
    });
    renderPOSGrid(filtered);
}

function addToCart(productId) {
    const p = State.products.find(x => x.id === productId);
    if (!p || Number(p.quantity) === 0) { toast('Out of stock!', 'warning'); return; }
    const existing = State.cart.find(i => i.product_id === productId);
    if (existing) {
        if (existing.qty >= Number(p.quantity)) { toast('Cannot exceed available stock!', 'warning'); return; }
        existing.qty++;
    } else {
        State.cart.push({ product_id: p.id, name: p.name, buying_price: Number(p.buying_price), selling_price: Number(p.selling_price), qty: 1, discount: 0 });
    }
    renderCart();
}

function renderCart() {
    const el = document.getElementById('cart-items');
    if (!State.cart.length) {
        el.innerHTML = '<div class="empty-state"><div class="empty-icon">🛒</div><div class="empty-title">Cart is empty</div><div class="empty-desc">Tap a product to add it</div></div>';
        updateCartTotals(); return;
    }
    el.innerHTML = State.cart.map((item, idx) => `
    <div class="cart-item">
      <div class="cart-item-top">
        <div class="cart-item-name">${escape(item.name)}</div>
        <button class="cart-item-remove" onclick="removeFromCart(${idx})">✕</button>
      </div>
      <div class="cart-item-controls">
        <button class="qty-btn" onclick="changeQty(${idx},-1)">−</button>
        <span class="qty-display">${item.qty}</span>
        <button class="qty-btn" onclick="changeQty(${idx},1)">+</button>
        <span style="font-size:11px;color:var(--text-muted);margin-left:4px;">@ ${fmt(item.selling_price)}</span>
        <span class="cart-item-price">${fmt(item.selling_price * item.qty)}</span>
      </div>
    </div>`).join('');
    updateCartTotals();
}

function changeQty(idx, delta) {
    const item = State.cart[idx];
    const p = State.products.find(x => x.id === item.product_id);
    const maxQty = p ? Number(p.quantity) : 999;
    item.qty = Math.max(1, Math.min(maxQty, item.qty + delta));
    renderCart();
}

function removeFromCart(idx) { State.cart.splice(idx, 1); renderCart(); }
function clearCart() { State.cart = []; renderCart(); document.getElementById('cart-discount').value = 0; }

function updateCartTotals() {
    const subtotal = State.cart.reduce((s, i) => s + i.selling_price * i.qty, 0);
    const discount = Number(document.getElementById('cart-discount').value || 0);
    const taxRate = Number(State.settings.tax_rate || 0) / 100;
    const tax = (subtotal - discount) * taxRate;
    const total = subtotal - discount + tax;
    document.getElementById('cart-subtotal').textContent = fmt(subtotal);
    document.getElementById('cart-tax').textContent = fmt(tax);
    document.getElementById('cart-total').textContent = fmt(total);
}

function populateCartCustomers() {
    const sel = document.getElementById('cart-customer'); if (!sel) return;
    const cur = sel.value;
    sel.innerHTML = '<option value="">Walk-in Customer</option>' +
        State.customers.map(c => `<option value="${c.id}">${escape(c.name)}${Number(c.outstanding_balance) > 0 ? ' (owes ' + fmt(c.outstanding_balance) + ')' : ''}</option>`).join('');
    sel.value = cur;
}

// Helper to populate datalists for searchable selection
function populateDatalists() {
    // Product datalists
    const products = State.products.filter(p => p.active !== false && p.active !== 'FALSE');
    const pOptions = products.map(p => `<option value="${escape(p.name)} (${escape(p.sku || 'No SKU')})" data-id="${p.id}">`).join('');

    ['pur-product-list', 'mov-product-list'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = pOptions;
    });

    // Supplier datalists
    const sOptions = State.suppliers.map(s => `<option value="${escape(s.name)}" data-id="${s.id}">`).join('');
    const sEl = document.getElementById('pur-supplier-list');
    if (sEl) sEl.innerHTML = sOptions;
}

async function processSale() {
    if (!State.cart.length) { toast('Cart is empty!', 'warning'); return; }
    const btn = document.getElementById('checkout-btn');
    const discount = Number(document.getElementById('cart-discount').value || 0);
    const payment = document.getElementById('cart-payment').value;
    const custSel = document.getElementById('cart-customer');
    const custId = custSel.value;
    const custName = custId ? custSel.options[custSel.selectedIndex].text.split(' (owes')[0] : 'Walk-in';
    const subtotal = State.cart.reduce((s, i) => s + i.selling_price * i.qty, 0);
    const taxRate = Number(State.settings.tax_rate || 0) / 100;
    const tax = (subtotal - discount) * taxRate;
    btn.disabled = true; btn.textContent = '⏳ Processing...';
    try {
        const result = await api({
            action: 'addSale',
            items: State.cart.map(i => ({ product_id: i.product_id, qty: i.qty, selling_price: i.selling_price, discount: 0 })),
            discount, tax, payment_method: payment, customer_id: custId, customer_name: custName,
            user: State.user?.name || 'cashier'
        });
        const cartSnapshot = [...State.cart];
        clearCart();
        showReceipt(result.id, custName, payment, subtotal, discount, tax, result.total, result.profit, cartSnapshot);
        toast('Sale complete! Profit: ' + fmt(result.profit) + ' 🎉', 'success');
    } catch (err) { toast(err.message, 'error'); }
    finally { btn.disabled = false; btn.textContent = '✅ Complete Sale'; }
}

function showReceipt(saleId, customer, payment, subtotal, discount, tax, total, profit, items) {
    const now = new Date();
    document.getElementById('receipt-content').innerHTML = `
    <div class="receipt">
      <div class="receipt-title">${escape(State.settings.shop_name || 'My Shop')}</div>
      <div class="receipt-info">Receipt #${String(saleId).substring(0, 12).toUpperCase()}<br>${now.toLocaleDateString()} ${now.toLocaleTimeString()}</div>
      <hr class="receipt-divider">
      <div class="receipt-row"><span>Customer:</span><span>${escape(customer)}</span></div>
      <div class="receipt-row"><span>Payment:</span><span>${payment.toUpperCase()}</span></div>
      <hr class="receipt-divider">
      ${(items || []).map(i => `<div class="receipt-row"><span>${escape(i.name)} x${i.qty}</span><span>${fmt(i.selling_price * i.qty)}</span></div>`).join('')}
      <hr class="receipt-divider">
      <div class="receipt-row"><span>Subtotal:</span><span>${fmt(subtotal)}</span></div>
      ${discount > 0 ? `<div class="receipt-row"><span>Discount:</span><span>-${fmt(discount)}</span></div>` : ''}
      ${tax > 0 ? `<div class="receipt-row"><span>Tax:</span><span>${fmt(tax)}</span></div>` : ''}
      <div class="receipt-row receipt-total"><span>TOTAL:</span><span>${fmt(total)}</span></div>
      <hr class="receipt-divider">
      <div style="text-align:center;font-size:11px;color:#666;margin-top:8px;">Thank you for your business!<br>Powered by ShopERP</div>
    </div>`;
    openModal('receipt-modal-overlay');
}

// ============================================================
// SALES HISTORY
// ============================================================
async function loadSales() {
    try {
        State.sales = await api({ action: 'getSales' });
        renderSales(State.sales);
        const tf = document.getElementById('sales-from');
        const tt = document.getElementById('sales-to');
        if (!tf.value) tf.value = monthStart();
        if (!tt.value) tt.value = today();
    } catch (err) { toast('Failed to load sales', 'error'); }
}

function renderSales(sales) {
    const tbody = document.getElementById('sales-tbody');
    if (!sales.length) { tbody.innerHTML = '<tr><td colspan="9"><div class="empty-state"><div class="empty-icon">🧾</div><div class="empty-title">No sales found</div></div></td></tr>'; return; }
    const sorted = [...sales].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
    tbody.innerHTML = sorted.map(s => `
    <tr>
      <td><div style="font-size:12px;">${fmtDate(s.date)}</div><div style="font-size:11px;color:var(--text-muted);">${fmtTime(s.date)}</div></td>
      <td><span style="font-size:11px;font-family:monospace;color:var(--accent-blue);">${String(s.id || '').substring(0, 12).toUpperCase()}</span></td>
      <td>${escape(s.customer_name || 'Walk-in')}</td>
      <td><span class="badge badge-gray">—</span></td>
      <td style="font-weight:600;">${fmt(s.total)}</td>
      <td style="color:var(--accent-green);font-weight:600;">${fmt(s.profit)}</td>
      <td><span class="badge ${s.payment_method === 'credit' ? 'badge-warning' : 'badge-blue'}">${String(s.payment_method || 'cash').toUpperCase()}</span></td>
      <td><span class="badge ${s.payment_status === 'paid' ? 'badge-success' : 'badge-warning'}">${String(s.payment_status || 'paid').toUpperCase()}</span></td>
      <td><button class="btn btn-sm btn-outline" onclick="viewSaleDetails('${s.id}')">👁 View</button></td>
    </tr>`).join('');
}

function filterSales() {
    const q = document.getElementById('sales-search').value.toLowerCase();
    const df = document.getElementById('sales-from').value;
    const dt = document.getElementById('sales-to').value;
    const filtered = State.sales.filter(s => {
        if (q && !String(s.id || '').toLowerCase().includes(q) && !String(s.customer_name || '').toLowerCase().includes(q)) return false;
        if (df && (s.date || '').substring(0, 10) < df) return false;
        if (dt && (s.date || '').substring(0, 10) > dt) return false;
        return true;
    });
    renderSales(filtered);
}

async function viewSaleDetails(saleId) {
    const items = await api({ action: 'getSaleItems', sale_id: saleId });
    const sale = State.sales.find(s => s.id === saleId);
    if (!sale) return;
    document.getElementById('receipt-content').innerHTML = `
    <div class="receipt">
      <div class="receipt-title">${escape(State.settings.shop_name || 'My Shop')}</div>
      <div class="receipt-info">Receipt #${String(saleId).substring(0, 12).toUpperCase()}<br>${fmtDate(sale.date)} ${fmtTime(sale.date)}</div>
      <hr class="receipt-divider">
      <div class="receipt-row"><span>Customer:</span><span>${escape(sale.customer_name || 'Walk-in')}</span></div>
      <div class="receipt-row"><span>Served by:</span><span>${escape(sale.user || '—')}</span></div>
      <hr class="receipt-divider">
      ${(items || []).map(i => `<div class="receipt-row"><span>${escape(i.product_name)} x${i.qty}</span><span>${fmt(i.total)}</span></div>`).join('')}
      <hr class="receipt-divider">
      <div class="receipt-row"><span>Subtotal:</span><span>${fmt(sale.subtotal)}</span></div>
      ${Number(sale.discount) > 0 ? `<div class="receipt-row"><span>Discount:</span><span>-${fmt(sale.discount)}</span></div>` : ''}
      ${Number(sale.tax) > 0 ? `<div class="receipt-row"><span>Tax:</span><span>${fmt(sale.tax)}</span></div>` : ''}
      <div class="receipt-row receipt-total"><span>TOTAL:</span><span>${fmt(sale.total)}</span></div>
      <div class="receipt-row" style="color:green;font-weight:700;"><span>Profit:</span><span>${fmt(sale.profit)}</span></div>
      <hr class="receipt-divider">
      <div style="text-align:center;font-size:11px;color:#666;">${sale.payment_method?.toUpperCase()}</div>
    </div>`;
    openModal('receipt-modal-overlay');
}

function exportSalesCSV() {
    const rows = [['Date', 'Receipt ID', 'Customer', 'Total', 'Profit', 'Payment', 'Status'],
    ...State.sales.map(s => [fmtDate(s.date), s.id, s.customer_name, s.total, s.profit, s.payment_method, s.payment_status])];
    downloadCSV(rows, 'sales_' + today() + '.csv');
}

// ============================================================
// PURCHASES
// ============================================================
async function loadPurchases() {
    try {
        State.purchases = await api({ action: 'getPurchases' });
        if (!State.suppliers.length) State.suppliers = await api({ action: 'getSuppliers' });
        renderPurchases(State.purchases);
        const tf = document.getElementById('pur-from');
        if (!tf.value) tf.value = monthStart();
        document.getElementById('pur-to').value = today();
    } catch (err) { toast('Failed to load purchases', 'error'); }
}

function renderPurchases(purchases) {
    const tbody = document.getElementById('purchases-tbody');
    if (!purchases.length) { tbody.innerHTML = '<tr><td colspan="8"><div class="empty-state"><div class="empty-icon">🚚</div><div class="empty-title">No purchases yet</div></div></td></tr>'; return; }
    const sorted = [...purchases].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
    tbody.innerHTML = sorted.map(p => `
    <tr>
      <td>${fmtDate(p.date || p.created_at)}</td>
      <td style="font-weight:600;">${escape(p.product_name)}</td>
      <td>${escape(p.supplier_name || '—')}</td>
      <td><strong>${p.qty}</strong> <span style="color:var(--text-muted);font-size:11px;">units</span></td>
      <td>${fmt(p.unit_cost)}</td>
      <td style="font-weight:700;color:var(--accent-amber);">${fmt(p.total_cost)}</td>
      <td><span class="badge badge-blue">${String(p.payment_method || 'cash').toUpperCase()}</span></td>
      <td><span class="badge ${p.payment_status === 'paid' ? 'badge-success' : 'badge-warning'}">${String(p.payment_status || 'paid').toUpperCase()}</span></td>
    </tr>`).join('');
}

function filterPurchases() {
    const q = document.getElementById('pur-search').value.toLowerCase();
    const df = document.getElementById('pur-from').value;
    const dt = document.getElementById('pur-to').value;
    const filtered = State.purchases.filter(p => {
        const d = (p.date || p.created_at || '').substring(0, 10);
        if (q && !String(p.product_name || '').toLowerCase().includes(q) && !String(p.supplier_name || '').toLowerCase().includes(q)) return false;
        if (df && d < df) return false;
        if (dt && d > dt) return false;
        return true;
    });
    renderPurchases(filtered);
}

function openPurchaseModal() {
    populateDatalists();
    document.getElementById('pur-product').value = '';
    document.getElementById('pur-supplier').value = '';
    document.getElementById('pur-date').value = today();
    document.getElementById('pur-qty').value = '';
    document.getElementById('pur-unit-cost').value = '';
    document.getElementById('pur-total').value = '';
    document.getElementById('pur-notes').value = '';
    openModal('purchase-modal-overlay');
}

function fillPurchaseProductInfo() {
    const inputVal = document.getElementById('pur-product').value;
    const p = State.products.find(x => `${x.name} (${x.sku || 'No SKU'})` === inputVal);
    if (p && p.buying_price) document.getElementById('pur-unit-cost').value = p.buying_price;
    calcPurchaseTotal();
}

function calcPurchaseTotal() {
    const qty = Number(document.getElementById('pur-qty').value || 0);
    const cost = Number(document.getElementById('pur-unit-cost').value || 0);
    document.getElementById('pur-total').value = (qty * cost).toFixed(0);
}

async function savePurchase() {
    const productVal = document.getElementById('pur-product').value;
    const p = State.products.find(x => `${x.name} (${x.sku || 'No SKU'})` === productVal);
    const qty = document.getElementById('pur-qty').value;
    const cost = document.getElementById('pur-unit-cost').value;
    if (!p || !qty || !cost) { toast('Please select a valid product and fill all fields', 'warning'); return; }

    const supplierVal = document.getElementById('pur-supplier').value;
    const s = State.suppliers.find(x => x.name === supplierVal);

    try {
        await api({
            action: 'addPurchase',
            product_id: p.id,
            product_name: p.name,
            supplier_id: s ? s.id : '',
            supplier_name: s ? s.name : supplierVal,
            qty,
            unit_cost: cost,
            payment_method: document.getElementById('pur-payment').value,
            payment_status: document.getElementById('pur-status').value,
            notes: document.getElementById('pur-notes').value,
            user: State.user?.name || ''
        });
        toast('Purchase recorded! Stock updated ✅');
        closeModal('purchase-modal-overlay');
        State.products = await api({ action: 'getProducts' });
        await loadPurchases();
    } catch (err) { toast(err.message, 'error'); }
}

// ============================================================
// EXPENSES
// ============================================================
async function loadExpenses() {
    try {
        State.expenses = await api({ action: 'getExpenses' });
        renderExpenses(State.expenses);
        renderExpenseSummary(State.expenses);
        const tf = document.getElementById('exp-from');
        if (!tf.value) tf.value = monthStart();
        document.getElementById('exp-to').value = today();
    } catch (err) { toast('Failed to load expenses', 'error'); }
}

function renderExpenses(expenses) {
    const tbody = document.getElementById('expenses-tbody');
    if (!expenses.length) { tbody.innerHTML = '<tr><td colspan="6"><div class="empty-state"><div class="empty-icon">💸</div><div class="empty-title">No expenses yet</div></div></td></tr>'; return; }
    const sorted = [...expenses].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
    tbody.innerHTML = sorted.map(e => `
    <tr>
      <td>${fmtDate(e.date || e.created_at)}</td>
      <td><span class="badge badge-purple">${escape(e.category)}</span></td>
      <td>${escape(e.description || '—')}</td>
      <td style="font-weight:700;color:var(--accent-red);">${fmt(e.amount)}</td>
      <td><span class="badge badge-blue">${String(e.payment_method || 'cash').toUpperCase()}</span></td>
      <td style="color:var(--text-muted);font-size:12px;">${escape(e.notes || '—')}</td>
    </tr>`).join('');
}

function renderExpenseSummary(expenses) {
    const cats = {};
    expenses.forEach(e => { cats[e.category] = (cats[e.category] || 0) + Number(e.amount || 0); });
    const sorted = Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const icons = { Rent: '🏢', Transport: '🚗', Salary: '👷', Electricity: '💡', Internet: '📶', Supplies: '🗃️', Miscellaneous: '📋', Marketing: '📣', Repair: '🔧' };
    const colors = ['blue', 'purple', 'amber'];
    document.getElementById('expense-summary').innerHTML = sorted.map(([cat, amt], i) => `
    <div class="stat-card ${colors[i] || 'blue'}">
      <div class="stat-icon ${colors[i] || 'blue'}">${icons[cat] || '💸'}</div>
      <div class="stat-label">${escape(cat)}</div>
      <div class="stat-value" style="font-size:20px;">${fmt(amt)}</div>
    </div>`).join('') || '<div style="grid-column:1/-1;text-align:center;color:var(--text-muted);padding:20px;">No expenses this period</div>';
}

function filterExpenses() {
    const q = document.getElementById('exp-search').value.toLowerCase();
    const df = document.getElementById('exp-from').value;
    const dt = document.getElementById('exp-to').value;
    const cat = document.getElementById('exp-cat-filter').value;
    const filtered = State.expenses.filter(e => {
        const d = (e.date || e.created_at || '').substring(0, 10);
        if (q && !String(e.description || '').toLowerCase().includes(q) && !String(e.category || '').toLowerCase().includes(q)) return false;
        if (df && d < df) return false;
        if (dt && d > dt) return false;
        if (cat && e.category !== cat) return false;
        return true;
    });
    renderExpenses(filtered);
    renderExpenseSummary(filtered);
}

function openExpenseModal() {
    document.getElementById('exp-date').value = today();
    document.getElementById('exp-amount').value = '';
    document.getElementById('exp-description').value = '';
    document.getElementById('exp-notes').value = '';
    openModal('expense-modal-overlay');
}

async function saveExpense() {
    const amount = document.getElementById('exp-amount').value;
    const cat = document.getElementById('exp-category').value;
    if (!amount || !cat) { toast('Fill required fields', 'warning'); return; }
    try {
        await api({ action: 'addExpense', category: cat, amount, date: document.getElementById('exp-date').value, description: document.getElementById('exp-description').value, payment_method: document.getElementById('exp-payment').value, notes: document.getElementById('exp-notes').value, user: State.user?.name || '' });
        toast('Expense recorded! ✅');
        closeModal('expense-modal-overlay');
        await loadExpenses();
    } catch (err) { toast(err.message, 'error'); }
}

// ============================================================
// CUSTOMERS
// ============================================================
async function loadCustomers() {
    try {
        State.customers = await api({ action: 'getCustomers' });
        renderCustomers(State.customers);
        populateCartCustomers();
    } catch (err) { toast('Failed to load customers', 'error'); }
}

function renderCustomers(customers) {
    const tbody = document.getElementById('customers-tbody');
    if (!customers.length) { tbody.innerHTML = '<tr><td colspan="8"><div class="empty-state"><div class="empty-icon">👥</div><div class="empty-title">No customers yet</div></div></td></tr>'; return; }
    tbody.innerHTML = customers.map(c => {
        const outstanding = Number(c.outstanding_balance || 0);
        return `<tr>
      <td><div style="font-weight:600;">${escape(c.name)}</div></td>
      <td>${escape(c.phone || '—')}</td>
      <td>${escape(c.email || '—')}</td>
      <td style="font-weight:600;">${fmt(c.total_purchases || 0)}</td>
      <td style="font-weight:700;color:${outstanding > 0 ? 'var(--accent-red)' : 'var(--accent-green)'};">${fmt(outstanding)}</td>
      <td>${fmt(c.credit_limit || 0)}</td>
      <td><span class="badge ${outstanding > 0 ? 'badge-warning' : 'badge-success'}">${outstanding > 0 ? 'Has Debt' : 'Clear'}</span></td>
      <td>
        <div style="display:flex;gap:6px;">
          <button class="btn btn-sm btn-outline" onclick='editCustomer(${JSON.stringify(c)})'>✏️</button>
          ${outstanding > 0 ? `<button class="btn btn-sm btn-success" onclick="markPaid('${c.id}',${outstanding})">💵 Pay</button>` : ''}
        </div>
      </td>
    </tr>`;
    }).join('');
}

function filterCustomers() {
    const q = document.getElementById('cust-search').value.toLowerCase();
    renderCustomers(State.customers.filter(c => !q || String(c.name || '').toLowerCase().includes(q) || String(c.phone || '').includes(q)));
}

function openCustomerModal(c) {
    document.getElementById('customer-modal-title').textContent = c ? 'Edit Customer' : 'Add Customer';
    document.getElementById('cm-id').value = c?.id || '';
    document.getElementById('cm-name').value = c?.name || '';
    document.getElementById('cm-phone').value = c?.phone || '';
    document.getElementById('cm-email').value = c?.email || '';
    document.getElementById('cm-credit-limit').value = c?.credit_limit || '';
    document.getElementById('cm-address').value = c?.address || '';
    document.getElementById('cm-notes').value = c?.notes || '';
    openModal('customer-modal-overlay');
}

function editCustomer(c) { openCustomerModal(c); }

async function saveCustomer() {
    const name = document.getElementById('cm-name').value.trim();
    if (!name) { toast('Name is required', 'warning'); return; }
    const id = document.getElementById('cm-id').value;
    try {
        await api({ action: id ? 'updateCustomer' : 'addCustomer', id, name, phone: document.getElementById('cm-phone').value, email: document.getElementById('cm-email').value, credit_limit: document.getElementById('cm-credit-limit').value || 0, address: document.getElementById('cm-address').value, notes: document.getElementById('cm-notes').value });
        toast(id ? 'Customer updated!' : 'Customer added! ✅');
        closeModal('customer-modal-overlay');
        await loadCustomers();
    } catch (err) { toast(err.message, 'error'); }
}

async function markPaid(customerId, amount) {
    if (!confirm('Mark ' + fmt(amount) + ' as paid and clear outstanding balance?')) return;
    try {
        await api({ action: 'updateCustomer', id: customerId, outstanding_balance: 0 });
        toast('Payment recorded! Balance cleared ✅');
        await loadCustomers();
    } catch (err) { toast(err.message, 'error'); }
}

// ============================================================
// SUPPLIERS
// ============================================================
async function loadSuppliers() {
    try {
        State.suppliers = await api({ action: 'getSuppliers' });
        renderSuppliers(State.suppliers);
    } catch (err) { toast('Failed to load suppliers', 'error'); }
}

function renderSuppliers(suppliers) {
    const tbody = document.getElementById('suppliers-tbody');
    if (!suppliers.length) { tbody.innerHTML = '<tr><td colspan="6"><div class="empty-state"><div class="empty-icon">🏭</div><div class="empty-title">No suppliers yet</div></div></td></tr>'; return; }
    tbody.innerHTML = suppliers.map(s => `
    <tr>
      <td><div style="font-weight:600;">${escape(s.name)}</div></td>
      <td>${escape(s.phone || '—')}</td>
      <td>${escape(s.email || '—')}</td>
      <td>${escape(s.contact_person || '—')}</td>
      <td>${escape(s.address || '—')}</td>
      <td><button class="btn btn-sm btn-outline" onclick='editSupplier(${JSON.stringify(s)})'>✏️</button></td>
    </tr>`).join('');
}

function filterSuppliers() {
    const q = document.getElementById('sup-search').value.toLowerCase();
    renderSuppliers(State.suppliers.filter(s => !q || String(s.name || '').toLowerCase().includes(q) || String(s.phone || '').includes(q)));
}

function openSupplierModal(s) {
    document.getElementById('sm-name').value = s?.name || '';
    document.getElementById('sm-phone').value = s?.phone || '';
    document.getElementById('sm-email').value = s?.email || '';
    document.getElementById('sm-contact').value = s?.contact_person || '';
    document.getElementById('sm-address').value = s?.address || '';
    document.getElementById('sm-notes').value = s?.notes || '';
    openModal('supplier-modal-overlay');
}

function editSupplier(s) { openSupplierModal(s); }

async function saveSupplier() {
    const name = document.getElementById('sm-name').value.trim();
    if (!name) { toast('Name is required', 'warning'); return; }
    try {
        await api({ action: 'addSupplier', name, phone: document.getElementById('sm-phone').value, email: document.getElementById('sm-email').value, contact_person: document.getElementById('sm-contact').value, address: document.getElementById('sm-address').value, notes: document.getElementById('sm-notes').value });
        toast('Supplier added! ✅');
        closeModal('supplier-modal-overlay');
        await loadSuppliers();
    } catch (err) { toast(err.message, 'error'); }
}

// ============================================================
// STOCK MOVEMENTS
// ============================================================
async function loadMovements() {
    try {
        State.movements = await api({ action: 'getMovements' });
        renderMovements(State.movements);
    } catch (err) { toast('Failed to load movements', 'error'); }
}

function renderMovements(movements) {
    const tbody = document.getElementById('movements-tbody');
    if (!movements.length) { tbody.innerHTML = '<tr><td colspan="8"><div class="empty-state"><div class="empty-icon">🔄</div><div class="empty-title">No movements yet</div></div></td></tr>'; return; }
    const sorted = [...movements].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
    const typeBadge = { SALE: 'badge-blue', PURCHASE: 'badge-success', ADJUSTMENT: 'badge-purple', RETURN: 'badge-cyan', DAMAGE: 'badge-danger', TRANSFER: 'badge-warning' };
    tbody.innerHTML = sorted.map(m => `
    <tr>
      <td><div style="font-size:12px;">${fmtDate(m.date || m.created_at)}</div><div style="font-size:10px;color:var(--text-muted);">${fmtTime(m.date || m.created_at)}</div></td>
      <td style="font-weight:600;">${escape(m.product_name)}</td>
      <td><span class="badge ${typeBadge[m.type] || 'badge-gray'}">${escape(m.type || '—')}</span></td>
      <td style="color:var(--text-muted);">${m.qty_before}</td>
      <td style="font-weight:700;color:${Number(m.qty_change) > 0 ? 'var(--accent-green)' : 'var(--accent-red)'};">${Number(m.qty_change) > 0 ? '+' : ''}${m.qty_change}</td>
      <td style="font-weight:700;">${m.qty_after}</td>
      <td style="font-size:12px;">${escape(m.reason || '—')}</td>
      <td style="font-size:12px;color:var(--text-muted);">${escape(m.user || '—')}</td>
    </tr>`).join('');
}

function filterMovements() {
    const q = document.getElementById('mov-search').value.toLowerCase();
    const type = document.getElementById('mov-type-filter').value;
    renderMovements(State.movements.filter(m => {
        if (q && !String(m.product_name || '').toLowerCase().includes(q) && !String(m.reason || '').toLowerCase().includes(q)) return false;
        if (type && m.type !== type) return false;
        return true;
    }));
}

function openManualMovementModal() {
    populateDatalists();
    document.getElementById('mov-product').value = '';
    document.getElementById('mov-qty').value = '';
    document.getElementById('mov-reason').value = '';
    openModal('movement-modal-overlay');
}

async function saveManualMovement() {
    const productVal = document.getElementById('mov-product').value;
    const p = State.products.find(x => `${x.name} (${x.sku || 'No SKU'})` === productVal);
    const qty = document.getElementById('mov-qty').value;
    const type = document.getElementById('mov-type').value;
    const reason = document.getElementById('mov-reason').value.trim();
    if (!p || !qty || !reason) { toast('Please select a valid product and fill all fields', 'warning'); return; }
    try {
        await api({ action: 'addMovement', product_id: p.id, qty_change: Number(qty), type, reason, user: State.user?.name || '' });
        toast('Stock adjustment saved! ✅');
        closeModal('movement-modal-overlay');
        State.products = await api({ action: 'getProducts' });
        await loadMovements();
    } catch (err) { toast(err.message, 'error'); }
}

// ============================================================
// REPORTS
// ============================================================
async function generateReport() {
    const df = document.getElementById('rep-from').value;
    const dt = document.getElementById('rep-to').value;
    if (!df || !dt) { toast('Select date range first', 'warning'); return; }
    try {
        const report = await api({ action: 'getProfitLoss', date_from: df, date_to: dt });
        document.getElementById('report-placeholder').style.display = 'none';
        document.getElementById('report-stats').style.display = 'grid';
        document.getElementById('report-charts-row').style.display = 'grid';
        document.getElementById('report-details-card').style.display = 'block';
        document.getElementById('report-period').textContent = fmtDate(df) + ' – ' + fmtDate(dt);

        document.getElementById('report-stats').innerHTML = `
      <div class="stat-card blue"><div class="stat-icon blue">💰</div><div class="stat-label">Revenue</div><div class="stat-value" style="font-size:20px;">${fmt(report.revenue)}</div><div style="font-size:12px;color:var(--text-muted);">${report.sales_count} sales</div></div>
      <div class="stat-card amber"><div class="stat-icon amber">🏭</div><div class="stat-label">Cost of Goods</div><div class="stat-value" style="font-size:20px;">${fmt(report.cogs)}</div></div>
      <div class="stat-card green"><div class="stat-icon green">📈</div><div class="stat-label">Gross Profit</div><div class="stat-value" style="font-size:20px;">${fmt(report.gross_profit)}</div><div style="font-size:12px;color:var(--accent-green);">${report.revenue > 0 ? ((report.gross_profit / report.revenue) * 100).toFixed(1) + '% margin' : ''}</div></div>
      <div class="stat-card red"><div class="stat-icon red">💸</div><div class="stat-label">Total Expenses</div><div class="stat-value" style="font-size:20px;">${fmt(report.total_expenses)}</div></div>
      <div class="stat-card ${report.net_profit >= 0 ? 'green' : 'red'}" style="grid-column:span 2;"><div class="stat-icon ${report.net_profit >= 0 ? 'green' : 'red'}">${report.net_profit >= 0 ? '🎯' : '⚠️'}</div><div class="stat-label">NET PROFIT</div><div class="stat-value" style="font-size:28px;">${fmt(report.net_profit)}</div></div>`;

        const maxPL = Math.max(report.revenue, report.cogs, report.gross_profit, report.total_expenses, Math.abs(report.net_profit), 1);
        document.getElementById('pl-chart').innerHTML = `<div style="display:flex;flex-direction:column;gap:10px;">` +
            [['Revenue', report.revenue, 'var(--accent-blue)'], ['COGS', report.cogs, 'var(--accent-amber)'], ['Gross Profit', report.gross_profit, 'var(--accent-cyan)'], ['Expenses', report.total_expenses, 'var(--accent-red)'], ['Net Profit', report.net_profit, report.net_profit >= 0 ? 'var(--accent-green)' : 'var(--accent-red)']].map(([label, val, color]) => `
        <div>
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;"><span style="color:var(--text-secondary);">${label}</span><span style="font-weight:700;color:${color};">${fmt(val)}</span></div>
          <div class="progress-bar"><div class="progress-fill" style="width:${Math.max(2, (Math.abs(val) / maxPL * 100)).toFixed(0)}%;background:${color};"></div></div>
        </div>`).join('') + `</div>`;

        const expCat = report.expense_by_category || {};
        const totalExp = Object.values(expCat).reduce((s, v) => s + v, 0) || 1;
        document.getElementById('expense-chart').innerHTML = Object.keys(expCat).length ? `<div style="display:flex;flex-direction:column;gap:8px;">` +
            Object.entries(expCat).sort((a, b) => b[1] - a[1]).map(([cat, amt]) => `
        <div>
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:3px;"><span style="color:var(--text-secondary);">${escape(cat)}</span><span style="font-weight:600;">${fmt(amt)} (${((amt / totalExp) * 100).toFixed(0)}%)</span></div>
          <div class="progress-bar"><div class="progress-fill" style="width:${((amt / totalExp) * 100).toFixed(0)}%;background:var(--accent-purple);"></div></div>
        </div>`).join('') + `</div>` : '<div class="empty-state" style="padding:20px;"><div class="empty-title">No expenses in period</div></div>';

        document.getElementById('report-details').innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;">
        <div>
          <div style="font-weight:700;margin-bottom:12px;color:var(--text-secondary);font-size:13px;text-transform:uppercase;">Income Statement</div>
          <table style="width:100%;font-size:13px;border-collapse:collapse;">
            ${[['Revenue', report.revenue, 'var(--accent-blue)'], ['Cost of Goods Sold', report.cogs, 'var(--accent-amber)'], ['Gross Profit', report.gross_profit, 'var(--accent-cyan)'], ['Operating Expenses', report.total_expenses, 'var(--accent-red)'], ['NET PROFIT', report.net_profit, report.net_profit >= 0 ? 'var(--accent-green)' : 'var(--accent-red)']].map(([l, v, c], i) => `
              <tr style="${[2, 4].includes(i) ? 'border-top:1px solid var(--border-color);' : ''}border-bottom:1px solid rgba(255,255,255,0.04);">
                <td style="padding:9px 0;color:var(--text-secondary);font-weight:${i === 4 ? 700 : 400};">${l}</td>
                <td style="text-align:right;padding:9px 0;font-weight:${i === 4 ? 800 : 600};color:${c};">${fmt(v)}</td>
              </tr>`).join('')}
          </table>
        </div>
        <div>
          <div style="font-weight:700;margin-bottom:12px;color:var(--text-secondary);font-size:13px;text-transform:uppercase;">Expense Breakdown</div>
          <table style="width:100%;font-size:13px;border-collapse:collapse;">
            ${Object.entries(expCat).sort((a, b) => b[1] - a[1]).map(([cat, amt]) => `
              <tr style="border-bottom:1px solid rgba(255,255,255,0.04);">
                <td style="padding:9px 0;color:var(--text-secondary);">${escape(cat)}</td>
                <td style="text-align:right;padding:9px 0;font-weight:600;color:var(--accent-red);">${fmt(amt)}</td>
              </tr>`).join('') || '<tr><td colspan="2" style="text-align:center;color:var(--text-muted);padding:20px;">No expenses</td></tr>'}
          </table>
        </div>
      </div>`;
    } catch (err) { toast('Failed to generate report: ' + err.message, 'error'); }
}

function printReport() { window.print(); }

function exportReportCSV() {
    const from = document.getElementById('rep-from').value;
    const to = document.getElementById('rep-to').value;
    const sr = State.sales.filter(s => (s.date || '').substring(0, 10) >= from && (s.date || '').substring(0, 10) <= to);
    const er = State.expenses.filter(e => (e.date || e.created_at || '').substring(0, 10) >= from && (e.date || e.created_at || '').substring(0, 10) <= to);
    const rows = [['Type', 'Date', 'Description', 'Amount', 'Category'],
    ...sr.map(s => ['SALE', fmtDate(s.date), 'Sale to ' + s.customer_name, s.total, 'Sales']),
    ...er.map(e => ['EXPENSE', fmtDate(e.date), e.description || e.category, e.amount, e.category])];
    downloadCSV(rows, 'report_' + from + '_to_' + to + '.csv');
}

// ============================================================
// SETTINGS
// ============================================================
function loadSettingsPage() {
    document.getElementById('set-shop-name').value = State.settings.shop_name || '';
    document.getElementById('set-currency').value = State.settings.currency || 'TZS';
    document.getElementById('set-tax-rate').value = State.settings.tax_rate || 0;
}

function saveSettings() {
    State.settings.shop_name = document.getElementById('set-shop-name').value.trim() || 'My Shop';
    State.settings.currency = document.getElementById('set-currency').value;
    State.settings.tax_rate = Number(document.getElementById('set-tax-rate').value || 0);
    document.getElementById('shop-name-display').textContent = State.settings.shop_name;
    localStorage.setItem('shopERP_settings', JSON.stringify(State.settings));
    toast('Settings saved! ✅');
}

async function runSetup() {
    const btns = document.querySelectorAll('#page-settings .btn-amber');
    btns.forEach(b => { b.disabled = true; b.textContent = '⏳ Setting up...'; });
    try {
        const res = await api({ action: 'setupSheets' });
        document.getElementById('setup-result').innerHTML = `<div style="padding:12px;background:rgba(16,185,129,0.1);border:1px solid var(--accent-green);border-radius:8px;color:var(--accent-green);font-size:13px;">✅ ${res.message}</div>`;
        toast('Google Sheets initialized! 🚀');
    } catch (err) {
        document.getElementById('setup-result').innerHTML = `<div style="padding:12px;background:rgba(239,68,68,0.1);border:1px solid var(--accent-red);border-radius:8px;color:var(--accent-red);font-size:13px;">❌ ${err.message}</div>`;
    } finally { btns.forEach(b => { b.disabled = false; b.textContent = '🚀 Initialize Google Sheets'; }); }
}

async function testConnection() {
    if (SCRIPT_URL === 'YOUR_APPS_SCRIPT_URL_HERE' || SCRIPT_URL.includes('AKfycbx...')) {
        toast('Please update SCRIPT_URL with your own deployment URL from Apps Script.', 'warning');
        return;
    }
    toast('Testing connection...', 'info');
    try {
        const resp = await fetch(SCRIPT_URL, {
            method: 'POST',
            mode: 'cors',
            body: JSON.stringify({ action: 'getProducts' })
        });

        if (!resp.ok) {
            throw new Error(`HTTP Error ${resp.status}: ${resp.statusText}`);
        }

        const data = await resp.json();
        if (data.success) {
            toast('✅ Connected successfully!', 'success');
        } else {
            toast('❌ Server Error: ' + data.error, 'error');
        }
    } catch (err) {
        console.error('Connection test failed:', err);
        toast('📡 Connection Failed. 1. Check if SCRIPT_URL is correct. 2. Ensure Apps Script is deployed as "Anyone".', 'error', 7000);
    }
}


// ============================================================
// SIDEBAR / MOBILE
// ============================================================
function toggleSidebar() {
    document.getElementById('sidebar').classList.toggle('mobile-open');
    document.getElementById('sidebar-overlay').classList.toggle('show');
}
function closeSidebar() {
    document.getElementById('sidebar').classList.remove('mobile-open');
    document.getElementById('sidebar-overlay').classList.remove('show');
}

// ============================================================
// QR CODE & BARCODE SCANNER
// ============================================================
let html5QrcodeScanner = null;
let currentScannerTargetId = null;

function openScanner(targetInputId) {
    currentScannerTargetId = targetInputId;
    openModal('scanner-modal-overlay');
    if (!html5QrcodeScanner) {
        html5QrcodeScanner = new Html5QrcodeScanner(
            "reader",
            { fps: 10, qrbox: { width: 250, height: 250 } },
            /* verbose= */ false);
    }
    html5QrcodeScanner.render(onScanSuccess, onScanFailure);
}

function closeScanner() {
    closeModal('scanner-modal-overlay');
    if (html5QrcodeScanner) {
        html5QrcodeScanner.clear().catch(error => {
            console.error("Failed to clear html5QrcodeScanner. ", error);
        });
    }
}

function onScanSuccess(decodedText, decodedResult) {
    if (currentScannerTargetId) {
        const input = document.getElementById(currentScannerTargetId);
        if (input) {
            input.value = decodedText;
            input.dispatchEvent(new Event('change'));
            input.dispatchEvent(new Event('input'));
        }
    }
    toast('Scanned: ' + decodedText, 'success', 2000);

    // Play subtle beep sound on success scan
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        const ctx = new AudioContext();
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = 830.6;
        o.connect(g); g.connect(ctx.destination);
        o.start(); g.gain.exponentialRampToValueAtTime(0.00001, ctx.currentTime + 0.1); o.stop(ctx.currentTime + 0.1);
    } catch (e) { }

    closeScanner();
}

function onScanFailure(error) {
    // Intentionally left blank. Emits frequently during scanning.
}

// ============================================================
// QR CODE GENERATOR
// ============================================================
let qrcodeInstance = null;

function printProductQR(id, name, sku) {
    const finalSku = (sku && sku !== 'undefined') ? sku : '';
    if (!finalSku) {
        toast('Product must have an SKU to generate a QR/Barcode.', 'warning');
        return;
    }

    document.getElementById('qr-product-name').textContent = unescape(name);
    document.getElementById('qr-product-sku').textContent = 'SKU: ' + finalSku;

    const container = document.getElementById('qrcode-container');
    container.innerHTML = ''; // Clear previous

    qrcodeInstance = new QRCode(container, {
        text: finalSku,
        width: 150,
        height: 150,
        colorDark: "#000000",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.H
    });

    openModal('qr-modal-overlay');
}

function printQRCode() {
    window.print();
}

// ============================================================
// UTILITIES
// ============================================================
function downloadCSV(rows, filename) {
    const csv = rows.map(r => r.map(c => '"' + String(c || '').replace(/"/g, '""') + '"').join(',')).join('\n');
    const a = document.createElement('a');
    a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent('\uFEFF' + csv);
    a.download = filename;
    a.click();
}

function updateHeaderDate() {
    const el = document.getElementById('header-date');
    if (el) el.textContent = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
}

// ============================================================
// INIT
// ============================================================
window.addEventListener('DOMContentLoaded', () => {
    const saved = localStorage.getItem('shopERP_settings');
    if (saved) { try { Object.assign(State.settings, JSON.parse(saved)); } catch (e) { } }
    updateHeaderDate();
    setInterval(updateHeaderDate, 60000);
    setTimeout(() => {
        document.getElementById('global-loader').style.display = 'none';
        document.getElementById('login-page').style.display = 'flex';
    }, 800);
});
