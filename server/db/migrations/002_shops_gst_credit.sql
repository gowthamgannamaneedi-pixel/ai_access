-- Version 2: separate shops, GST, customer credit, safe sign-in.
-- Keeps every existing product, bill and expense; they move into one shop called "My shop".

CREATE TABLE shops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  gstin TEXT NOT NULL DEFAULT '',
  upi_id TEXT NOT NULL DEFAULT '',
  receipt_note TEXT NOT NULL DEFAULT '',
  prices_include_tax BOOLEAN NOT NULL DEFAULT TRUE,
  round_to_rupee BOOLEAN NOT NULL DEFAULT TRUE,
  invoice_prefix TEXT NOT NULL DEFAULT 'QB',
  invoice_fy TEXT NOT NULL DEFAULT '',
  invoice_seq INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Users
ALTER TABLE users ADD COLUMN shop_id UUID REFERENCES shops(id);
ALTER TABLE users ADD COLUMN active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ADD COLUMN token_version INT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN failed_logins INT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN locked_until TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
UPDATE users SET password_hash = password WHERE password_hash IS NULL;
-- Version 1 also accepted passwords stored as plain text. Those are wiped, not kept.
UPDATE users SET password_hash = NULL WHERE password_hash NOT LIKE '$2%';
ALTER TABLE users DROP COLUMN password;
UPDATE users SET email = LOWER(TRIM(email));

-- Products
ALTER TABLE products ADD COLUMN shop_id UUID REFERENCES shops(id);
ALTER TABLE products ADD COLUMN gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 0;
ALTER TABLE products ADD COLUMN hsn TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE products ALTER COLUMN stock_quantity TYPE NUMERIC(12, 3);
ALTER TABLE products ALTER COLUMN min_stock_threshold TYPE NUMERIC(12, 3);
ALTER TABLE products ALTER COLUMN image_url DROP DEFAULT;
ALTER TABLE products ALTER COLUMN barcode DROP NOT NULL;
ALTER TABLE products ALTER COLUMN sku DROP NOT NULL;
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_sku_key;
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_barcode_key;

-- Customers and their credit (khata)
CREATE TABLE customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id),
  name TEXT NOT NULL,
  phone TEXT,
  balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX customers_shop_phone ON customers(shop_id, phone) WHERE phone IS NOT NULL;

-- Sales
ALTER TABLE sales ADD COLUMN shop_id UUID REFERENCES shops(id);
ALTER TABLE sales ADD COLUMN client_id UUID;
ALTER TABLE sales ADD COLUMN customer_id UUID REFERENCES customers(id);
ALTER TABLE sales ADD COLUMN status TEXT NOT NULL DEFAULT 'completed';
ALTER TABLE sales ADD COLUMN taxable NUMERIC(12, 2);
ALTER TABLE sales ADD COLUMN cgst NUMERIC(12, 2) NOT NULL DEFAULT 0;
ALTER TABLE sales ADD COLUMN sgst NUMERIC(12, 2) NOT NULL DEFAULT 0;
ALTER TABLE sales ADD COLUMN round_off NUMERIC(6, 2) NOT NULL DEFAULT 0;
ALTER TABLE sales ADD COLUMN tax_lines JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE sales ADD COLUMN payments JSONB;
ALTER TABLE sales ADD COLUMN cost_total NUMERIC(12, 2);
ALTER TABLE sales ADD COLUMN offline_ref TEXT;
ALTER TABLE sales ADD COLUMN cancelled_at TIMESTAMPTZ;
ALTER TABLE sales ADD COLUMN cancelled_by TEXT;
ALTER TABLE sales DROP CONSTRAINT IF EXISTS sales_invoice_no_key;
UPDATE sales SET taxable = grand_total - COALESCE(tax, 0);
UPDATE sales SET payments = CASE
  WHEN payment_method ILIKE 'split%' THEN jsonb_build_array(
    jsonb_build_object('method', 'cash', 'amount', COALESCE(SUBSTRING(payment_method FROM 'Cash: [^0-9]*([0-9.]+)')::numeric, 0)),
    jsonb_build_object('method', 'card', 'amount', COALESCE(SUBSTRING(payment_method FROM 'Card: [^0-9]*([0-9.]+)')::numeric, 0)),
    jsonb_build_object('method', 'upi', 'amount', COALESCE(SUBSTRING(payment_method FROM 'UPI: [^0-9]*([0-9.]+)')::numeric, 0)))
  WHEN payment_method ILIKE '%card%' THEN jsonb_build_array(jsonb_build_object('method', 'card', 'amount', grand_total))
  WHEN payment_method ILIKE '%upi%' OR payment_method ILIKE '%qr%' THEN jsonb_build_array(jsonb_build_object('method', 'upi', 'amount', grand_total))
  ELSE jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', grand_total))
END;

ALTER TABLE expenses ADD COLUMN shop_id UUID REFERENCES shops(id);

CREATE TABLE customer_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id),
  customer_id UUID NOT NULL REFERENCES customers(id),
  sale_id UUID REFERENCES sales(id),
  kind TEXT NOT NULL CHECK (kind IN ('credit', 'payment', 'cancelled')),
  method TEXT,
  amount NUMERIC(12, 2) NOT NULL,
  balance_after NUMERIC(12, 2) NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Move version 1 data into one shop. Version 1 let anybody register, with any role,
-- so every old login is switched off until the owner turns it back on.
DO $$
DECLARE legacy UUID;
BEGIN
  IF EXISTS (SELECT 1 FROM users) OR EXISTS (SELECT 1 FROM products)
     OR EXISTS (SELECT 1 FROM sales) OR EXISTS (SELECT 1 FROM expenses) THEN
    INSERT INTO shops (name) VALUES ('My shop') RETURNING id INTO legacy;
    UPDATE users SET shop_id = legacy, active = FALSE, role = 'cashier';
    UPDATE products SET shop_id = legacy;
    UPDATE sales SET shop_id = legacy;
    UPDATE expenses SET shop_id = legacy;
  END IF;
END $$;

ALTER TABLE users ALTER COLUMN shop_id SET NOT NULL;
ALTER TABLE products ALTER COLUMN shop_id SET NOT NULL;
ALTER TABLE sales ALTER COLUMN shop_id SET NOT NULL;
ALTER TABLE expenses ALTER COLUMN shop_id SET NOT NULL;
UPDATE users SET role = 'cashier' WHERE role IS NULL OR role NOT IN ('owner', 'cashier');
ALTER TABLE users ALTER COLUMN role SET NOT NULL;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('owner', 'cashier'));

DROP INDEX IF EXISTS idx_products_barcode;
CREATE UNIQUE INDEX products_shop_barcode ON products(shop_id, barcode) WHERE active AND barcode IS NOT NULL;
CREATE UNIQUE INDEX sales_shop_client ON sales(shop_id, client_id) WHERE client_id IS NOT NULL;
CREATE INDEX sales_shop_created ON sales(shop_id, created_at DESC);
CREATE INDEX sales_shop_invoice ON sales(shop_id, invoice_no);
CREATE INDEX expenses_shop_date ON expenses(shop_id, expense_date);
CREATE INDEX ledger_customer ON customer_ledger(customer_id, created_at DESC);

-- Close the public database API. Only this server may touch the tables.
DO $$
DECLARE t TEXT; r TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['shops', 'users', 'products', 'customers', 'sales', 'customer_ledger', 'expenses', 'schema_migrations'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', t, r);
      END IF;
    END LOOP;
  END LOOP;
END $$;
