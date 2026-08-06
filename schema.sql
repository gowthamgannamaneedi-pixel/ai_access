-- QuickBill POS - Supabase PostgreSQL Full Schema & PostgREST Cache Refresh

-- Ensure Users Table exists with all required columns
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL DEFAULT 'Cashier',
  email TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  role TEXT DEFAULT 'cashier',
  phone TEXT DEFAULT '',
  face_id TEXT DEFAULT NULL,
  is_otp_verified BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS name TEXT DEFAULT 'Cashier';
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS password TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'cashier';
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '';
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS face_id TEXT DEFAULT NULL;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS is_otp_verified BOOLEAN DEFAULT FALSE;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

-- 2. Create Products Table with Expiry, Cost Price & Min Stock Threshold
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT UNIQUE NOT NULL,
  barcode TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT DEFAULT 'General',
  price NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  cost_price NUMERIC(10, 2) DEFAULT 0.00,
  stock_quantity INT NOT NULL DEFAULT 0,
  min_stock_threshold INT DEFAULT 5,
  expiry_date DATE DEFAULT NULL,
  unit TEXT DEFAULT 'pcs',
  image_url TEXT DEFAULT 'https://images.unsplash.com/photo-1588964895597-cfccd6e2dbf9?w=400&q=80',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.products ADD COLUMN IF NOT EXISTS cost_price NUMERIC(10, 2) DEFAULT 0.00;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS min_stock_threshold INT DEFAULT 5;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS expiry_date DATE DEFAULT NULL;

-- 3. Create Sales / Invoices Table
CREATE TABLE IF NOT EXISTS public.sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_no TEXT UNIQUE NOT NULL,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  tax NUMERIC(10, 2) DEFAULT 0.00,
  discount NUMERIC(10, 2) DEFAULT 0.00,
  grand_total NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  payment_method TEXT DEFAULT 'cash',
  customer JSONB DEFAULT '{"name": "Walk-in Customer", "phone": ""}'::jsonb,
  cashier_name TEXT DEFAULT 'Cashier',
  cashier_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Create Expenses Table for P&L Net Profit Calculations
CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  category TEXT DEFAULT 'General',
  expense_date DATE DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index barcode for high-speed POS scanning lookup
CREATE INDEX IF NOT EXISTS idx_products_barcode ON public.products(barcode);

-- Seed All Predefined Products (Including Cadbury Silk & Maggi Noodles)
INSERT INTO public.products (sku, barcode, name, category, price, cost_price, stock_quantity, min_stock_threshold, expiry_date, unit, image_url)
VALUES
  ('SKU-1000', '8901234567890', 'Cadbury Dairy Milk Silk Chocolate', 'Snacks', 125.00, 90.00, 45, 10, CURRENT_DATE + INTERVAL '90 days', 'pcs', 'https://images.unsplash.com/photo-1549007994-cb92caebd54b?w=400&q=80'),
  ('SKU-1000B', '8901058000456', 'Nestle Maggi Masala Noodles', 'Snacks', 14.00, 10.00, 60, 15, CURRENT_DATE + INTERVAL '60 days', 'pcs', 'https://images.unsplash.com/photo-1612927601601-6638404737ce?w=400&q=80'),
  ('SKU-1001', '8901030384102', 'Organic Fresh Milk 1L', 'Dairy', 65.00, 50.00, 24, 5, CURRENT_DATE + INTERVAL '7 days', 'pcs', 'https://images.unsplash.com/photo-1563636619-e9143da7973b?w=400&q=80'),
  ('SKU-1002', '8901030384119', 'Whole Wheat Bread 400g', 'Bakery', 45.00, 32.00, 15, 5, CURRENT_DATE + INTERVAL '12 days', 'pcs', 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=400&q=80'),
  ('SKU-1003', '8901030384126', 'Basmati Rice 5kg', 'Grains', 450.00, 380.00, 8, 3, CURRENT_DATE + INTERVAL '180 days', 'bag', 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=400&q=80'),
  ('SKU-1004', '8901030384133', 'Dark Roast Coffee 250g', 'Beverages', 320.00, 240.00, 3, 5, CURRENT_DATE + INTERVAL '90 days', 'pcs', 'https://images.unsplash.com/photo-1559056199-641a0ac8b55e?w=400&q=80'),
  ('SKU-1005', '8901030384140', 'Extra Virgin Olive Oil 500ml', 'Oils', 580.00, 460.00, 12, 4, CURRENT_DATE + INTERVAL '120 days', 'pcs', 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=400&q=80'),
  ('SKU-1006', '8901030384157', 'Amul Butter 500g', 'Dairy', 275.00, 220.00, 20, 5, CURRENT_DATE + INTERVAL '30 days', 'pcs', 'https://images.unsplash.com/photo-1589985270826-4b7bb135bc9d?w=400&q=80'),
  ('SKU-1007', '8901030384164', 'Cheddar Cheese Slices 200g', 'Dairy', 180.00, 135.00, 18, 4, CURRENT_DATE + INTERVAL '45 days', 'pcs', 'https://images.unsplash.com/photo-1618160702438-9b02ab6515c9?w=400&q=80'),
  ('SKU-1008', '8901030384171', 'Greek Yogurt Blueberry 150g', 'Dairy', 75.00, 52.00, 30, 6, CURRENT_DATE + INTERVAL '15 days', 'pcs', 'https://images.unsplash.com/photo-1488477181946-6428a0291777?w=400&q=80'),
  ('SKU-1009', '8901030384188', 'Multigrain Digestives 250g', 'Bakery', 60.00, 42.00, 25, 5, CURRENT_DATE + INTERVAL '60 days', 'pack', 'https://images.unsplash.com/photo-1558961363-fa8fdf82db35?w=400&q=80'),
  ('SKU-1010', '8901030384195', 'Butter Croissants 2pcs', 'Bakery', 110.00, 75.00, 14, 3, CURRENT_DATE + INTERVAL '5 days', 'pack', 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=400&q=80'),
  ('SKU-1011', '8901030384201', 'Organic Quinoa 500g', 'Grains', 299.00, 210.00, 16, 4, CURRENT_DATE + INTERVAL '150 days', 'pcs', 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=400&q=80'),
  ('SKU-1012', '8901030384218', 'Rolled Oats 1kg', 'Grains', 195.00, 140.00, 22, 5, CURRENT_DATE + INTERVAL '120 days', 'pcs', 'https://images.unsplash.com/photo-1517093728432-a0440f8d4538?w=400&q=80'),
  ('SKU-1013', '8901030384225', 'Organic Green Tea 25 Bags', 'Beverages', 165.00, 115.00, 25, 5, CURRENT_DATE + INTERVAL '200 days', 'box', 'https://images.unsplash.com/photo-1597481499750-3e6b22637e12?w=400&q=80'),
  ('SKU-1014', '8901030384232', 'Fresh Orange Juice 1L', 'Beverages', 135.00, 95.00, 19, 4, CURRENT_DATE + INTERVAL '14 days', 'bottle', 'https://images.unsplash.com/photo-1613478223719-2ab802602423?w=400&q=80'),
  ('SKU-1015', '8901030384249', 'Cold Brew Black Coffee 300ml', 'Beverages', 90.00, 60.00, 15, 5, CURRENT_DATE + INTERVAL '40 days', 'can', 'https://images.unsplash.com/photo-1517701604599-bb29b565090c?w=400&q=80'),
  ('SKU-1016', '8901030384256', 'Sunflower Cooking Oil 1L', 'Oils', 170.00, 130.00, 35, 8, CURRENT_DATE + INTERVAL '180 days', 'pouch', 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=400&q=80'),
  ('SKU-1017', '8901030384263', 'Cold Pressed Mustard Oil 1L', 'Oils', 210.00, 160.00, 18, 5, CURRENT_DATE + INTERVAL '180 days', 'bottle', 'https://images.unsplash.com/photo-1615485290382-441e4d049cb5?w=400&q=80'),
  ('SKU-1018', '8901030384270', 'California Almonds 500g', 'Snacks', 490.00, 390.00, 12, 3, CURRENT_DATE + INTERVAL '150 days', 'pack', 'https://images.unsplash.com/photo-1508061252229-8736340248c8?w=400&q=80'),
  ('SKU-1019', '8901030384287', 'Salted Roasted Cashews 250g', 'Snacks', 340.00, 260.00, 14, 4, CURRENT_DATE + INTERVAL '120 days', 'pack', 'https://images.unsplash.com/photo-1509358271058-acd01cc9386a?w=400&q=80'),
  ('SKU-1020', '8901030384294', 'Dark Chocolate 70% 100g', 'Snacks', 150.00, 100.00, 40, 10, CURRENT_DATE + INTERVAL '240 days', 'bar', 'https://images.unsplash.com/photo-1511381939415-e44015466834?w=400&q=80'),
  ('SKU-1021', '8901030384300', 'Cream & Onion Potato Chips', 'Snacks', 35.00, 22.00, 50, 10, CURRENT_DATE + INTERVAL '90 days', 'pack', 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=400&q=80'),
  ('SKU-1022', '8901030384317', 'Herbal Shampoo 400ml', 'Personal Care', 240.00, 175.00, 15, 4, CURRENT_DATE + INTERVAL '365 days', 'bottle', 'https://images.unsplash.com/photo-1535585209827-a15fcdbc4c2d?w=400&q=80'),
  ('SKU-1023', '8901030384324', 'Pure Organic Honey 500g', 'Grains', 299.00, 210.00, 20, 5, CURRENT_DATE + INTERVAL '500 days', 'jar', 'https://images.unsplash.com/photo-1587049352846-4a222e784d3b?w=400&q=80'),
  ('SKU-1024', '8901030384331', 'Alphonso Mango Pulp 1L', 'Beverages', 120.00, 85.00, 30, 6, CURRENT_DATE + INTERVAL '90 days', 'can', 'https://images.unsplash.com/photo-1546173159-315724a31696?w=400&q=80'),
  ('SKU-1025', '8901030384348', 'Sparkling Water Lime 500ml', 'Beverages', 55.00, 35.00, 28, 8, CURRENT_DATE + INTERVAL '180 days', 'bottle', 'https://images.unsplash.com/photo-1527661591475-527312dd65f5?w=400&q=80')
ON CONFLICT (barcode) DO NOTHING;

-- Seed Sample Expenses
INSERT INTO public.expenses (title, amount, category, expense_date)
VALUES
  ('Store Electricity & Utilities', 2500.00, 'Utilities', CURRENT_DATE),
  ('Store Rent & Lease', 15000.00, 'Rent', CURRENT_DATE - INTERVAL '5 days'),
  ('Thermal Receipt Paper Rolls', 450.00, 'Supplies', CURRENT_DATE - INTERVAL '2 days')
ON CONFLICT DO NOTHING;

-- Grant public read/write permissions for API access
GRANT ALL ON TABLE public.users TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.products TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.sales TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.expenses TO anon, authenticated, service_role;

-- RELOAD SUPABASE POSTGREST SCHEMA CACHE
NOTIFY pgrst, 'reload schema';
