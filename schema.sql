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

-- Seed Default Initial Products
INSERT INTO public.products (sku, barcode, name, category, price, cost_price, stock_quantity, min_stock_threshold, expiry_date, unit, image_url)
VALUES
  ('SKU-1001', '8901030384102', 'Organic Fresh Milk 1L', 'Dairy', 65.00, 50.00, 24, 5, CURRENT_DATE + INTERVAL '7 days', 'pcs', 'https://images.unsplash.com/photo-1563636619-e9143da7973b?w=400&q=80'),
  ('SKU-1002', '8901030384119', 'Whole Wheat Bread 400g', 'Bakery', 45.00, 32.00, 15, 5, CURRENT_DATE + INTERVAL '12 days', 'pcs', 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=400&q=80'),
  ('SKU-1003', '8901030384126', 'Basmati Rice 5kg', 'Grains', 450.00, 380.00, 8, 3, CURRENT_DATE + INTERVAL '180 days', 'bag', 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=400&q=80'),
  ('SKU-1004', '8901030384133', 'Dark Roast Coffee 250g', 'Beverages', 320.00, 240.00, 3, 5, CURRENT_DATE + INTERVAL '90 days', 'pcs', 'https://images.unsplash.com/photo-1559056199-641a0ac8b55e?w=400&q=80'),
  ('SKU-1005', '8901030384140', 'Extra Virgin Olive Oil 500ml', 'Oils', 580.00, 460.00, 12, 4, CURRENT_DATE + INTERVAL '120 days', 'pcs', 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=400&q=80')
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
