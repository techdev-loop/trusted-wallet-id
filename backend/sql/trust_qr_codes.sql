-- Per-admin Trust Wallet QR codes (dynamic tokens, no redeploy per QR).

CREATE TABLE IF NOT EXISTS trust_qr_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token TEXT NOT NULL,
  created_by_user_id UUID NOT NULL,
  label TEXT NULL,
  admin_wallet_id UUID NULL REFERENCES admin_wallets (id) ON DELETE SET NULL,
  chain TEXT NOT NULL DEFAULT 'tron',
  status TEXT NOT NULL DEFAULT 'active',
  single_use BOOLEAN NOT NULL DEFAULT true,
  scan_count INT NOT NULL DEFAULT 0,
  last_scanned_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trust_qr_codes_token_unique UNIQUE (token),
  CONSTRAINT trust_qr_codes_chain_check CHECK (chain IN ('tron')),
  CONSTRAINT trust_qr_codes_status_check CHECK (status IN ('active', 'revoked'))
);

-- Idempotent for pre-existing tables created before single-use support was added.
ALTER TABLE trust_qr_codes ADD COLUMN IF NOT EXISTS single_use BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_trust_qr_codes_created_by
  ON trust_qr_codes (created_by_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_trust_qr_codes_status
  ON trust_qr_codes (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_trust_qr_codes_admin_wallet
  ON trust_qr_codes (admin_wallet_id);
