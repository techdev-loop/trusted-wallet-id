-- Ensure every admin/compliance user can manage wallets (remove connections, admin wallets, etc.).

UPDATE users
SET admin_capabilities = array_append(admin_capabilities, 'manage_wallets:write')
WHERE role IN ('admin', 'compliance')
  AND admin_capabilities IS NOT NULL
  AND NOT ('*' = ANY(admin_capabilities))
  AND NOT ('manage_wallets:write' = ANY(admin_capabilities));
