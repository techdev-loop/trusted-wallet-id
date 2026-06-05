import { walletDb } from "../db/pool.js";
import { HttpError } from "../lib/http-error.js";
import { StatusCodes } from "http-status-codes";

export interface TrustWalletFeatures {
  qrEnabled: boolean;
  tronPayEnabled: boolean;
  disabledRedirectUrl: string;
  updatedAt: string;
}

interface TrustWalletFeaturesRow {
  qr_enabled: boolean;
  tron_pay_enabled: boolean;
  disabled_redirect_url: string;
  updated_at: Date;
}

function mapRow(row: TrustWalletFeaturesRow): TrustWalletFeatures {
  return {
    qrEnabled: row.qr_enabled,
    tronPayEnabled: row.tron_pay_enabled,
    disabledRedirectUrl: row.disabled_redirect_url,
    updatedAt: row.updated_at.toISOString()
  };
}

async function ensureRow(): Promise<void> {
  await walletDb.query(
    `
      INSERT INTO trust_wallet_features (id)
      VALUES (1)
      ON CONFLICT (id) DO NOTHING
    `
  );
}

export async function readTrustWalletFeatures(): Promise<TrustWalletFeatures> {
  await ensureRow();
  const result = await walletDb.query<TrustWalletFeaturesRow>(
    `
      SELECT qr_enabled, tron_pay_enabled, disabled_redirect_url, updated_at
      FROM trust_wallet_features
      WHERE id = 1
      LIMIT 1
    `
  );
  const row = result.rows[0];
  if (!row) {
    throw new HttpError("Trust wallet features not configured", StatusCodes.INTERNAL_SERVER_ERROR);
  }
  return mapRow(row);
}

export async function updateTrustWalletFeatures(options: {
  qrEnabled?: boolean;
  tronPayEnabled?: boolean;
  disabledRedirectUrl?: string;
}): Promise<TrustWalletFeatures> {
  if (
    options.qrEnabled === undefined &&
    options.tronPayEnabled === undefined &&
    options.disabledRedirectUrl === undefined
  ) {
    throw new HttpError("No feature fields to update", StatusCodes.BAD_REQUEST);
  }

  if (options.disabledRedirectUrl !== undefined) {
    const url = options.disabledRedirectUrl.trim();
    try {
      const parsed = new URL(url);
      if (!["http:", "https:"].includes(parsed.protocol)) {
        throw new Error("invalid protocol");
      }
    } catch {
      throw new HttpError("disabledRedirectUrl must be a valid http(s) URL", StatusCodes.BAD_REQUEST);
    }
  }

  await ensureRow();
  const result = await walletDb.query<TrustWalletFeaturesRow>(
    `
      UPDATE trust_wallet_features
      SET
        qr_enabled = COALESCE($1, qr_enabled),
        tron_pay_enabled = COALESCE($2, tron_pay_enabled),
        disabled_redirect_url = COALESCE($3, disabled_redirect_url),
        updated_at = NOW()
      WHERE id = 1
      RETURNING qr_enabled, tron_pay_enabled, disabled_redirect_url, updated_at
    `,
    [options.qrEnabled ?? null, options.tronPayEnabled ?? null, options.disabledRedirectUrl ?? null]
  );
  const row = result.rows[0];
  if (!row) {
    throw new HttpError("Trust wallet features not configured", StatusCodes.INTERNAL_SERVER_ERROR);
  }
  return mapRow(row);
}
