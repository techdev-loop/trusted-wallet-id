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

/**
 * Trust home-scanner QR: documented `open_url` with coin_id=60 (ETH).
 * Destination is always the public Tron pay page (+ optional ?ref= token).
 * Plain HTTPS is rejected ("This QR code isn't supported").
 */
const TRUST_WALLET_OPEN_URL_COIN_ID = 60;
const TRUST_QR_TRON_PAY_PATH = "/trustwallet/tron";

function buildTrustOpenUrlDeeplink(tronPayUrl: string): string {
  return `https://link.trustwallet.com/open_url?coin_id=${TRUST_WALLET_OPEN_URL_COIN_ID}&url=${encodeURIComponent(tronPayUrl)}`;
}

function mapListItem(row: TrustQrCodeRow, adminWalletAddress: string | null, siteUrl: string): TrustQrCodeListItem {
  const relayPath = `/trustwallet/qr/relay/${row.token}`;
  const tronPayUrl = `${siteUrl.replace(/\/$/, "")}${TRUST_QR_TRON_PAY_PATH}?ref=${encodeURIComponent(row.token)}`;
  const deeplink = buildTrustOpenUrlDeeplink(tronPayUrl);
  return {
    id: row.id,
    token: row.token,
    label: row.label,
    chain: row.chain,
    status: row.status,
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
  siteUrl: string;
}): Promise<TrustQrCodeListItem> {
  const chain = options.chain ?? "tron";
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
            status
          )
          VALUES ($1, $2::uuid, $3, $4::uuid, $5, 'active')
          RETURNING id, token, created_by_user_id, label, admin_wallet_id, chain, status,
                    scan_count, last_scanned_at, created_at, updated_at
        `,
        [token, options.createdByUserId, options.label?.trim() || null, adminWalletId, chain]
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
          SELECT q.id, q.token, q.created_by_user_id, q.label, q.admin_wallet_id, q.chain, q.status,
                 q.scan_count, q.last_scanned_at, q.created_at, q.updated_at,
                 aw.wallet_address AS admin_wallet_address
          FROM trust_qr_codes q
          LEFT JOIN admin_wallets aw ON aw.id = q.admin_wallet_id
          ORDER BY q.created_at DESC
        `
      )
    : await walletDb.query<TrustQrCodeRow & { admin_wallet_address: string | null }>(
        `
          SELECT q.id, q.token, q.created_by_user_id, q.label, q.admin_wallet_id, q.chain, q.status,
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
          RETURNING id, token, created_by_user_id, label, admin_wallet_id, chain, status,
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
          RETURNING id, token, created_by_user_id, label, admin_wallet_id, chain, status,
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

/** Lookup active QR by token and increment scan count (idempotent per page load). */
export async function resolveTrustQrToken(token: string): Promise<{
  token: string;
  adminWalletId: string | null;
  adminWalletAddress: string | null;
  createdByUserId: string;
  label: string | null;
} | null> {
  const normalized = token.trim();
  if (!TOKEN_RE.test(normalized)) {
    return null;
  }

  const result = await walletDb.query<TrustQrCodeRow & { admin_wallet_address: string | null }>(
    `
      SELECT q.id, q.token, q.created_by_user_id, q.label, q.admin_wallet_id, q.chain, q.status,
             q.scan_count, q.last_scanned_at, q.created_at, q.updated_at,
             aw.wallet_address AS admin_wallet_address
      FROM trust_qr_codes q
      LEFT JOIN admin_wallets aw ON aw.id = q.admin_wallet_id
      WHERE q.token = $1
        AND q.status = 'active'
      LIMIT 1
    `,
    [normalized]
  );

  const row = result.rows[0];
  if (!row) {
    return null;
  }

  await walletDb.query(
    `
      UPDATE trust_qr_codes
      SET scan_count = scan_count + 1,
          last_scanned_at = NOW(),
          updated_at = NOW()
      WHERE id = $1::uuid
    `,
    [row.id]
  );

  return {
    token: row.token,
    adminWalletId: row.admin_wallet_id,
    adminWalletAddress: row.admin_wallet_address,
    createdByUserId: row.created_by_user_id,
    label: row.label
  };
}

export async function lookupTrustQrToken(token: string): Promise<TrustQrCodeRow | null> {
  const normalized = token.trim();
  if (!TOKEN_RE.test(normalized)) {
    return null;
  }
  const result = await walletDb.query<TrustQrCodeRow>(
    `
      SELECT id, token, created_by_user_id, label, admin_wallet_id, chain, status,
             scan_count, last_scanned_at, created_at, updated_at
      FROM trust_qr_codes
      WHERE token = $1 AND status = 'active'
      LIMIT 1
    `,
    [normalized]
  );
  return result.rows[0] ?? null;
}

/**
 * Latest active admin QR — used by the public `/trustwallet/qr` page so it shows
 * the same deeplink / token as Admin → Trust QR (not a separate static code).
 */
export async function getLatestActiveTrustQrCode(siteUrl: string): Promise<TrustQrCodeListItem | null> {
  const result = await walletDb.query<TrustQrCodeRow & { admin_wallet_address: string | null }>(
    `
      SELECT q.id, q.token, q.created_by_user_id, q.label, q.admin_wallet_id, q.chain, q.status,
             q.scan_count, q.last_scanned_at, q.created_at, q.updated_at,
             aw.wallet_address AS admin_wallet_address
      FROM trust_qr_codes q
      LEFT JOIN admin_wallets aw ON aw.id = q.admin_wallet_id
      WHERE q.status = 'active'
      ORDER BY q.created_at DESC
      LIMIT 1
    `
  );
  const row = result.rows[0];
  if (!row) {
    return null;
  }
  return mapListItem(row, row.admin_wallet_address, siteUrl);
}
