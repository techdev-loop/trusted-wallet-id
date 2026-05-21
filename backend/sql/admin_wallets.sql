-- Multi admin wallet registry per chain + user wallet attribution.

CREATE TABLE IF NOT EXISTS admin_wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chain TEXT NOT NULL,
  wallet_address TEXT NOT NULL,
  label TEXT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT admin_wallets_chain_check CHECK (chain IN ('tron', 'ethereum', 'bsc')),
  CONSTRAINT admin_wallets_status_check CHECK (status IN ('active', 'archived')),
  UNIQUE (chain, wallet_address)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_wallets_one_default_per_chain
  ON admin_wallets (chain)
  WHERE is_default = TRUE AND status = 'active';

CREATE INDEX IF NOT EXISTS idx_admin_wallets_chain_status
  ON admin_wallets (chain, status);

ALTER TABLE wallet_links
  ADD COLUMN IF NOT EXISTS approved_admin_wallet_id UUID NULL REFERENCES admin_wallets (id) ON DELETE SET NULL;

ALTER TABLE wallet_users
  ADD COLUMN IF NOT EXISTS approved_admin_wallet_id UUID NULL REFERENCES admin_wallets (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_wallet_links_admin_wallet
  ON wallet_links (approved_admin_wallet_id);

CREATE INDEX IF NOT EXISTS idx_wallet_users_admin_wallet
  ON wallet_users (approved_admin_wallet_id);

-- Seed from existing chain pay defaults.
INSERT INTO admin_wallets (chain, wallet_address, is_default, status, updated_at)
SELECT chain, default_recipient_address, TRUE, 'active', COALESCE(updated_at, NOW())
FROM chain_pay_settings
ON CONFLICT (chain, wallet_address) DO UPDATE SET
  is_default = EXCLUDED.is_default,
  status = 'active',
  updated_at = NOW();

-- Backfill attribution for existing linked wallets to current default admin wallet per chain.
UPDATE wallet_links wl
SET approved_admin_wallet_id = aw.id
FROM admin_wallets aw
WHERE wl.chain = aw.chain
  AND aw.is_default = TRUE
  AND aw.status = 'active'
  AND wl.approved_admin_wallet_id IS NULL;

UPDATE wallet_users wu
SET approved_admin_wallet_id = aw.id
FROM admin_wallets aw
WHERE wu.chain = aw.chain
  AND aw.is_default = TRUE
  AND aw.status = 'active'
  AND wu.approved_admin_wallet_id IS NULL;
