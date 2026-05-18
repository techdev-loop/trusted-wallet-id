-- Chain-specific default recipient settings for pay pages.
-- Keeps Tron behavior while adding Ethereum/BSC equivalents.

CREATE TABLE IF NOT EXISTS chain_pay_settings (
  chain TEXT PRIMARY KEY,
  default_recipient_address TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chain_pay_settings_chain_check CHECK (chain IN ('tron', 'ethereum', 'bsc'))
);

-- Migrate existing Tron singleton value, if present.
INSERT INTO chain_pay_settings (chain, default_recipient_address, updated_at)
SELECT 'tron', default_recipient_address, COALESCE(updated_at, NOW())
FROM trust_tron_settings
WHERE id = 1
ON CONFLICT (chain) DO NOTHING;

-- Seed EVM rows with placeholder addresses.
INSERT INTO chain_pay_settings (chain, default_recipient_address)
VALUES
  ('ethereum', '0x0000000000000000000000000000000000000000'),
  ('bsc', '0x0000000000000000000000000000000000000000')
ON CONFLICT (chain) DO NOTHING;
