// ============================================================
// ShopERP - Google Apps Script Backend
// Version: 1.0.0 | Date: 2026-05-28
// ============================================================

const SPREADSHEET_ID = '1UiiHg7FBACwOsZfA6ykE_tPQw5NVkUbpP8F3wzO-L2E'; 

function getSS() {
  try {
    return SpreadsheetApp.openById(SPREADSHEET_ID);
  } catch (e) {
    throw new Error("Could not open Spreadsheet. Check SPREADSHEET_ID and Authorize the script. Details: " + e.message);
  }
}

// ---- Sheet Names ----
const SHEETS = {
  PRODUCTS:       'Products',
  SALES:          'Sales',
  SALE_ITEMS:     'SaleItems',
  PURCHASES:      'Purchases',
  EXPENSES:       'Expenses',
  CUSTOMERS:      'Customers',
  SUPPLIERS:      'Suppliers',
  STOCK_MOVEMENTS:'StockMovements',
  USERS:          'Users',
  SETTINGS:       'Settings'
};

// ============================================================
// HTTP ENTRY POINT
// ============================================================
function doGet(e) {
  return handleRequest(e);
}
function doPost(e) {
  return handleRequest(e);
}

function handleRequest(e) {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  };
  try {
    let params = {};
    if (e.postData && e.postData.contents) {
      params = JSON.parse(e.postData.contents);
    } else if (e.parameter) {
      params = e.parameter;
    }
    const action = params.action || e.parameter?.action;
    let result = dispatch(action, params);
    return ContentService.createTextOutput(JSON.stringify({ success: true, data: result }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ success: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function dispatch(action, params) {
  switch (action) {
    // Auth
    case 'login':           return login(params);
    // Products
    case 'getProducts':     return getProducts();
    case 'addProduct':      return addProduct(params);
    case 'updateProduct':   return updateProduct(params);
    case 'deleteProduct':   return deleteProduct(params);
    // Sales
    case 'getSales':        return getSales(params);
    case 'addSale':         return addSale(params);
    case 'getSaleItems':    return getSaleItems(params);
    // Purchases
    case 'getPurchases':    return getPurchases(params);
    case 'addPurchase':     return addPurchase(params);
    // Expenses
    case 'getExpenses':     return getExpenses(params);
    case 'addExpense':      return addExpense(params);
    // Customers
    case 'getCustomers':    return getCustomers();
    case 'addCustomer':     return addCustomer(params);
    case 'updateCustomer':  return updateCustomer(params);
    // Suppliers
    case 'getSuppliers':    return getSuppliers();
    case 'addSupplier':     return addSupplier(params);
    // Stock Movements
    case 'getMovements':    return getMovements(params);
    case 'addMovement':     return addMovement(params);
    // Dashboard
    case 'getDashboard':    return getDashboard();
    // Reports
    case 'getProfitLoss':   return getProfitLoss(params);
    // Setup
    case 'setupSheets':     return setupSheets();
    default: throw new Error('Unknown action: ' + action);
  }
}

// ============================================================
// SETUP - Initialize all sheets with headers
// ============================================================
function setupSheets() {
  const schemas = {
    [SHEETS.PRODUCTS]: ['id','name','sku','category','supplier_id','buying_price','selling_price','quantity','min_stock','unit','expiry_date','description','active','created_at'],
    [SHEETS.SALES]: ['id','date','customer_id','customer_name','subtotal','discount','tax','total','payment_method','payment_status','notes','user','profit','created_at'],
    [SHEETS.SALE_ITEMS]: ['id','sale_id','product_id','product_name','qty','buying_price','selling_price','discount','total','profit'],
    [SHEETS.PURCHASES]: ['id','date','supplier_id','supplier_name','product_id','product_name','qty','unit_cost','total_cost','payment_status','payment_method','notes','user','created_at'],
    [SHEETS.EXPENSES]: ['id','date','category','description','amount','payment_method','notes','user','created_at'],
    [SHEETS.CUSTOMERS]: ['id','name','phone','email','address','credit_limit','outstanding_balance','total_purchases','notes','created_at'],
    [SHEETS.SUPPLIERS]: ['id','name','phone','email','address','contact_person','notes','created_at'],
    [SHEETS.STOCK_MOVEMENTS]: ['id','date','product_id','product_name','type','qty_before','qty_change','qty_after','reason','user','reference_id','created_at'],
    [SHEETS.USERS]: ['id','name','email','password','role','active','last_login','created_at'],
    [SHEETS.SETTINGS]: ['key','value','updated_at']
  };

  for (const [name, headers] of Object.entries(schemas)) {
    let ss = getSS();
    let sheet = ss.getSheetByName(name);
    if (!sheet) sheet = ss.insertSheet(name);
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length).setBackground('#1a237e').setFontColor('#ffffff').setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
  }

  // Seed default admin user
  const usersSheet = getSS().getSheetByName(SHEETS.USERS);
  if (usersSheet.getLastRow() <= 1) {
    usersSheet.appendRow([genId(), 'Admin', 'admin@shop.com', hashPassword('admin123'), 'admin', true, '', new Date().toISOString()]);
    usersSheet.appendRow([genId(), 'Cashier', 'cashier@shop.com', hashPassword('cashier123'), 'cashier', true, '', new Date().toISOString()]);
    usersSheet.appendRow([genId(), 'Manager', 'manager@shop.com', hashPassword('manager123'), 'manager', true, '', new Date().toISOString()]);
  }

  // Seed sample settings
  const settingsSheet = getSS().getSheetByName(SHEETS.SETTINGS);
  if (settingsSheet.getLastRow() <= 1) {
    settingsSheet.appendRow(['shop_name', 'My Shop', new Date().toISOString()]);
    settingsSheet.appendRow(['currency', 'TZS', new Date().toISOString()]);
    settingsSheet.appendRow(['tax_rate', '0', new Date().toISOString()]);
  }

  return { message: 'All sheets created successfully!' };
}

// ============================================================
// AUTH
// ============================================================
function login(params) {
  const sheet = getSS().getSheetByName(SHEETS.USERS);
  const rows = sheetToObjects(sheet);
  const user = rows.find(r => r.email === params.email && r.active === true || r.active === 'TRUE');
  if (!user) throw new Error('User not found or inactive');
  if (user.password !== hashPassword(params.password)) throw new Error('Invalid password');
  // Update last login
  updateRowById(sheet, user.id, { last_login: new Date().toISOString() });
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

function hashPassword(pwd) {
  // Simple hash (use a proper hashing in production)
  let hash = 0;
  for (let i = 0; i < pwd.length; i++) {
    const char = pwd.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return 'h_' + Math.abs(hash).toString(16);
}

// ============================================================
// PRODUCTS
// ============================================================
function getProducts() {
  const sheet = getSS().getSheetByName(SHEETS.PRODUCTS);
  return sheetToObjects(sheet).filter(r => r.active !== 'FALSE' && r.active !== false);
}

function addProduct(params) {
  const sheet = getSS().getSheetByName(SHEETS.PRODUCTS);
  const id = genId();
  const now = new Date().toISOString();
  sheet.appendRow([
    id, params.name, params.sku || genSKU(params.name), params.category, params.supplier_id || '',
    Number(params.buying_price), Number(params.selling_price), Number(params.quantity || 0),
    Number(params.min_stock || 5), params.unit || 'pcs',
    params.expiry_date || '', params.description || '', true, now
  ]);
  return { id };
}

function updateProduct(params) {
  const sheet = getSS().getSheetByName(SHEETS.PRODUCTS);
  return updateRowById(sheet, params.id, params);
}

function deleteProduct(params) {
  const sheet = getSS().getSheetByName(SHEETS.PRODUCTS);
  return updateRowById(sheet, params.id, { active: false });
}

// ============================================================
// SALES
// ============================================================
function getSales(params) {
  const sheet = getSS().getSheetByName(SHEETS.SALES);
  let rows = sheetToObjects(sheet);
  if (params.date_from) rows = rows.filter(r => r.date >= params.date_from);
  if (params.date_to)   rows = rows.filter(r => r.date <= params.date_to);
  return rows;
}

function addSale(params) {
  const ss = getSS();
  const salesSheet = ss.getSheetByName(SHEETS.SALES);
  const saleItemsSheet = ss.getSheetByName(SHEETS.SALE_ITEMS);
  const productsSheet = ss.getSheetByName(SHEETS.PRODUCTS);
  const movementsSheet = ss.getSheetByName(SHEETS.STOCK_MOVEMENTS);

  const saleId = genId();
  const now = new Date().toISOString();
  const items = params.items || [];

  let totalProfit = 0;
  let subtotal = 0;
  let allProducts = sheetToObjects(productsSheet);

  for (const item of items) {
    const product = allProducts.find(p => p.id === item.product_id);
    if (!product) throw new Error('Product not found: ' + item.product_id);
    const qtyBefore = Number(product.quantity);
    if (qtyBefore < Number(item.qty)) throw new Error('Insufficient stock for: ' + product.name);

    const itemTotal = Number(item.selling_price) * Number(item.qty) - Number(item.discount || 0);
    const itemProfit = (Number(item.selling_price) - Number(product.buying_price)) * Number(item.qty) - Number(item.discount || 0);
    subtotal += itemTotal;
    totalProfit += itemProfit;

    // Add sale item
    saleItemsSheet.appendRow([genId(), saleId, item.product_id, product.name, Number(item.qty),
      Number(product.buying_price), Number(item.selling_price), Number(item.discount || 0), itemTotal, itemProfit]);

    // Update stock
    const newQty = qtyBefore - Number(item.qty);
    updateRowById(productsSheet, product.id, { quantity: newQty });

    // Log movement
    movementsSheet.appendRow([genId(), now, product.id, product.name, 'SALE',
      qtyBefore, -Number(item.qty), newQty, 'Sale: ' + saleId, params.user || 'cashier', saleId, now]);
  }

  const discount = Number(params.discount || 0);
  const tax = Number(params.tax || 0);
  const total = subtotal - discount + tax;

  salesSheet.appendRow([saleId, now, params.customer_id || '', params.customer_name || 'Walk-in',
    subtotal, discount, tax, total, params.payment_method || 'cash',
    params.payment_status || 'paid', params.notes || '', params.user || 'cashier', totalProfit, now]);

  // Update customer balance if credit sale
  if (params.customer_id && params.payment_method === 'credit') {
    const custSheet = getSS().getSheetByName(SHEETS.CUSTOMERS);
    const cust = sheetToObjects(custSheet).find(c => c.id === params.customer_id);
    if (cust) {
      updateRowById(custSheet, cust.id, {
        outstanding_balance: Number(cust.outstanding_balance || 0) + total,
        total_purchases: Number(cust.total_purchases || 0) + total
      });
    }
  }

  return { id: saleId, total, profit: totalProfit };
}

function getSaleItems(params) {
  const sheet = getSS().getSheetByName(SHEETS.SALE_ITEMS);
  const rows = sheetToObjects(sheet);
  if (params.sale_id) return rows.filter(r => r.sale_id === params.sale_id);
  return rows;
}

// ============================================================
// PURCHASES
// ============================================================
function getPurchases(params) {
  const sheet = getSS().getSheetByName(SHEETS.PURCHASES);
  let rows = sheetToObjects(sheet);
  if (params.date_from) rows = rows.filter(r => r.date >= params.date_from);
  if (params.date_to)   rows = rows.filter(r => r.date <= params.date_to);
  return rows;
}

function addPurchase(params) {
  const ss = getSS();
  const purchasesSheet = ss.getSheetByName(SHEETS.PURCHASES);
  const productsSheet  = ss.getSheetByName(SHEETS.PRODUCTS);
  const movementsSheet = ss.getSheetByName(SHEETS.STOCK_MOVEMENTS);

  const id = genId();
  const now = new Date().toISOString();
  const total = Number(params.qty) * Number(params.unit_cost);

  purchasesSheet.appendRow([id, now, params.supplier_id || '', params.supplier_name || '',
    params.product_id, params.product_name, Number(params.qty), Number(params.unit_cost),
    total, params.payment_status || 'paid', params.payment_method || 'cash',
    params.notes || '', params.user || '', now]);

  // Update stock
  const allProducts = sheetToObjects(productsSheet);
  const product = allProducts.find(p => p.id === params.product_id);
  if (product) {
    const qtyBefore = Number(product.quantity);
    const newQty = qtyBefore + Number(params.qty);
    // Update buying price if provided
    const updates = { quantity: newQty };
    if (params.unit_cost) updates.buying_price = Number(params.unit_cost);
    updateRowById(productsSheet, product.id, updates);

    movementsSheet.appendRow([genId(), now, product.id, product.name, 'PURCHASE',
      qtyBefore, Number(params.qty), newQty, 'Purchase: ' + id, params.user || '', id, now]);
  }

  return { id, total };
}

// ============================================================
// EXPENSES
// ============================================================
function getExpenses(params) {
  const sheet = getSS().getSheetByName(SHEETS.EXPENSES);
  let rows = sheetToObjects(sheet);
  if (params.date_from) rows = rows.filter(r => r.date >= params.date_from);
  if (params.date_to)   rows = rows.filter(r => r.date <= params.date_to);
  return rows;
}

function addExpense(params) {
  const sheet = getSS().getSheetByName(SHEETS.EXPENSES);
  const id = genId();
  const now = new Date().toISOString();
  sheet.appendRow([id, now, params.category, params.description || '', Number(params.amount),
    params.payment_method || 'cash', params.notes || '', params.user || '', now]);
  return { id };
}

// ============================================================
// CUSTOMERS
// ============================================================
function getCustomers() {
  return sheetToObjects(getSS().getSheetByName(SHEETS.CUSTOMERS));
}

function addCustomer(params) {
  const sheet = getSS().getSheetByName(SHEETS.CUSTOMERS);
  const id = genId();
  sheet.appendRow([id, params.name, params.phone || '', params.email || '',
    params.address || '', Number(params.credit_limit || 0), 0, 0, params.notes || '', new Date().toISOString()]);
  return { id };
}

function updateCustomer(params) {
  return updateRowById(getSS().getSheetByName(SHEETS.CUSTOMERS), params.id, params);
}

// ============================================================
// SUPPLIERS
// ============================================================
function getSuppliers() {
  return sheetToObjects(getSS().getSheetByName(SHEETS.SUPPLIERS));
}

function addSupplier(params) {
  const sheet = getSS().getSheetByName(SHEETS.SUPPLIERS);
  const id = genId();
  sheet.appendRow([id, params.name, params.phone || '', params.email || '',
    params.address || '', params.contact_person || '', params.notes || '', new Date().toISOString()]);
  return { id };
}

// ============================================================
// STOCK MOVEMENTS
// ============================================================
function getMovements(params) {
  const sheet = getSS().getSheetByName(SHEETS.STOCK_MOVEMENTS);
  let rows = sheetToObjects(sheet);
  if (params.product_id) rows = rows.filter(r => r.product_id === params.product_id);
  if (params.type) rows = rows.filter(r => r.type === params.type);
  return rows.slice(-200); // Last 200 movements
}

function addMovement(params) {
  const ss = getSS();
  const sheet = ss.getSheetByName(SHEETS.STOCK_MOVEMENTS);
  const productsSheet = ss.getSheetByName(SHEETS.PRODUCTS);
  const id = genId();
  const now = new Date().toISOString();

  const product = sheetToObjects(productsSheet).find(p => p.id === params.product_id);
  if (!product) throw new Error('Product not found');

  const qtyBefore = Number(product.quantity);
  const qtyChange = Number(params.qty_change);
  const qtyAfter = qtyBefore + qtyChange;

  if (qtyAfter < 0) throw new Error('Cannot reduce stock below zero');

  updateRowById(productsSheet, product.id, { quantity: qtyAfter });
  sheet.appendRow([id, now, product.id, product.name, params.type,
    qtyBefore, qtyChange, qtyAfter, params.reason || '', params.user || '', '', now]);

  return { id, qty_after: qtyAfter };
}

// ============================================================
// DASHBOARD
// ============================================================
function getDashboard() {
  const today = new Date();
  today.setHours(0,0,0,0);
  const todayStr = today.toISOString().split('T')[0];

  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - today.getDay());
  const weekStartStr = weekStart.toISOString().split('T')[0];

  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const monthStartStr = monthStart.toISOString().split('T')[0];

  const ss = getSS();
  const sales     = sheetToObjects(ss.getSheetByName(SHEETS.SALES));
  const expenses  = sheetToObjects(ss.getSheetByName(SHEETS.EXPENSES));
  const products  = sheetToObjects(ss.getSheetByName(SHEETS.PRODUCTS)).filter(p => p.active !== 'FALSE');
  const saleItems = sheetToObjects(ss.getSheetByName(SHEETS.SALE_ITEMS));

  const filterByDate = (arr, from) => arr.filter(r => (r.date || r.created_at || '').substring(0, 10) >= from);
  const sumField = (arr, field) => arr.reduce((s, r) => s + (Number(r[field]) || 0), 0);

  const todaySales   = filterByDate(sales, todayStr);
  const weekSales    = filterByDate(sales, weekStartStr);
  const monthSales   = filterByDate(sales, monthStartStr);
  const todayExpenses= filterByDate(expenses, todayStr);

  // Best selling items
  const itemSalesMap = {};
  saleItems.forEach(si => {
    if (!itemSalesMap[si.product_name]) itemSalesMap[si.product_name] = { qty: 0, revenue: 0 };
    itemSalesMap[si.product_name].qty     += Number(si.qty) || 0;
    itemSalesMap[si.product_name].revenue += Number(si.total) || 0;
  });
  const bestSelling = Object.entries(itemSalesMap)
    .map(([name, v]) => ({ name, ...v }))
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 5);

  // Low stock
  const lowStock = products.filter(p => Number(p.quantity) <= Number(p.min_stock));

  // Customers with outstanding
  const customers = sheetToObjects(ss.getSheetByName(SHEETS.CUSTOMERS));
  const totalOutstanding = customers.reduce((s, c) => s + (Number(c.outstanding_balance) || 0), 0);

  // Stock value
  const stockValue = products.reduce((s, p) => s + (Number(p.quantity) * Number(p.buying_price)), 0);

  // Daily sales for chart (last 7 days)
  const dailySales = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dStr = d.toISOString().split('T')[0];
    const daySales = sales.filter(s => (s.date || '').substring(0, 10) === dStr);
    dailySales.push({
      date: dStr,
      revenue: sumField(daySales, 'total'),
      profit: sumField(daySales, 'profit'),
      expenses: sumField(filterByDate(expenses, dStr).filter(e => (e.date || '').substring(0, 10) === dStr), 'amount')
    });
  }

  return {
    today: {
      sales: sumField(todaySales, 'total'),
      profit: sumField(todaySales, 'profit'),
      expenses: sumField(todayExpenses, 'amount'),
      transactions: todaySales.length
    },
    week: {
      sales: sumField(weekSales, 'total'),
      profit: sumField(weekSales, 'profit')
    },
    month: {
      sales: sumField(monthSales, 'total'),
      profit: sumField(monthSales, 'profit')
    },
    inventory: {
      total_products: products.length,
      stock_value: stockValue,
      low_stock_count: lowStock.length
    },
    outstanding: totalOutstanding,
    best_selling: bestSelling,
    low_stock: lowStock.slice(0, 5),
    daily_chart: dailySales
  };
}

// ============================================================
// PROFIT & LOSS REPORT
// ============================================================
function getProfitLoss(params) {
  const ss = getSS();
  const sales    = sheetToObjects(ss.getSheetByName(SHEETS.SALES));
  const expenses = sheetToObjects(ss.getSheetByName(SHEETS.EXPENSES));
  const purchases= sheetToObjects(ss.getSheetByName(SHEETS.PURCHASES));

  let filtSales    = sales;
  let filtExpenses = expenses;
  let filtPurchases= purchases;

  if (params.date_from) {
    filtSales     = filtSales.filter(r => (r.date || '').substring(0,10) >= params.date_from);
    filtExpenses  = filtExpenses.filter(r => (r.date || '').substring(0,10) >= params.date_from);
    filtPurchases = filtPurchases.filter(r => (r.date || '').substring(0,10) >= params.date_from);
  }
  if (params.date_to) {
    filtSales     = filtSales.filter(r => (r.date || '').substring(0,10) <= params.date_to);
    filtExpenses  = filtExpenses.filter(r => (r.date || '').substring(0,10) <= params.date_to);
    filtPurchases = filtPurchases.filter(r => (r.date || '').substring(0,10) <= params.date_to);
  }

  const revenue  = filtSales.reduce((s,r) => s + (Number(r.total)||0), 0);
  const cogs     = filtSales.reduce((s,r) => s + (Number(r.total)||0) - (Number(r.profit)||0), 0);
  const grossProfit = revenue - cogs;
  const totalExpenses = filtExpenses.reduce((s,r) => s + (Number(r.amount)||0), 0);
  const netProfit = grossProfit - totalExpenses;
  const totalPurchases = filtPurchases.reduce((s,r) => s + (Number(r.total_cost)||0), 0);

  // Expense by category
  const expByCategory = {};
  filtExpenses.forEach(e => {
    expByCategory[e.category] = (expByCategory[e.category] || 0) + (Number(e.amount) || 0);
  });

  return {
    revenue, cogs, gross_profit: grossProfit,
    total_expenses: totalExpenses, net_profit: netProfit,
    total_purchases: totalPurchases,
    expense_by_category: expByCategory,
    sales_count: filtSales.length,
    expenses_count: filtExpenses.length
  };
}

// ============================================================
// UTILITY FUNCTIONS
// ============================================================
function sheetToObjects(sheet) {
  if (!sheet) return [];
  const data = sheet.getDataRange().getValues();
  if (data.length < 2) return [];
  const headers = data[0];
  return data.slice(1).map(row => {
    const obj = {};
    headers.forEach((h, i) => { obj[h] = row[i]; });
    return obj;
  });
}

function updateRowById(sheet, id, updates) {
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const idIdx = headers.indexOf('id');
  for (let i = 1; i < data.length; i++) {
    if (data[i][idIdx] === id) {
      for (const [key, value] of Object.entries(updates)) {
        const colIdx = headers.indexOf(key);
        if (colIdx >= 0) sheet.getRange(i + 1, colIdx + 1).setValue(value);
      }
      return { updated: true };
    }
  }
  return { updated: false };
}

function genId() {
  return 'id_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
}

function genSKU(name) {
  return (name || 'ITEM').substring(0, 3).toUpperCase() + '-' + Math.floor(Math.random() * 9000 + 1000);
}
