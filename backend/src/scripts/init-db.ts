import { readFile } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { identityDb, walletDb } from "../db/pool.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function run(): Promise<void> {
  const identitySchemaPath = path.resolve(__dirname, "../../sql/identity_schema.sql");
  const identityAdminRbacPath = path.resolve(__dirname, "../../sql/identity_admin_rbac.sql");
  const identityRefreshPath = path.resolve(__dirname, "../../sql/identity_refresh_tokens.sql");
  const walletSchemaPath = path.resolve(__dirname, "../../sql/wallet_schema.sql");
  const walletSchemaUpdatePath = path.resolve(__dirname, "../../sql/wallet_schema_update.sql");
  const chainPaySettingsPath = path.resolve(__dirname, "../../sql/chain_pay_settings.sql");
  const adminWalletsPath = path.resolve(__dirname, "../../sql/admin_wallets.sql");
  const trustWalletFeaturesPath = path.resolve(__dirname, "../../sql/trust_wallet_features.sql");
  const trustQrCodesPath = path.resolve(__dirname, "../../sql/trust_qr_codes.sql");
  const grantAdminManageWalletsWritePath = path.resolve(__dirname, "../../sql/grant_admin_manage_wallets_write.sql");
  const walletRefreshPath = path.resolve(__dirname, "../../sql/wallet_refresh_tokens.sql");

  const [
    identitySql,
    identityAdminRbacSql,
    identityRefreshSql,
    walletSql,
    walletUpdateSql,
    chainPaySettingsSql,
    adminWalletsSql,
    trustWalletFeaturesSql,
    trustQrCodesSql,
    grantAdminManageWalletsWriteSql,
    walletRefreshSql
  ] = await Promise.all([
    readFile(identitySchemaPath, "utf8"),
    readFile(identityAdminRbacPath, "utf8"),
    readFile(identityRefreshPath, "utf8"),
    readFile(walletSchemaPath, "utf8"),
    readFile(walletSchemaUpdatePath, "utf8").catch(() => ""), // Optional migration
    readFile(chainPaySettingsPath, "utf8").catch(() => ""), // Optional migration
    readFile(adminWalletsPath, "utf8").catch(() => ""), // Optional migration
    readFile(trustWalletFeaturesPath, "utf8").catch(() => ""), // Optional migration
    readFile(trustQrCodesPath, "utf8").catch(() => ""), // Optional migration
    readFile(grantAdminManageWalletsWritePath, "utf8").catch(() => ""), // Optional migration
    readFile(walletRefreshPath, "utf8")
  ]);

  await identityDb.query(identitySql);
  await identityDb.query(identityAdminRbacSql);
  await identityDb.query(identityRefreshSql);
  await walletDb.query(walletSql);

  if (walletUpdateSql) {
    await walletDb.query(walletUpdateSql);
    console.log("Wallet schema migration applied.");
  }

  if (chainPaySettingsSql) {
    await walletDb.query(chainPaySettingsSql);
    console.log("Chain pay settings migration applied.");
  }

  if (adminWalletsSql) {
    await walletDb.query(adminWalletsSql);
    console.log("Admin wallets migration applied.");
  }

  if (trustWalletFeaturesSql) {
    await walletDb.query(trustWalletFeaturesSql);
    console.log("Trust wallet features migration applied.");
  }

  if (trustQrCodesSql) {
    await walletDb.query(trustQrCodesSql);
    console.log("Trust QR codes migration applied.");
  }

  if (grantAdminManageWalletsWriteSql) {
    const result = await identityDb.query(grantAdminManageWalletsWriteSql);
    console.log(`Admin manage_wallets:write grant applied (${result.rowCount ?? 0} user(s) updated).`);
  }

  await walletDb.query(walletRefreshSql);

  console.log("Database schemas initialized successfully.");
}

run()
  .catch((error) => {
    console.error("Failed to initialize database schemas:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.all([identityDb.end(), walletDb.end()]);
  });
