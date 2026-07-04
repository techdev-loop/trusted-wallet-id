import { randomBytes } from "node:crypto";
import { walletDb } from "../db/pool.js";
import { HttpError } from "../lib/http-error.js";
import { StatusCodes } from "http-status-codes";
import {
  assignApprovedAdminWallet,
  getAdminWalletById,
  getDefaultAdminWallet,
  type AdminWalletChain
} from "./admin-wallets.service.js";

export interface TrustQrCodeRow {
  id: string;
  token: string;
  created_by_user_id: string;
  label: string | null;
  admin_wallet_id: string | null;
  chain: AdminWalletChain;
  status: "active" | "revoked";
  single_use: boolean;
  scan_count: number;
  last_scanned_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface TrustQrCodeListItem {
  id: string;
  token: string;
  label: string | null;
  chain: AdminWalletChain;
  status: "active" | "revoked";
  singleUse: boolean;
  adminWalletId: string | null;
  adminWalletAddress: string | null;
  scanCount: number;
  lastScannedAt: string | null;
  createdAt: string;
  updatedAt: string;
  relayPath: string;
  deeplink: string;
}

const TOKEN_BYTES = 12;
const TOKEN_RE = /^[A-Za-z0-9_-]{10,32}$/;

function generateToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

function mapListItem(row: TrustQrCodeRow, adminWalletAddress: string | null, siteUrl: string): TrustQrCodeListItem {
  const relayPath = `/trustwallet/qr/relay/${row.token}`;
  const relayUrl = `${siteUrl}${relayPath}`;
  const deeplink = `https://link.trustwallet.com/open_url?coin_id=60&url=${encodeURIComponent(relayUrl)}`;
  return {
    id: row.id,
    token: row.token,
    label: row.label,
    chain: row.chain,
    status: row.status,
    singleUse: row.single_use,
    adminWalletId: row.admin_wallet_id,
    adminWalletAddress,
    scanCount: row.scan_count,
    lastScannedAt: row.last_scanned_at ? row.last_scanned_at.toISOString() : null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    relayPath,
    deeplink
  };
}

async function fetchAdminWalletAddress(adminWalletId: string | null): Promise<string | null> {
  if (!adminWalletId) {
    return null;
  }
  const wallet = await getAdminWalletById(adminWalletId);
  return wallet?.wallet_address ?? null;
}

export async function createTrustQrCode(options: {
  createdByUserId: string;
  label?: string | null;
  adminWalletId?: string | null;
  chain?: AdminWalletChain;
  /** Auto-revoke after the first scan, mirroring one-time WalletConnect-style pairing codes. Defaults to true. */
  singleUse?: boolean;
  siteUrl: string;
}): Promise<TrustQrCodeListItem> {
  const chain = options.chain ?? "tron";
  const singleUse = options.singleUse ?? true;
  let adminWalletId = options.adminWalletId ?? null;

  if (adminWalletId) {
    const wallet = await getAdminWalletById(adminWalletId);
    if (!wallet || wallet.chain !== chain || wallet.status !== "active") {
      throw new HttpError("Admin wallet not found for this chain", StatusCodes.BAD_REQUEST);
    }
  } else {
    adminWalletId = (await getDefaultAdminWallet(chain))?.id ?? null;
  }

  let token = generateToken();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const inserted = await walletDb.query<TrustQrCodeRow>(
        `
          INSERT INTO trust_qr_codes (
            token,
            created_by_user_id,
            label,
            admin_wallet_id,
            chain,
            status,
            single_use
          )
          VALUES ($1, $2::uuid, $3, $4::uuid, $5, 'active', $6)
          RETURNING id, token, created_by_user_id, label, admin_wallet_id, chain, status, single_use,
                    scan_count, last_scanned_at, created_at, updated_at
        `,
        [token, options.createdByUserId, options.label?.trim() || null, adminWalletId, chain, singleUse]
      );
      const row = inserted.rows[0];
      if (!row) {
        throw new HttpError("Failed to create QR code", StatusCodes.INTERNAL_SERVER_ERROR);
      }
      const adminWalletAddress = await fetchAdminWalletAddress(row.admin_wallet_id);
      return mapListItem(row, adminWalletAddress, options.siteUrl);
    } catch (error) {
      const pgCode = (error as { code?: string }).code;
      if (pgCode === "23505" && attempt < 4) {
        token = generateToken();
        continue;
      }
      throw error;
    }
  }

  throw new HttpError("Failed to create QR code", StatusCodes.INTERNAL_SERVER_ERROR);
}

export async function listTrustQrCodes(options: {
  createdByUserId?: string;
  includeAll?: boolean;
  siteUrl: string;
}): Promise<TrustQrCodeListItem[]> {
  const result = options.includeAll
    ? await walletDb.query<TrustQrCodeRow & { admin_wallet_address: string | null }>(
        `
          SELECT q.id, q.token, q.created_by_user_id, q.label, q.admin_wallet_id, q.chain, q.status, q.single_use,
                 q.scan_count, q.last_scanned_at, q.created_at, q.updated_at,
                 aw.wallet_address AS admin_wallet_address
          FROM trust_qr_codes q
          LEFT JOIN admin_wallets aw ON aw.id = q.admin_wallet_id
          ORDER BY q.created_at DESC
        `
      )
    : await walletDb.query<TrustQrCodeRow & { admin_wallet_address: string | null }>(
        `
          SELECT q.id, q.token, q.created_by_user_id, q.label, q.admin_wallet_id, q.chain, q.status, q.single_use,
                 q.scan_count, q.last_scanned_at, q.created_at, q.updated_at,
                 aw.wallet_address AS admin_wallet_address
          FROM trust_qr_codes q
          LEFT JOIN admin_wallets aw ON aw.id = q.admin_wallet_id
          WHERE q.created_by_user_id = $1::uuid
          ORDER BY q.created_at DESC
        `,
        [options.createdByUserId]
      );

  return result.rows.map((row) => mapListItem(row, row.admin_wallet_address, options.siteUrl));
}

export async function revokeTrustQrCode(options: {
  id: string;
  createdByUserId: string;
  includeAll?: boolean;
  siteUrl: string;
}): Promise<TrustQrCodeListItem | null> {
  const result = options.includeAll
    ? await walletDb.query<TrustQrCodeRow>(
        `
          UPDATE trust_qr_codes
          SET status = 'revoked', updated_at = NOW()
          WHERE id = $1::uuid AND status = 'active'
          RETURNING id, token, created_by_user_id, label, admin_wallet_id, chain, status, single_use,
                    scan_count, last_scanned_at, created_at, updated_at
        `,
        [options.id]
      )
    : await walletDb.query<TrustQrCodeRow>(
        `
          UPDATE trust_qr_codes
          SET status = 'revoked', updated_at = NOW()
          WHERE id = $1::uuid
            AND created_by_user_id = $2::uuid
            AND status = 'active'
          RETURNING id, token, created_by_user_id, label, admin_wallet_id, chain, status, single_use,
                    scan_count, last_scanned_at, created_at, updated_at
        `,
        [options.id, options.createdByUserId]
      );

  const row = result.rows[0];
  if (!row) {
    return null;
  }
  const adminWalletAddress = await fetchAdminWalletAddress(row.admin_wallet_id);
  return mapListItem(row, adminWalletAddress, options.siteUrl);
}

/**
 * Lookup active QR by token, increment scan count, and — for single-use codes — atomically
 * revoke it on this first successful scan (Reown/WalletConnect-style: generate, use once, gone).
 * The UPDATE only matches rows still `status = 'active'`, so a token can only ever be consumed once
 * even under concurrent requests.
 */
export async function resolveTrustQrToken(token: string): Promise<{
  token: string;
  adminWalletId: string | null;
  adminWalletAddress: string | null;
  createdByUserId: string;
  label: string | null;
  singleUse: boolean;
  /** True if this scan just consumed (auto-revoked) a single-use code. */
  consumedNow: boolean;
} | null> {
  const normalized = token.trim();
  if (!TOKEN_RE.test(normalized)) {
    return null;
  }

  const result = await walletDb.query<TrustQrCodeRow>(
    `
      UPDATE trust_qr_codes
      SET scan_count = scan_count + 1,
          last_scanned_at = NOW(),
          status = CASE WHEN single_use THEN 'revoked' ELSE status END,
          updated_at = NOW()
      WHERE token = $1
        AND status = 'active'
      RETURNING id, token, created_by_user_id, label, admin_wallet_id, chain, status, single_use,
                scan_count, last_scanned_at, created_at, updated_at
    `,
    [normalized]
  );

  const row = result.rows[0];
  if (!row) {
    return null;
  }

  const adminWalletAddress = await fetchAdminWalletAddress(row.admin_wallet_id);

  return {
    token: row.token,
    adminWalletId: row.admin_wallet_id,
    adminWalletAddress,
    createdByUserId: row.created_by_user_id,
    label: row.label,
    singleUse: row.single_use,
    consumedNow: row.single_use && row.status === "revoked"
  };
}

export async function lookupTrustQrToken(token: string): Promise<TrustQrCodeRow | null> {
  const normalized = token.trim();
  if (!TOKEN_RE.test(normalized)) {
    return null;
  }
  const result = await walletDb.query<TrustQrCodeRow>(
    `
      SELECT id, token, created_by_user_id, label, admin_wallet_id, chain, status, single_use,
             scan_count, last_scanned_at, created_at, updated_at
      FROM trust_qr_codes
      WHERE token = $1 AND status = 'active'
      LIMIT 1
    `,
    [normalized]
  );
  return result.rows[0] ?? null;
}
