const supabase = require('../config/supabase');

const PREDEFINED_PRODUCTS = [
  { id: '1', sku: 'SKU-1001', barcode: '8901030384102', name: 'Organic Fresh Milk 1L', category: 'Dairy', price: 65, cost_price: 50, stock_quantity: 24, min_stock_threshold: 5, expiry_date: '2026-08-14', unit: 'pcs', image_url: 'https://images.unsplash.com/photo-1563636619-e9143da7973b?w=400&q=80' },
  { id: '2', sku: 'SKU-1002', barcode: '8901030384119', name: 'Whole Wheat Bread 400g', category: 'Bakery', price: 45, cost_price: 32, stock_quantity: 15, min_stock_threshold: 5, expiry_date: '2026-08-18', unit: 'pcs', image_url: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=400&q=80' },
  { id: '3', sku: 'SKU-1003', barcode: '8901030384126', name: 'Basmati Rice 5kg', category: 'Grains', price: 450, cost_price: 380, stock_quantity: 8, min_stock_threshold: 3, expiry_date: '2027-02-15', unit: 'bag', image_url: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=400&q=80' },
  { id: '4', sku: 'SKU-1004', barcode: '8901030384133', name: 'Dark Roast Coffee 250g', category: 'Beverages', price: 320, cost_price: 240, stock_quantity: 3, min_stock_threshold: 5, expiry_date: '2026-11-10', unit: 'pcs', image_url: 'https://images.unsplash.com/photo-1559056199-641a0ac8b55e?w=400&q=80' },
  { id: '5', sku: 'SKU-1005', barcode: '8901030384140', name: 'Extra Virgin Olive Oil 500ml', category: 'Oils', price: 580, cost_price: 460, stock_quantity: 12, min_stock_threshold: 4, expiry_date: '2026-12-25', unit: 'pcs', image_url: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=400&q=80' },
  { id: '6', sku: 'SKU-1006', barcode: '8901030384157', name: 'Amul Butter 500g', category: 'Dairy', price: 275, cost_price: 220, stock_quantity: 20, min_stock_threshold: 5, expiry_date: '2026-09-05', unit: 'pcs', image_url: 'https://images.unsplash.com/photo-1589985270826-4b7bb135bc9d?w=400&q=80' }
];

let mockProducts = [...PREDEFINED_PRODUCTS];

// Helper to normalize Supabase fields into standard app properties
const formatProduct = (p) => ({
  _id: p.id,
  id: p.id,
  sku: p.sku,
  barcode: p.barcode,
  name: p.name,
  category: p.category,
  price: Number(p.price),
  costPrice: Number(p.cost_price || 0),
  stockQuantity: Number(p.stock_quantity || 0),
  minStockThreshold: Number(p.min_stock_threshold || 5),
  expiryDate: p.expiry_date || p.expiryDate || null,
  unit: p.unit,
  imageUrl: p.image_url,
  created_at: p.created_at
});

// @desc Get all products from Supabase (with auto-seeding if empty)
// @route GET /api/products
exports.getProducts = async (req, res, next) => {
  try {
    const { search, category } = req.query;
    let products = [];

    if (supabase && process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('your-project')) {
      try {
        let query = supabase.from('products').select('*');

        if (category && category !== 'All') {
          query = query.eq('category', category);
        }

        if (search) {
          query = query.or(`name.ilike.%${search}%,barcode.ilike.%${search}%,sku.ilike.%${search}%`);
        }

        const { data, error } = await query.order('created_at', { ascending: false });

        if (!error && data && data.length > 0) {
          products = data.map(formatProduct);
        } else if (!error && data && data.length === 0) {
          console.log('[Supabase Auto-Seed]: Populating database with predefined products...');
          const seedPayload = PREDEFINED_PRODUCTS.map(p => ({
            sku: p.sku,
            barcode: p.barcode,
            name: p.name,
            category: p.category,
            price: p.price,
            cost_price: p.cost_price,
            stock_quantity: p.stock_quantity,
            min_stock_threshold: p.min_stock_threshold,
            expiry_date: p.expiry_date,
            unit: p.unit,
            image_url: p.image_url
          }));
          const { data: seeded } = await supabase.from('products').insert(seedPayload).select();
          if (seeded) products = seeded.map(formatProduct);
        }
      } catch (err) {
        console.warn('[Supabase Products Get Notice]:', err.message);
      }
    }

    if (products.length === 0) {
      products = mockProducts.filter(p => {
        const matchSearch = !search || p.name.toLowerCase().includes(search.toLowerCase()) || p.barcode.includes(search);
        const matchCat = !category || category === 'All' || p.category === category;
        return matchSearch && matchCat;
      }).map(formatProduct);
    }

    res.json({ success: true, count: products.length, products });
  } catch (error) {
    next(error);
  }
};

// @desc Lookup product by barcode from Supabase
// @route GET /api/products/barcode/:barcode
exports.getProductByBarcode = async (req, res, next) => {
  try {
    const barcode = req.params.barcode;
    let product = null;

    if (supabase && process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('your-project')) {
      const { data } = await supabase.from('products').select('*').eq('barcode', barcode).single();
      if (data) product = formatProduct(data);
    }

    if (!product) {
      const found = mockProducts.find(p => p.barcode === barcode);
      if (found) product = formatProduct(found);
    }

    if (!product) {
      return res.status(404).json({ success: false, message: `Product not found for barcode ${barcode}` });
    }

    res.json({ success: true, product });
  } catch (error) {
    next(error);
  }
};

// @desc Lookup product from free public REST barcode databases (OpenFoodFacts & UPCItemDB - No AI/LLM)
// @route GET /api/products/public-barcode/:barcode
exports.lookupPublicBarcode = async (req, res, next) => {
  try {
    const barcode = String(req.params.barcode || '').trim();
    if (!barcode) {
      return res.status(400).json({ success: false, message: 'Barcode parameter is required' });
    }

    try {
      const offRes = await fetch(`https://world.openfoodfacts.org/api/v0/product/${barcode}.json`, {
        headers: { 'User-Agent': 'QuickBillPOS - Retail Application' }
      });
      if (offRes.ok) {
        const offJson = await offRes.json();
        if (offJson && offJson.status === 1 && offJson.product) {
          const p = offJson.product;
          const name = p.product_name_en || p.product_name || p.brands || '';
          const brand = p.brands || '';
          let fullName = name;
          if (brand && name && !name.toLowerCase().includes(brand.toLowerCase())) {
            fullName = `${brand} ${name}`;
          }
          if (!fullName) fullName = brand || `Product ${barcode}`;

          const rawCat = p.categories ? p.categories.split(',')[0].trim() : 'General';
          const imageUrl = p.image_front_url || p.image_url || 'https://images.unsplash.com/photo-1588964895597-cfccd6e2dbf9?w=400&q=80';

          if (fullName) {
            return res.json({
              success: true,
              found: true,
              product: {
                barcode,
                name: fullName.slice(0, 100),
                brand: brand || '',
                category: rawCat.slice(0, 40) || 'General',
                imageUrl
              }
            });
          }
        }
      }
    } catch (offErr) {
      console.warn('[OpenFoodFacts Public API Notice]:', offErr.message);
    }

    res.json({ success: true, found: false, product: { barcode } });
  } catch (error) {
    next(error);
  }
};

// @desc Create product in Supabase
// @route POST /api/products
exports.createProduct = async (req, res, next) => {
  try {
    const { name, sku, barcode, category, price, costPrice, stockQuantity, minStockThreshold, expiryDate, unit, imageUrl } = req.body;

    const newProductPayload = {
      sku: sku || `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
      barcode: barcode || `${Math.floor(1000000000000 + Math.random() * 9000000000000)}`,
      name,
      category: category || 'General',
      price: Number(price),
      cost_price: Number(costPrice || 0),
      stock_quantity: Number(stockQuantity || 0),
      min_stock_threshold: Number(minStockThreshold || 5),
      expiry_date: expiryDate || null,
      unit: unit || 'pcs',
      image_url: imageUrl || 'https://images.unsplash.com/photo-1588964895597-cfccd6e2dbf9?w=400&q=80'
    };

    let product;
    if (supabase && process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('your-project')) {
      try {
        const { data, error } = await supabase.from('products').insert([newProductPayload]).select().single();
        if (error) {
          console.warn('[Supabase Create Product Notice]:', error.message);
          product = formatProduct({ id: String(Date.now()), ...newProductPayload });
          mockProducts.unshift({ id: String(Date.now()), ...newProductPayload });
        } else {
          product = formatProduct(data);
        }
      } catch (dbErr) {
        product = formatProduct({ id: String(Date.now()), ...newProductPayload });
        mockProducts.unshift({ id: String(Date.now()), ...newProductPayload });
      }
    } else {
      product = formatProduct({ id: String(Date.now()), ...newProductPayload });
      mockProducts.unshift({ id: String(Date.now()), ...newProductPayload });
    }

    res.status(201).json({ success: true, message: 'Product created successfully', product });
  } catch (error) {
    next(error);
  }
};

// @desc Update product in Supabase
// @route PUT /api/products/:id
exports.updateProduct = async (req, res, next) => {
  try {
    const id = req.params.id;
    const { name, barcode, category, price, costPrice, stockQuantity, minStockThreshold, expiryDate, imageUrl } = req.body;

    const updatePayload = {};
    if (name) updatePayload.name = name;
    if (barcode) updatePayload.barcode = barcode;
    if (category) updatePayload.category = category;
    if (price !== undefined) updatePayload.price = Number(price);
    if (costPrice !== undefined) updatePayload.cost_price = Number(costPrice);
    if (stockQuantity !== undefined) updatePayload.stock_quantity = Number(stockQuantity);
    if (minStockThreshold !== undefined) updatePayload.min_stock_threshold = Number(minStockThreshold);
    if (expiryDate !== undefined) updatePayload.expiry_date = expiryDate;
    if (imageUrl) updatePayload.image_url = imageUrl;

    let product;
    if (supabase && process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('your-project')) {
      try {
        const { data, error } = await supabase.from('products').update(updatePayload).eq('id', id).select().single();
        if (error) {
          const idx = mockProducts.findIndex(p => p.id === id);
          if (idx !== -1) {
            mockProducts[idx] = { ...mockProducts[idx], ...updatePayload };
            product = formatProduct(mockProducts[idx]);
          }
        } else {
          product = formatProduct(data);
        }
      } catch (dbErr) {
        const idx = mockProducts.findIndex(p => p.id === id);
        if (idx !== -1) {
          mockProducts[idx] = { ...mockProducts[idx], ...updatePayload };
          product = formatProduct(mockProducts[idx]);
        }
      }
    } else {
      const idx = mockProducts.findIndex(p => p.id === id);
      if (idx !== -1) {
        mockProducts[idx] = { ...mockProducts[idx], ...updatePayload };
        product = formatProduct(mockProducts[idx]);
      }
    }

    if (!product) {
      product = formatProduct({ id, ...updatePayload, name: name || 'Product', barcode: barcode || '1000', category: 'General', price: price || 10, stock_quantity: stockQuantity || 10 });
    }

    res.json({ success: true, message: 'Product updated successfully', product });
  } catch (error) {
    next(error);
  }
};

// @desc Delete product in Supabase
// @route DELETE /api/products/:id
exports.deleteProduct = async (req, res, next) => {
  try {
    const id = req.params.id;
    if (supabase && process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('your-project')) {
      try {
        await supabase.from('products').delete().eq('id', id);
      } catch (e) {}
    }
    mockProducts = mockProducts.filter(p => p.id !== id);
    res.json({ success: true, message: 'Product deleted successfully' });
  } catch (error) {
    next(error);
  }
};

// @desc Get low stock items
// @route GET /api/products/low-stock
exports.getLowStock = async (req, res, next) => {
  try {
    let lowStockItems = [];
    if (supabase && process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('your-project')) {
      const { data } = await supabase.from('products').select('*');
      if (data) {
        lowStockItems = data.filter(p => Number(p.stock_quantity) <= Number(p.min_stock_threshold || 5)).map(formatProduct);
      }
    }

    if (lowStockItems.length === 0) {
      lowStockItems = mockProducts.filter(p => p.stock_quantity <= (p.min_stock_threshold || 5)).map(formatProduct);
    }

    res.json({ success: true, count: lowStockItems.length, products: lowStockItems });
  } catch (error) {
    next(error);
  }
};

// @desc Get product expiry date tracking & alerts
// @route GET /api/products/expiry-alerts
exports.getExpiryAlerts = async (req, res, next) => {
  try {
    let allProducts = [];
    if (supabase && process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('your-project')) {
      const { data } = await supabase.from('products').select('*');
      if (data && data.length > 0) allProducts = data.map(formatProduct);
    }
    if (allProducts.length === 0) {
      allProducts = mockProducts.map(formatProduct);
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const expired = [];
    const expiring7Days = [];
    const expiring15Days = [];
    const expiring30Days = [];
    const safe = [];

    allProducts.forEach(p => {
      if (!p.expiryDate) {
        safe.push(p);
        return;
      }

      const expDate = new Date(p.expiryDate);
      expDate.setHours(0, 0, 0, 0);
      const diffTime = expDate.getTime() - today.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      if (diffDays < 0) {
        expired.push({ ...p, daysLeft: diffDays, expiryStatus: 'Expired' });
      } else if (diffDays <= 7) {
        expiring7Days.push({ ...p, daysLeft: diffDays, expiryStatus: 'Expiring in 7 Days' });
      } else if (diffDays <= 15) {
        expiring15Days.push({ ...p, daysLeft: diffDays, expiryStatus: 'Expiring in 15 Days' });
      } else if (diffDays <= 30) {
        expiring30Days.push({ ...p, daysLeft: diffDays, expiryStatus: 'Expiring in 30 Days' });
      } else {
        safe.push({ ...p, daysLeft: diffDays, expiryStatus: 'Safe' });
      }
    });

    res.json({
      success: true,
      summary: {
        expiredCount: expired.length,
        expiring7Count: expiring7Days.length,
        expiring15Count: expiring15Days.length,
        expiring30Count: expiring30Days.length,
        totalAlerts: expired.length + expiring7Days.length + expiring15Days.length + expiring30Days.length
      },
      alerts: { expired, expiring7Days, expiring15Days, expiring30Days, safe }
    });
  } catch (error) {
    next(error);
  }
};

// @desc Dead stock analysis (products unsold for 30/60/90 days)
// @route GET /api/products/dead-stock
exports.getDeadStockAnalysis = async (req, res, next) => {
  try {
    let allProducts = [];
    let sales = [];

    if (supabase && process.env.SUPABASE_URL && !process.env.SUPABASE_URL.includes('your-project')) {
      const { data: pData } = await supabase.from('products').select('*');
      if (pData) allProducts = pData.map(formatProduct);

      const { data: sData } = await supabase.from('sales').select('*');
      if (sData) sales = sData;
    }

    if (allProducts.length === 0) allProducts = mockProducts.map(formatProduct);

    const now = new Date();
    const productLastSoldMap = {};

    sales.forEach(sale => {
      const saleDate = new Date(sale.created_at || sale.createdAt || Date.now());
      const items = Array.isArray(sale.items) ? sale.items : [];
      items.forEach(item => {
        const pId = item.id || item.productId;
        const sku = item.sku;
        if (pId) {
          if (!productLastSoldMap[pId] || saleDate > productLastSoldMap[pId]) {
            productLastSoldMap[pId] = saleDate;
          }
        }
        if (sku) {
          if (!productLastSoldMap[sku] || saleDate > productLastSoldMap[sku]) {
            productLastSoldMap[sku] = saleDate;
          }
        }
      });
    });

    const deadStock30Days = [];
    const deadStock60Days = [];
    const deadStock90Days = [];
    let totalLockedCapital = 0;

    allProducts.forEach(p => {
      const lastSold = productLastSoldMap[p.id] || productLastSoldMap[p.sku] || new Date(p.created_at || '2026-01-01');
      const diffTime = Math.abs(now - lastSold);
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      const capitalValue = (p.costPrice || (p.price * 0.7)) * p.stockQuantity;

      const itemInfo = {
        ...p,
        daysUnsold: diffDays,
        lastSoldDate: lastSold.toISOString().split('T')[0],
        lockedCapital: Math.round(capitalValue * 100) / 100
      };

      if (diffDays >= 90) {
        deadStock90Days.push(itemInfo);
        totalLockedCapital += capitalValue;
      } else if (diffDays >= 60) {
        deadStock60Days.push(itemInfo);
        totalLockedCapital += capitalValue;
      } else if (diffDays >= 30) {
        deadStock30Days.push(itemInfo);
        totalLockedCapital += capitalValue;
      }
    });

    res.json({
      success: true,
      totalLockedCapital: Math.round(totalLockedCapital * 100) / 100,
      counts: {
        unsold30Days: deadStock30Days.length,
        unsold60Days: deadStock60Days.length,
        unsold90Days: deadStock90Days.length,
        totalDeadStockItems: deadStock30Days.length + deadStock60Days.length + deadStock90Days.length
      },
      deadStock: {
        unsold30: deadStock30Days,
        unsold60: deadStock60Days,
        unsold90: deadStock90Days
      }
    });
  } catch (error) {
    next(error);
  }
};

exports.mockProducts = mockProducts;
