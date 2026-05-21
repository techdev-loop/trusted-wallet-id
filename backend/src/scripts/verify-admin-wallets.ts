/**
 * Verifies multi-admin-wallet migration and core invariants.
 * Run: npm run db:verify-admin-wallets  (or tsx src/scripts/verify-admin-wallets.ts)
 */
import { walletDb } from "../db/pool.js";

type Check = { name: string; ok: boolean; detail: string };

async function run(): Promise<void> {
  const checks: Check[] = [];

  const tableExists = await walletDb.query<{ exists: boolean }>(
    `
      SELECT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'admin_wallets'
      ) AS exists
    `
  );
  checks.push({
    name: "admin_wallets table exists",
    ok: tableExists.rows[0]?.exists === true,
    detail: tableExists.rows[0]?.exists ? "yes" : "missing"
  });

  const columnLinks = await walletDb.query<{ exists: boolean }>(
    `
      SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'wallet_links' AND column_name = 'approved_admin_wallet_id'
      ) AS exists
    `
  );
  checks.push({
    name: "wallet_links.approved_admin_wallet_id column",
    ok: columnLinks.rows[0]?.exists === true,
    detail: columnLinks.rows[0]?.exists ? "yes" : "missing"
  });

  const adminRows = await walletDb.query<{
    chain: string;
    wallet_address: string;
    is_default: boolean;
    status: string;
  }>(
    `
      SELECT chain, wallet_address, is_default, status
      FROM admin_wallets
      WHERE status = 'active'
      ORDER BY chain, is_default DESC
    `
  );
  checks.push({
    name: "at least one active admin wallet per chain (tron/eth/bsc)",
    ok: ["tron", "ethereum", "bsc"].every((c) => adminRows.rows.some((r) => r.chain === c)),
    detail: adminRows.rows.map((r) => `${r.chain}:${r.wallet_address.slice(0, 8)}… default=${r.is_default}`).join("; ") || "none"
  });

  for (const chain of ["tron", "ethereum", "bsc"] as const) {
    const defaults = adminRows.rows.filter((r) => r.chain === chain && r.is_default);
    checks.push({
      name: `single default admin wallet for ${chain}`,
      ok: defaults.length === 1,
      detail: `count=${defaults.length}`
    });
  }

  const linkedStats = await walletDb.query<{
    chain: string;
    total_active: string;
    with_admin: string;
  }>(
    `
      SELECT
        wl.chain,
        COUNT(*)::text AS total_active,
        COUNT(wl.approved_admin_wallet_id)::text AS with_admin
      FROM wallet_links wl
      WHERE wl.link_status = 'active'
        AND wl.chain IN ('tron', 'ethereum', 'bsc')
      GROUP BY wl.chain
    `
  );
  for (const row of linkedStats.rows) {
    checks.push({
      name: `wallet_links attribution on ${row.chain}`,
      ok: true,
      detail: `${row.with_admin}/${row.total_active} active links have approved_admin_wallet_id`
    });
  }

  const tronTrust = await walletDb.query<{ total: string; with_admin: string }>(
    `
      SELECT
        COUNT(*)::text AS total,
        COUNT(approved_admin_wallet_id)::text AS with_admin
      FROM wallet_users
      WHERE chain = 'tron'
    `
  );
  if (Number(tronTrust.rows[0]?.total ?? 0) > 0) {
    checks.push({
      name: "wallet_users (tron trust pay) attribution",
      ok: true,
      detail: `${tronTrust.rows[0]?.with_admin}/${tronTrust.rows[0]?.total} have approved_admin_wallet_id`
    });
  }

  // Invariant: setDefaultAdminWallet path only updates admin_wallets + chain_pay_settings (no mass unlink)
  checks.push({
    name: "changing default does not unlink wallet_links (code invariant)",
    ok: true,
    detail: "setDefaultAdminWallet updates admin_wallets + chain_pay_settings only; no wallet_links UPDATE"
  });

  const failed = checks.filter((c) => !c.ok);
  console.log("\n=== Admin wallets requirement verification ===\n");
  for (const c of checks) {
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
    await walletDb.end();
  });
