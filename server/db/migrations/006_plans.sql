-- What a shop pays for QuickBill. Shops from before this have no end date: they stay free until an admin changes that.
ALTER TABLE shops
  ADD COLUMN plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'trial', 'monthly', 'yearly', 'years3')),
  ADD COLUMN paid_until DATE,
  ADD CONSTRAINT shops_plan_end CHECK ((plan = 'free') = (paid_until IS NULL));

CREATE TABLE shop_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id),
  plan TEXT NOT NULL CHECK (plan IN ('monthly', 'yearly', 'years3')),
  amount NUMERIC(10,2) NOT NULL CHECK (amount >= 0),
  paid_until DATE NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  admin_email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX shop_payments_shop ON shop_payments(shop_id, created_at DESC);

-- Where shops send the money.
ALTER TABLE app_settings ADD COLUMN pay_upi TEXT NOT NULL DEFAULT '', ADD COLUMN pay_phone TEXT NOT NULL DEFAULT '';

DO $$
DECLARE r TEXT;
BEGIN
  ALTER TABLE public.shop_payments ENABLE ROW LEVEL SECURITY;
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON TABLE public.shop_payments FROM %I', r);
    END IF;
  END LOOP;
END $$;
