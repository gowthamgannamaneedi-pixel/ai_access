-- The admin portal: people who look after all the shops. They are not users of any shop.
CREATE TABLE admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  token_version INT NOT NULL DEFAULT 0,
  failed_logins INT NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE admin_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_email TEXT NOT NULL,
  action TEXT NOT NULL,
  shop_id UUID REFERENCES shops(id),
  detail TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX admin_log_created ON admin_log(created_at DESC);
CREATE TABLE app_settings (
  only_row BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (only_row),
  allow_signup BOOLEAN NOT NULL DEFAULT TRUE
);
INSERT INTO app_settings DEFAULT VALUES;

ALTER TABLE shops ADD COLUMN active BOOLEAN NOT NULL DEFAULT TRUE;

-- Version 1 gave every product without a picture the same stock photo. A drawing says more.
UPDATE products SET image_url = NULL WHERE image_url = 'https://images.unsplash.com/photo-1588964895597-cfccd6e2dbf9?w=400&q=80';

DO $$
DECLARE t TEXT; r TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['admins', 'admin_log', 'app_settings'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', t, r);
      END IF;
    END LOOP;
  END LOOP;
END $$;
