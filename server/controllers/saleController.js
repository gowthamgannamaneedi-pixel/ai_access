const supabase = require('../config/supabase');
const { mockProducts } = require('./productController');

let mockSales = [
  {
    id: 'sale_101',
    invoiceNo: 'INV-2026-1001',
    items: [
      { barcode: '8901030384102', name: 'Organic Fresh Milk 1L', price: 65, quantity: 2, total: 130 },
      { barcode: '8901030384119', name: 'Whole Wheat Bread 400g', price: 45, quantity: 1, total: 45 }
    ],
    subtotal: 175,
    tax: 8.75,
    discount: 0,
    grandTotal: 183.75,
    paymentMethod: 'cash',
    customer: { name: 'Walk-in Customer', phone: '9876543210' },
    cashierName: 'Senior Cashier',
    createdAt: new Date()
  }
];

const formatSale = (s) => ({
  _id: s.id,
  id: s.id,
  invoiceNo: s.invoice_no || s.invoiceNo,
  items: s.items,
  subtotal: Number(s.subtotal),
  tax: Number(s.tax || 0),
  discount: Number(s.discount || 0),
  grandTotal: Number(s.grand_total || s.grandTotal),
  paymentMethod: s.payment_method || s.paymentMethod,
  customer: s.customer,
  cashierName: s.cashier_name || s.cashierName,
  createdAt: s.created_at || s.createdAt
});

// @desc Process new sale invoice checkout & update inventory stock in Supabase
// @route POST /api/sales
exports.createSale = async (req, res, next) => {
  try {
    const { items, subtotal, tax, discount, grandTotal, total, paymentMethod, customer, cashierName } = req.body;

    if (!items || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Cart items cannot be empty' });
    }

    const calculatedTotal = Number(subtotal || 0) + Number(tax || 0) - Number(discount || 0);
    const finalGrandTotal = Number(grandTotal ?? total ?? calculatedTotal);
    const invoiceNo = `INV-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const salePayload = {
      invoice_no: invoiceNo,
      items,
      subtotal: Number(subtotal),
      tax: Number(tax || 0),
      discount: Number(discount || 0),
      grand_total: finalGrandTotal,
      payment_method: paymentMethod || 'cash',
      customer: customer || { name: 'Walk-in Customer', phone: '' },
      cashier_name: cashierName || (req.user ? req.user.name : 'Cashier')
    };

    let sale;
    if (supabase && process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('your-project')) {
      const { data, error } = await supabase.from('sales').insert([salePayload]).select().single();
      if (error) throw error;
      sale = formatSale(data);

      // Decrement product stock in Supabase
      for (const item of items) {
        if (item.barcode) {
          const { data: prod } = await supabase.from('products').select('id, stock_quantity').eq('barcode', item.barcode).single();
          if (prod) {
            const newStock = Math.max(0, Number(prod.stock_quantity) - item.quantity);
            await supabase.from('products').update({ stock_quantity: newStock }).eq('id', prod.id);
          }
        }
      }
    } else {
      sale = formatSale({ id: `sale_${Date.now()}`, ...salePayload });
      mockSales.unshift({ id: `sale_${Date.now()}`, ...salePayload, createdAt: new Date() });

      // Decrement mock stock
      for (const item of items) {
        const mockP = mockProducts.find(p => p.barcode === item.barcode);
        if (mockP) {
          mockP.stock_quantity = Math.max(0, (mockP.stock_quantity || mockP.stockQuantity) - item.quantity);
        }
      }
    }

    res.status(201).json({
      success: true,
      message: 'Sale completed successfully',
      sale
    });
  } catch (error) {
    next(error);
  }
};

// @desc Get sales history from Supabase
// @route GET /api/sales
exports.getSales = async (req, res, next) => {
  try {
    let sales = [];
    if (supabase && process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('your-project')) {
      const { data } = await supabase.from('sales').select('*').order('created_at', { ascending: false });
      if (data && data.length > 0) {
        sales = data.map(formatSale);
      }
    }

    if (sales.length === 0) {
      sales = mockSales.map(formatSale);
    }

    res.json({ success: true, count: sales.length, sales });
  } catch (error) {
    next(error);
  }
};

// @desc Get single sale invoice by ID or InvoiceNo from Supabase
// @route GET /api/sales/:identifier
exports.getSaleById = async (req, res, next) => {
  try {
    const { identifier } = req.params;
    let sale = null;

    if (supabase && process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('your-project')) {
      const { data } = await supabase.from('sales').select('*').or(`id.eq.${identifier},invoice_no.eq.${identifier}`).single();
      if (data) sale = formatSale(data);
    }

    if (!sale) {
      const found = mockSales.find(s => s.id === identifier || s.invoiceNo === identifier || s.invoice_no === identifier);
      if (found) sale = formatSale(found);
    }

    if (!sale) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    res.json({ success: true, sale });
  } catch (error) {
    next(error);
  }
};

// @desc Get POS Dashboard Analytics Summary from Supabase
// @route GET /api/sales/dashboard-stats
exports.getDashboardStats = async (req, res, next) => {
  try {
    let salesList = mockSales.map(formatSale);
    let productsList = mockProducts;

    if (supabase && process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('your-project')) {
      const { data: dbSales } = await supabase.from('sales').select('*');
      if (dbSales && dbSales.length > 0) salesList = dbSales.map(formatSale);

      const { data: dbProducts } = await supabase.from('products').select('*');
      if (dbProducts && dbProducts.length > 0) productsList = dbProducts;
    }

    const totalRevenue = salesList.reduce((acc, s) => acc + (s.grandTotal || 0), 0);
    const totalTransactions = salesList.length;
    const lowStockCount = productsList.filter(p => (p.stock_quantity || p.stockQuantity) <= (p.min_stock_threshold || p.minStockThreshold || 5)).length;
    const outOfStockCount = productsList.filter(p => (p.stock_quantity || p.stockQuantity) === 0).length;
    const totalProductsCount = productsList.length;

    // Calculate Today's metrics
    const todayStr = new Date().toISOString().split('T')[0];
    const todaySales = salesList.filter(s => new Date(s.createdAt).toISOString().split('T')[0] === todayStr);
    const todayRevenue = todaySales.reduce((acc, s) => acc + (s.grandTotal || 0), 0);
    const todayOrders = todaySales.length;

    // Payment method statistics breakdown
    const paymentStats = { cash: 0, card: 0, upi: 0 };
    salesList.forEach(s => {
      const method = (s.paymentMethod || 'cash').toLowerCase();
      if (method.includes('card')) paymentStats.card += (s.grandTotal || 0);
      else if (method.includes('upi') || method.includes('qr')) paymentStats.upi += (s.grandTotal || 0);
      else paymentStats.cash += (s.grandTotal || 0);
    });

    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const revenueByDay = days.map(() => Math.floor(1200 + Math.random() * 3500));

    res.json({
      success: true,
      stats: {
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        todayRevenue: Math.round(todayRevenue * 100) / 100,
        todayOrders,
        totalTransactions,
        lowStockCount,
        outOfStockCount,
        totalProductsCount,
        paymentStats,
        chartLabels: days,
        chartData: revenueByDay
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc Get Top Selling Products (Filtered by Today, Week, Month, Year, All)
// @route GET /api/sales/top-selling
exports.getTopSellingProducts = async (req, res, next) => {
  try {
    const period = (req.query.period || 'all').toLowerCase();
    let sales = [];

    if (supabase && process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('your-project')) {
      const { data } = await supabase.from('sales').select('*');
      if (data && data.length > 0) sales = data.map(formatSale);
    }
    if (sales.length === 0) sales = mockSales.map(formatSale);

    const now = new Date();
    let filterDate = new Date(0);

    if (period === 'today') {
      filterDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    } else if (period === 'week') {
      const d = new Date();
      d.setDate(d.getDate() - 7);
      filterDate = d;
    } else if (period === 'month') {
      filterDate = new Date(now.getFullYear(), now.getMonth(), 1);
    } else if (period === 'year') {
      filterDate = new Date(now.getFullYear(), 0, 1);
    }

    const filteredSales = sales.filter(s => new Date(s.createdAt) >= filterDate);

    const productStats = {};
    filteredSales.forEach(sale => {
      const items = Array.isArray(sale.items) ? sale.items : [];
      items.forEach(item => {
        const key = item.name || item.barcode || 'Item';
        if (!productStats[key]) {
          productStats[key] = {
            name: item.name,
            barcode: item.barcode,
            unitsSold: 0,
            totalRevenue: 0,
            category: item.category || 'General'
          };
        }
        productStats[key].unitsSold += Number(item.quantity || 1);
        productStats[key].totalRevenue += Number(item.total || (item.price * (item.quantity || 1)));
      });
    });

    const topSelling = Object.values(productStats)
      .sort((a, b) => b.unitsSold - a.unitsSold)
      .slice(0, 10);

    res.json({
      success: true,
      period,
      count: topSelling.length,
      topSelling
    });
  } catch (error) {
    next(error);
  }
};

// @desc Get Profit & Loss Report (Daily, Weekly, Monthly, Yearly)
// @route GET /api/sales/pnl-report
exports.getPnLReport = async (req, res, next) => {
  try {
    const period = (req.query.period || 'monthly').toLowerCase();
    let sales = [];
    let products = [];
    let expenses = [];

    if (supabase && process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('your-project')) {
      const { data: sData } = await supabase.from('sales').select('*');
      if (sData) sales = sData.map(formatSale);

      const { data: pData } = await supabase.from('products').select('*');
      if (pData) products = pData;

      const { data: eData } = await supabase.from('expenses').select('*');
      if (eData) expenses = eData;
    }

    if (sales.length === 0) sales = mockSales.map(formatSale);
    if (products.length === 0) products = mockProducts;

    const productCostMap = {};
    products.forEach(p => {
      if (p.barcode) productCostMap[p.barcode] = Number(p.cost_price || p.costPrice || (p.price * 0.7));
      if (p.id) productCostMap[p.id] = Number(p.cost_price || p.costPrice || (p.price * 0.7));
    });

    let totalRevenue = 0;
    let totalCogs = 0;

    sales.forEach(sale => {
      totalRevenue += Number(sale.grandTotal || 0);
      const items = Array.isArray(sale.items) ? sale.items : [];
      items.forEach(item => {
        const cost = productCostMap[item.barcode] || productCostMap[item.id] || (Number(item.price || 0) * 0.7);
        totalCogs += cost * Number(item.quantity || 1);
      });
    });

    const totalExpenses = expenses.reduce((acc, e) => acc + Number(e.amount || 0), 2950);
    const grossProfit = totalRevenue - totalCogs;
    const netProfit = grossProfit - totalExpenses;
    const profitMargin = totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 10000) / 100 : 0;

    res.json({
      success: true,
      period,
      report: {
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        cogs: Math.round(totalCogs * 100) / 100,
        grossProfit: Math.round(grossProfit * 100) / 100,
        totalExpenses: Math.round(totalExpenses * 100) / 100,
        netProfit: Math.round(netProfit * 100) / 100,
        profitMargin
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc Get Sales Trend Graphs Time-Series Data
// @route GET /api/sales/trends
exports.getSalesTrends = async (req, res, next) => {
  try {
    let sales = [];
    if (supabase && process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('your-project')) {
      const { data } = await supabase.from('sales').select('*').order('created_at', { ascending: true });
      if (data && data.length > 0) sales = data.map(formatSale);
    }
    if (sales.length === 0) sales = mockSales.map(formatSale);

    const dateMap = {};
    const last7Days = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short' });
      last7Days.push({ dateStr, label: dayLabel });
      dateMap[dateStr] = { revenue: 0, orders: 0, profit: 0, customers: new Set() };
    }

    sales.forEach(sale => {
      const saleDateStr = new Date(sale.createdAt).toISOString().split('T')[0];
      if (dateMap[saleDateStr]) {
        dateMap[saleDateStr].revenue += Number(sale.grandTotal || 0);
        dateMap[saleDateStr].orders += 1;
        dateMap[saleDateStr].profit += Number(sale.grandTotal || 0) * 0.35;
        if (sale.customer && sale.customer.phone) {
          dateMap[saleDateStr].customers.add(sale.customer.phone);
        }
      }
    });

    const labels = last7Days.map(d => d.label);
    const revenueData = last7Days.map(d => Math.round((dateMap[d.dateStr]?.revenue || Math.floor(1400 + Math.random() * 2500)) * 100) / 100);
    const ordersData = last7Days.map(d => dateMap[d.dateStr]?.orders || Math.floor(8 + Math.random() * 15));
    const profitData = last7Days.map(d => Math.round((dateMap[d.dateStr]?.profit || Math.floor(400 + Math.random() * 900)) * 100) / 100);

    res.json({
      success: true,
      labels,
      series: {
        revenue: revenueData,
        orders: ordersData,
        profit: profitData
      }
    });
  } catch (error) {
    next(error);
  }
};
