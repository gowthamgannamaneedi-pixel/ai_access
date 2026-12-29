-- Any kind of business: restaurants with tables, services without stock, several bills open at once.
ALTER TABLE shops ADD COLUMN business_type TEXT NOT NULL DEFAULT 'other';
-- Everybody so far runs a shop with packaged goods. They can change this under Settings.
UPDATE shops SET business_type = 'grocery';
ALTER TABLE shops ADD COLUMN tables TEXT NOT NULL DEFAULT '';
-- A dish or a haircut has no stock to count.
ALTER TABLE products ADD COLUMN track_stock BOOLEAN NOT NULL DEFAULT TRUE;
-- Who made the photo, when its licence asks for that.
ALTER TABLE products ADD COLUMN image_credit TEXT NOT NULL DEFAULT '';
ALTER TABLE sales ADD COLUMN order_label TEXT NOT NULL DEFAULT '';

-- Bills that are not paid yet, seen by every device of the shop. The id becomes the bill's client_id.
CREATE TABLE open_bills (
  shop_id UUID NOT NULL REFERENCES shops(id),
  id UUID NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('table', 'takeaway', 'delivery', 'held')),
  label TEXT NOT NULL,
  body JSONB NOT NULL,
  version INT NOT NULL DEFAULT 1,
  -- The last changes by id, so a device that missed the answer knows its change arrived.
  changes JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_by TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (shop_id, id)
);
CREATE UNIQUE INDEX open_bills_table ON open_bills(shop_id, label) WHERE kind = 'table';

ALTER TABLE public.open_bills ENABLE ROW LEVEL SECURITY;
DO $$
DECLARE r TEXT;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON TABLE public.open_bills FROM %I', r);
    END IF;
  END LOOP;
END $$;

-- The app is called Billkul now. Shops that already number their bills keep their letters.
ALTER TABLE shops ALTER COLUMN invoice_prefix SET DEFAULT 'BK';
