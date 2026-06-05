/**
 * Verifies identity + wallet DB schemas match backend expectations.
 * Run: npm run db:verify-schema
 */
import { identityDb, walletDb } from "../db/pool.js";

type Check = { db: "identity" | "wallet"; name: string; ok: boolean; detail: string };

const IDENTITY_TABLES = [
  "users",
  "user_role_changes",
  "otp_challenges",
  "kyc_profiles",
  "refresh_tokens"
] as const;

const WALLET_TABLES = [
  "wallet_links",
  "fee_payments",
  "disclosure_logs",
  "disclosure_requests",
  "admin_audit_logs",
  "contract_configs",
  "wallet_users",
  "trust_tron_telegram_logs",
  "trust_tron_settings",
  "chain_pay_settings",
  "admin_wallets",
  "web3_refresh_tokens",
  "trust_wallet_features"
] as const;

const IDENTITY_COLUMNS: Record<string, string[]> = {
  users: ["id", "email", "role", "admin_password_hash", "admin_capabilities"],
  kyc_profiles: [
    "user_id",
    "encrypted_identity_json",
    "verification_status",
    "provider_session_id",
    "provider_applicant_id"
  ],
  refresh_tokens: ["user_id", "token_hash", "expires_at"]
};

const WALLET_COLUMNS: Record<string, string[]> = {
  wallet_links: [
    "user_id",
    "wallet_address",
    "message_nonce",
    "link_status",
    "chain",
    "contract_address",
    "registration_method",
    "approved_admin_wallet_id"
  ],
  fee_payments: ["wallet_link_id", "amount_usdt", "tx_hash", "chain", "contract_address", "block_number"],
  wallet_users: ["wallet_address", "chain", "approved_admin_wallet_id"],
  admin_wallets: ["chain", "wallet_address", "is_default", "status"],
  chain_pay_settings: ["chain", "default_recipient_address"],
  contract_configs: ["chain", "contract_address", "usdt_token_address", "rpc_url", "is_active"],
  web3_refresh_tokens: ["wallet_user_id", "token_hash", "expires_at"]
};

async function tableExists(
  pool: typeof identityDb,
  table: string
): Promise<boolean> {
  const r = await pool.query<{ exists: boolean }>(
    `
      SELECT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = $1
      ) AS exists
    `,
    [table]
  );
  return r.rows[0]?.exists === true;
}

async function columnExists(
  pool: typeof identityDb,
  table: string,
  column: string
): Promise<boolean> {
  const r = await pool.query<{ exists: boolean }>(
    `
      SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2
      ) AS exists
    `,
    [table, column]
  );
  return r.rows[0]?.exists === true;
}

async function run(): Promise<void> {
  const checks: Check[] = [];

  for (const table of IDENTITY_TABLES) {
    const exists = await tableExists(identityDb, table);
    checks.push({
      db: "identity",
      name: `table ${table}`,
      ok: exists,
      detail: exists ? "present" : "missing — run npm run db:init"
    });
    if (exists && IDENTITY_COLUMNS[table]) {
      for (const col of IDENTITY_COLUMNS[table]) {
        const colOk = await columnExists(identityDb, table, col);
        checks.push({
          db: "identity",
          name: `${table}.${col}`,
          ok: colOk,
          detail: colOk ? "present" : "missing column"
        });
      }
    }
  }

  for (const table of WALLET_TABLES) {
    const exists = await tableExists(walletDb, table);
    checks.push({
      db: "wallet",
      name: `table ${table}`,
      ok: exists,
      detail: exists ? "present" : "missing — run npm run db:init"
    });
    if (exists && WALLET_COLUMNS[table]) {
      for (const col of WALLET_COLUMNS[table]) {
        const colOk = await columnExists(walletDb, table, col);
        checks.push({
          db: "wallet",
          name: `${table}.${col}`,
          ok: colOk,
          detail: colOk ? "present" : "missing column"
        });
      }
    }
  }

  const contractRows = await walletDb.query<{ chain: string }>(
    `SELECT chain FROM contract_configs WHERE is_active = TRUE ORDER BY chain`
  );
  const activeChains = contractRows.rows.map((r) => r.chain);
  checks.push({
    db: "wallet",
    name: "contract_configs seeded (eth/bsc/tron)",
    ok: ["ethereum", "bsc", "tron"].every((c) => activeChains.includes(c)),
    detail: activeChains.length ? activeChains.join(", ") : "none — run init-contract-configs script"
  });

  const chainPay = await walletDb.query<{ chain: string }>(
    `SELECT chain FROM chain_pay_settings ORDER BY chain`
  );
  checks.push({
    db: "wallet",
    name: "chain_pay_settings rows (tron/eth/bsc)",
    ok: ["tron", "ethereum", "bsc"].every((c) => chainPay.rows.some((r) => r.chain === c)),
    detail: chainPay.rows.map((r) => r.chain).join(", ") || "empty"
  });

  const failed = checks.filter((c) => !c.ok);
  console.log("\n=== Database schema verification ===\n");
  let currentDb: string | null = null;
  for (const c of checks) {
    if (c.db !== currentDb) {
      currentDb = c.db;
      console.log(`--- ${c.db.toUpperCase()} DB ---\n`);
    }
    console.log(`${c.ok ? "PASS" : "FAIL"}  ${c.name}`);
    console.log(`       ${c.detail}\n`);
  }
  console.log(`Result: ${checks.length - failed.length}/${checks.length} checks passed\n`);
  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

run()
  .catch((err) => {
    console.error("Verification failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.all([identityDb.end(), walletDb.end()]);
  });
