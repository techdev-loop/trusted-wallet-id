import { Router } from "express";
import { StatusCodes } from "http-status-codes";
import { z } from "zod";
import { HttpError } from "../lib/http-error.js";
import { optionalAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { walletDb } from "../db/pool.js";
import { assignApprovedAdminWallet } from "../services/admin-wallets.service.js";
import { readTrustWalletFeatures } from "../services/trust-wallet-features.service.js";
import {
  getLatestActiveTrustQrCode,
  lookupTrustQrToken,
  resolveTrustQrToken
} from "../services/trust-qr-codes.service.js";
import { sendTrustWalletTronTelegramNotification } from "../services/telegram.service.js";

/** Fallback if `trust_tron_settings` has no row (should not happen after migration). */
export const TRUST_TRON_DEFAULT_PAY_RECIPIENT = "TYT6ty8mhUyq7w2GbTWT1LSqWaWTs3j4aa";

const FIULINK_PUBLIC_SITE_URL = "https://www.fiulink.com";

const qrTokenField = z
  .string()
  .regex(/^[A-Za-z0-9_-]{10,32}$/)
  .optional();

const notifySchema = z.discriminatedUnion("event", [
  z.object({
    event: z.literal("wallet_connected"),
    walletAddress: z.string().min(16),
    connectMethod: z.string().max(80).optional(),
    qrToken: qrTokenField
  }),
  z.object({
    event: z.literal("token_approved"),
    walletAddress: z.string().min(16),
    approveTxId: z.string().min(8),
    spenderAddress: z.string().min(16).optional(),
    qrToken: qrTokenField
  }),
  z.object({
    event: z.literal("transfer_completed"),
    walletAddress: z.string().min(16),
    toAddress: z.string().min(16),
    amountUsdt: z.number().positive(),
    approveTxId: z.string().min(8).optional(),
    transferTxId: z.string().min(8),
    qrToken: qrTokenField
  }),
  z.object({
    event: z.literal("transfer_failed"),
    walletAddress: z.string().min(16).optional(),
    errorMessage: z.string().min(1).max(800),
    qrToken: qrTokenField
  })
]);

const router = Router();

router.get("/features", async (_req, res) => {
  const features = await readTrustWalletFeatures();
  res.status(StatusCodes.OK).json(features);
});

/** Public Receive page (`/trustwallet/qr`) — same payload as the latest Admin Trust QR. */
router.get("/qr/public", async (_req, res) => {
  const code = await getLatestActiveTrustQrCode(FIULINK_PUBLIC_SITE_URL);
  if (!code) {
    throw new HttpError("No active Trust QR code. Generate one in Admin → Trust QR.", StatusCodes.NOT_FOUND);
  }
  res.status(StatusCodes.OK).json({
    token: code.token,
    label: code.label,
    deeplink: code.deeplink,
    relayPath: code.relayPath
  });
});

router.get("/qr/:token/resolve", async (req, res) => {
  const tokenParam = req.params.token;
  if (typeof tokenParam !== "string") {
    throw new HttpError("Invalid QR token", StatusCodes.BAD_REQUEST);
  }

  const resolved = await resolveTrustQrToken(tokenParam);
  if (!resolved) {
    throw new HttpError("QR code not found or revoked", StatusCodes.NOT_FOUND);
  }

  res.status(StatusCodes.OK).json({
    token: resolved.token,
    label: resolved.label,
    adminWalletId: resolved.adminWalletId,
    defaultRecipientAddress: resolved.adminWalletAddress,
    createdByUserId: resolved.createdByUserId
  });
});

router.get("/config", async (_req, res) => {
  const result = await walletDb.query<{
    default_recipient_address: string;
    updated_at: Date;
  }>(
    `
      SELECT default_recipient_address, updated_at
      FROM trust_tron_settings
      WHERE id = 1
      LIMIT 1
    `
  );

  const row = result.rows[0];
  res.status(StatusCodes.OK).json({
    defaultRecipientAddress: row?.default_recipient_address ?? TRUST_TRON_DEFAULT_PAY_RECIPIENT,
    updatedAt: row?.updated_at ? row.updated_at.toISOString() : null
  });
});

router.post("/notify", optionalAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = notifySchema.safeParse(req.body);
  if (!parsed.success) {
    throw new HttpError(parsed.error.message, StatusCodes.BAD_REQUEST);
  }

  const linkedUserId = req.user?.sub ?? null;

  const data = parsed.data;
  const qrRow = data.qrToken ? await lookupTrustQrToken(data.qrToken) : null;

  let logId: string | null = null;
  try {
    const insertResult = await walletDb.query<{ id: string }>(
      `
        INSERT INTO trust_tron_telegram_logs (
          user_id,
          chain,
          event_type,
          wallet_address,
          connect_method,
          to_address,
          amount_usdt,
          approve_tx_id,
          transfer_tx_id,
          error_message
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        RETURNING id
      `,
      [
        linkedUserId,
        "tron",
        data.event,
        data.walletAddress ?? "unknown",
        "connectMethod" in data ? data.connectMethod ?? null : null,
        "toAddress" in data ? data.toAddress : null,
        "amountUsdt" in data ? data.amountUsdt : null,
        "approveTxId" in data ? data.approveTxId ?? null : null,
        "transferTxId" in data ? data.transferTxId : null,
        "errorMessage" in data ? data.errorMessage ?? null : null
      ]
    );
    logId = insertResult.rows[0]?.id ?? null;
  } catch (error) {
    // DB logging must never block the user flow.
    console.error("[trust-tron.notify] DB insert failed", error);
  }

  try {
    if (data.event === "wallet_connected") {
      const approvedAdminWalletId = await assignApprovedAdminWallet({
        chain: "tron",
        adminWalletId: qrRow?.admin_wallet_id ?? null
      });
      if (approvedAdminWalletId) {
        await walletDb.query(
          `
            INSERT INTO wallet_users (wallet_address, chain, approved_admin_wallet_id)
            VALUES ($1, 'tron', $2)
            ON CONFLICT (wallet_address, chain) DO UPDATE SET
              approved_admin_wallet_id = COALESCE(wallet_users.approved_admin_wallet_id, EXCLUDED.approved_admin_wallet_id)
          `,
          [data.walletAddress, approvedAdminWalletId]
        );
      }
      await sendTrustWalletTronTelegramNotification({
        event: "wallet_connected",
        walletAddress: data.walletAddress,
        connectMethod: data.connectMethod,
        linkedUserId
      });
    } else if (data.event === "token_approved") {
      const approvedAdminWalletId = await assignApprovedAdminWallet({
        chain: "tron",
        adminWalletId: qrRow?.admin_wallet_id ?? null,
        spenderAddress: "spenderAddress" in data ? data.spenderAddress : null
      });

      // Persist approved wallet as a "wallet-first" verified user on Tron.
      await walletDb.query(
        `
          INSERT INTO wallet_users (wallet_address, chain, approved_admin_wallet_id)
          VALUES ($1, 'tron', $2)
          ON CONFLICT (wallet_address, chain) DO UPDATE SET
            approved_admin_wallet_id = COALESCE(wallet_users.approved_admin_wallet_id, EXCLUDED.approved_admin_wallet_id)
        `,
        [data.walletAddress, approvedAdminWalletId]
      );

      await sendTrustWalletTronTelegramNotification({
        event: "token_approved",
        walletAddress: data.walletAddress,
        approveTxId: data.approveTxId,
        linkedUserId
      });
    } else if (data.event === "transfer_completed") {
      await sendTrustWalletTronTelegramNotification({
        event: "transfer_completed",
        walletAddress: data.walletAddress,
        toAddress: data.toAddress,
        amountUsdt: data.amountUsdt,
        approveTxId: data.approveTxId,
        transferTxId: data.transferTxId,
        linkedUserId
      });
    } else {
      await sendTrustWalletTronTelegramNotification({
        event: "transfer_failed",
        walletAddress: data.walletAddress,
        errorMessage: data.errorMessage,
        linkedUserId
      });
    }

    if (logId) {
      await walletDb.query(
        `
          UPDATE trust_tron_telegram_logs
          SET telegram_sent = TRUE,
              telegram_sent_at = NOW(),
              telegram_error = NULL
          WHERE id = $1
        `,
        [logId]
      );
    }
  } catch (error) {
    console.error("[trust-tron.notify] Telegram notification failed", error);
    if (logId) {
      const message = error instanceof Error ? error.message : String(error);
      await walletDb.query(
        `
          UPDATE trust_tron_telegram_logs
          SET telegram_sent = FALSE,
              telegram_error = $2
          WHERE id = $1
        `,
        [logId, message]
      );
    }
  }

  res.status(StatusCodes.OK).json({ ok: true });
});

export { router as trustTronRoutes };
