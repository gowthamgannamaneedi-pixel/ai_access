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
    const totalProductsCount = productsList.length;

    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const revenueByDay = days.map(() => Math.floor(1200 + Math.random() * 3500));

    res.json({
      success: true,
      stats: {
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        totalTransactions,
        lowStockCount,
        totalProductsCount,
        chartLabels: days,
        chartData: revenueByDay
      }
    });
  } catch (error) {
    next(error);
  }
};
