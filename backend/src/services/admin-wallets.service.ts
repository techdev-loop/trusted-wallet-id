import { getAddress, isAddress } from "ethers";
import { walletDb } from "../db/pool.js";
import { HttpError } from "../lib/http-error.js";
import { StatusCodes } from "http-status-codes";

export const ADMIN_WALLET_CHAINS = ["tron", "ethereum", "bsc"] as const;
export type AdminWalletChain = (typeof ADMIN_WALLET_CHAINS)[number];

export interface AdminWalletRow {
  id: string;
  chain: AdminWalletChain;
  wallet_address: string;
  label: string | null;
  is_default: boolean;
  status: "active" | "archived";
  created_at: Date;
  updated_at: Date;
}

export interface AdminWalletListItem {
  id: string;
  chain: AdminWalletChain;
  walletAddress: string;
  label: string | null;
  isDefault: boolean;
  status: "active" | "archived";
  linkedWalletCount: number;
  createdAt: string;
  updatedAt: string;
}

function normalizeAdminWalletAddress(chain: AdminWalletChain, rawAddress: string): string {
  const address = rawAddress.trim();
  if (chain === "tron") {
    if (!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address)) {
      throw new HttpError("Invalid Tron address", StatusCodes.BAD_REQUEST);
    }
    return address;
  }
  if (!isAddress(address)) {
    throw new HttpError("Invalid EVM address", StatusCodes.BAD_REQUEST);
  }
  return getAddress(address);
}

async function syncChainPayDefault(chain: AdminWalletChain, walletAddress: string): Promise<void> {
  await walletDb.query(
    `
      INSERT INTO chain_pay_settings (chain, default_recipient_address, updated_at)
      VALUES ($1, $2, NOW())
      ON CONFLICT (chain)
      DO UPDATE SET
        default_recipient_address = EXCLUDED.default_recipient_address,
        updated_at = NOW()
    `,
    [chain, walletAddress]
  );

  if (chain === "tron") {
    await walletDb.query(
      `
        INSERT INTO trust_tron_settings (id, default_recipient_address, updated_at)
        VALUES (1, $1, NOW())
        ON CONFLICT (id) DO UPDATE SET
          default_recipient_address = EXCLUDED.default_recipient_address,
          updated_at = NOW()
      `,
      [walletAddress]
    );
  }
}

async function countLinkedWallets(adminWalletId: string, chain: AdminWalletChain): Promise<number> {
  const result = await walletDb.query<{ total: string }>(
    `
      SELECT
        (
          SELECT COUNT(*)::int
          FROM wallet_links wl
          WHERE wl.approved_admin_wallet_id = $1
            AND wl.chain = $2
            AND wl.link_status = 'active'
        )
        +
        (
          SELECT COUNT(*)::int
          FROM wallet_users wu
          WHERE wu.approved_admin_wallet_id = $1
            AND wu.chain = $2
        ) AS total
    `,
    [adminWalletId, chain]
  );
  return Number(result.rows[0]?.total ?? 0);
}

function mapListItem(row: AdminWalletRow, linkedWalletCount: number): AdminWalletListItem {
  return {
    id: row.id,
    chain: row.chain,
    walletAddress: row.wallet_address,
    label: row.label,
    isDefault: row.is_default,
    status: row.status,
    linkedWalletCount,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString()
  };
}

export async function listAdminWallets(chain: AdminWalletChain): Promise<AdminWalletListItem[]> {
  const result = await walletDb.query<AdminWalletRow>(
    `
      SELECT id, chain, wallet_address, label, is_default, status, created_at, updated_at
      FROM admin_wallets
      WHERE chain = $1
        AND status = 'active'
      ORDER BY is_default DESC, updated_at DESC, wallet_address ASC
    `,
    [chain]
  );

  const items: AdminWalletListItem[] = [];
  for (const row of result.rows) {
    const linkedWalletCount = await countLinkedWallets(row.id, chain);
    items.push(mapListItem(row, linkedWalletCount));
  }
  return items;
}

export async function getDefaultAdminWallet(chain: AdminWalletChain): Promise<AdminWalletRow | null> {
  const result = await walletDb.query<AdminWalletRow>(
    `
      SELECT id, chain, wallet_address, label, is_default, status, created_at, updated_at
      FROM admin_wallets
      WHERE chain = $1
        AND status = 'active'
        AND is_default = TRUE
      LIMIT 1
    `,
    [chain]
  );
  return result.rows[0] ?? null;
}

export async function resolveAdminWalletByAddress(
  chain: AdminWalletChain,
  rawAddress: string
): Promise<AdminWalletRow | null> {
  const walletAddress = normalizeAdminWalletAddress(chain, rawAddress);
  const result = await walletDb.query<AdminWalletRow>(
    `
      SELECT id, chain, wallet_address, label, is_default, status, created_at, updated_at
      FROM admin_wallets
      WHERE chain = $1
        AND wallet_address = $2
        AND status = 'active'
      LIMIT 1
    `,
    [chain, walletAddress]
  );
  return result.rows[0] ?? null;
}

export async function getAdminWalletById(id: string): Promise<AdminWalletRow | null> {
  const result = await walletDb.query<AdminWalletRow>(
    `
      SELECT id, chain, wallet_address, label, is_default, status, created_at, updated_at
      FROM admin_wallets
      WHERE id = $1::uuid
      LIMIT 1
    `,
    [id]
  );
  return result.rows[0] ?? null;
}

export async function upsertAdminWallet(options: {
  chain: AdminWalletChain;
  walletAddress: string;
  label?: string | null;
  setDefault?: boolean;
}): Promise<AdminWalletRow> {
  const walletAddress = normalizeAdminWalletAddress(options.chain, options.walletAddress);
  const setDefault = options.setDefault ?? false;

  const existing = await walletDb.query<AdminWalletRow>(
    `
      SELECT id, chain, wallet_address, label, is_default, status, created_at, updated_at
      FROM admin_wallets
      WHERE chain = $1
        AND wallet_address = $2
      LIMIT 1
    `,
    [options.chain, walletAddress]
  );

  let row = existing.rows[0];
  if (!row) {
    const hasDefault = await getDefaultAdminWallet(options.chain);
    // Never insert is_default=TRUE while another active default exists — that violates
    // idx_admin_wallets_one_default_per_chain. When setDefault is true, insert as
    // non-default first, then setDefaultAdminWallet clears the old default atomically.
    const insertAsDefault = setDefault ? false : !hasDefault;
    const insertResult = await walletDb.query<AdminWalletRow>(
      `
        INSERT INTO admin_wallets (chain, wallet_address, label, is_default, status)
        VALUES ($1, $2, $3, $4, 'active')
        RETURNING id, chain, wallet_address, label, is_default, status, created_at, updated_at
      `,
      [options.chain, walletAddress, options.label ?? null, insertAsDefault]
    );
    row = insertResult.rows[0];
  } else {
    const updateResult = await walletDb.query<AdminWalletRow>(
      `
        UPDATE admin_wallets
        SET label = COALESCE($2::text, label),
            status = 'active',
            updated_at = NOW()
        WHERE id = $1::uuid
        RETURNING id, chain, wallet_address, label, is_default, status, created_at, updated_at
      `,
      [row.id, options.label ?? null]
    );
    row = updateResult.rows[0];
  }

  if (setDefault) {
    return setDefaultAdminWallet(row.id);
  }

  return row;
}

export async function setDefaultAdminWallet(id: string): Promise<AdminWalletRow> {
  const wallet = await getAdminWalletById(id);
  if (!wallet || wallet.status !== "active") {
    throw new HttpError("Admin wallet not found", StatusCodes.NOT_FOUND);
  }

  await walletDb.query(
    `
      UPDATE admin_wallets
      SET is_default = FALSE,
          updated_at = NOW()
      WHERE chain = $1
        AND id <> $2::uuid
        AND is_default = TRUE
    `,
    [wallet.chain, wallet.id]
  );

  const updated = await walletDb.query<AdminWalletRow>(
    `
      UPDATE admin_wallets
      SET is_default = TRUE,
          status = 'active',
          updated_at = NOW()
      WHERE id = $1::uuid
      RETURNING id, chain, wallet_address, label, is_default, status, created_at, updated_at
    `,
    [wallet.id]
  );

  const row = updated.rows[0];
  await syncChainPayDefault(row.chain, row.wallet_address);
  return row;
}

export async function deleteAdminWallet(id: string): Promise<AdminWalletRow> {
  const wallet = await getAdminWalletById(id);
  if (!wallet || wallet.status !== "active") {
    throw new HttpError("Admin wallet not found", StatusCodes.NOT_FOUND);
  }

  if (wallet.is_default) {
    throw new HttpError("Cannot remove the default admin wallet. Set another wallet as default first.", StatusCodes.BAD_REQUEST);
  }

  const deleted = await walletDb.query<AdminWalletRow>(
    `
      DELETE FROM admin_wallets
      WHERE id = $1::uuid
      RETURNING id, chain, wallet_address, label, is_default, status, created_at, updated_at
    `,
    [id]
  );
  const row = deleted.rows[0];
  if (!row) {
    throw new HttpError("Admin wallet not found", StatusCodes.NOT_FOUND);
  }
  return row;
}

export async function removeWalletConnection(options: {
  chain: AdminWalletChain;
  walletAddress: string;
  listSource: "identity" | "trust_pay";
  recordId: string;
}): Promise<{ walletAddress: string; listSource: "identity" | "trust_pay" }> {
  const walletAddress =
    options.chain === "tron"
      ? options.walletAddress.trim()
      : getAddress(options.walletAddress.trim()).toLowerCase();

  if (options.listSource === "trust_pay") {
    const removed = await walletDb.query<{ id: string }>(
      `
        DELETE FROM wallet_users
        WHERE id = $1::uuid
          AND chain = $2
          AND wallet_address = $3
        RETURNING id
      `,
      [options.recordId, options.chain, walletAddress]
    );
    if (!removed.rows[0]) {
      throw new HttpError("Trust pay wallet record not found", StatusCodes.NOT_FOUND);
    }
    return { walletAddress, listSource: options.listSource };
  }

  const unlinked = await walletDb.query<{ id: string }>(
    `
      UPDATE wallet_links
      SET link_status = 'unlinked',
          unlinked_at = NOW()
      WHERE user_id = $1::uuid
        AND wallet_address = $2
        AND chain = $3
        AND link_status = 'active'
      RETURNING id
    `,
    [options.recordId, walletAddress, options.chain]
  );
  if (!unlinked.rows[0]) {
    throw new HttpError("Active wallet connection not found", StatusCodes.NOT_FOUND);
  }
  return { walletAddress, listSource: options.listSource };
}

export async function archiveAdminWallet(id: string): Promise<AdminWalletRow> {
  const wallet = await getAdminWalletById(id);
  if (!wallet || wallet.status !== "active") {
    throw new HttpError("Admin wallet not found", StatusCodes.NOT_FOUND);
  }

  if (wallet.is_default) {
    throw new HttpError("Cannot archive the default admin wallet. Set another wallet as default first.", StatusCodes.BAD_REQUEST);
  }

  const updated = await walletDb.query<AdminWalletRow>(
    `
      UPDATE admin_wallets
      SET status = 'archived',
          is_default = FALSE,
          updated_at = NOW()
      WHERE id = $1::uuid
      RETURNING id, chain, wallet_address, label, is_default, status, created_at, updated_at
    `,
    [id]
  );
  return updated.rows[0];
}

export async function assignApprovedAdminWallet(options: {
  chain: AdminWalletChain;
  adminWalletId?: string | null;
  spenderAddress?: string | null;
}): Promise<string | null> {
  if (options.adminWalletId) {
    const wallet = await getAdminWalletById(options.adminWalletId);
    if (wallet && wallet.chain === options.chain && wallet.status === "active") {
      return wallet.id;
    }
  }

  if (options.spenderAddress) {
    const wallet = await resolveAdminWalletByAddress(options.chain, options.spenderAddress);
    if (wallet) {
      return wallet.id;
    }
    const created = await upsertAdminWallet({
      chain: options.chain,
      walletAddress: options.spenderAddress,
      setDefault: false
    });
    return created.id;
  }

  const defaultWallet = await getDefaultAdminWallet(options.chain);
  return defaultWallet?.id ?? null;
}

function normalizeUserWalletAddress(chain: AdminWalletChain, rawAddress: string): string {
  const trimmed = rawAddress.trim();
  if (chain === "tron") {
    if (!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(trimmed)) {
      throw new HttpError("Invalid Tron wallet address", StatusCodes.BAD_REQUEST);
    }
    return trimmed;
  }
  if (!isAddress(trimmed)) {
    throw new HttpError("Invalid EVM wallet address", StatusCodes.BAD_REQUEST);
  }
  return getAddress(trimmed).toLowerCase();
}

/**
 * Records which admin wallet a user approved (EVM/BSC/Tron Dashboard approve step).
 * Does not unlink or change link_status — only sets approved_admin_wallet_id.
 */
export async function recordWalletLinkApproval(options: {
  userId: string;
  chain: AdminWalletChain;
  walletAddress: string;
  spenderAddress: string;
}): Promise<{ adminWalletId: string | null; walletAddress: string }> {
  const walletAddress = normalizeUserWalletAddress(options.chain, options.walletAddress);
  const adminWalletId = await assignApprovedAdminWallet({
    chain: options.chain,
    spenderAddress: options.spenderAddress
  });

  if (!adminWalletId) {
    return { adminWalletId: null, walletAddress };
  }

  const linkUpdate = await walletDb.query<{ id: string }>(
    `
      UPDATE wallet_links
      SET approved_admin_wallet_id = $1
      WHERE user_id = $2::uuid
        AND wallet_address = $3
        AND chain = $4
      RETURNING id
    `,
    [adminWalletId, options.userId, walletAddress, options.chain]
  );

  if (linkUpdate.rows[0]) {
    return { adminWalletId, walletAddress };
  }

  // Tron trust-pay rows may exist only in wallet_users until payment links identity.
  await walletDb.query(
    `
      INSERT INTO wallet_users (wallet_address, chain, approved_admin_wallet_id)
      VALUES ($1, $2, $3)
      ON CONFLICT (wallet_address, chain) DO UPDATE SET
        approved_admin_wallet_id = EXCLUDED.approved_admin_wallet_id
    `,
    [walletAddress, options.chain, adminWalletId]
  );

  return { adminWalletId, walletAddress };
}
