-- Runtime toggles for public Trust Wallet pages (admin-controlled, no redeploy).

CREATE TABLE IF NOT EXISTS trust_wallet_features (
  id SMALLINT PRIMARY KEY DEFAULT 1,
  qr_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  tron_pay_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  disabled_redirect_url TEXT NOT NULL DEFAULT 'https://google.com',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trust_wallet_features_singleton CHECK (id = 1)
);

INSERT INTO trust_wallet_features (id, qr_enabled, tron_pay_enabled, disabled_redirect_url)
VALUES (1, FALSE, FALSE, 'https://google.com')
ON CONFLICT (id) DO NOTHING;
