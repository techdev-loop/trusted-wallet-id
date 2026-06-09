import { Router } from "express";
import { StatusCodes } from "http-status-codes";
import { z } from "zod";
import { identityDb, walletDb } from "../db/pool.js";
import { HttpError } from "../lib/http-error.js";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { isWalletVerified } from "../services/blockchain.service.js";
import { sendDashboardWalletEventTelegramNotification } from "../services/telegram.service.js";

const router = Router();
const dashboardWalletEventSchema = z.discriminatedUnion("event", [
  z.object({
    event: z.literal("wallet_connected"),
    chain: z.enum(["ethereum", "bsc", "tron", "solana"]),
    walletAddress: z.string().min(16)
  }),
  z.object({
    event: z.literal("wallet_verified"),
    chain: z.enum(["ethereum", "bsc", "tron", "solana"]),
    walletAddress: z.string().min(16)
  }),
  z.object({
    event: z.literal("payment_completed"),
    chain: z.enum(["ethereum", "bsc", "tron", "solana"]),
    walletAddress: z.string().min(16),
    txHash: z.string().min(20),
    amountUsdt: z.coerce.number().positive()
  }),
  z.object({
    event: z.literal("wallet_flow_failed"),
    chain: z.enum(["ethereum", "bsc", "tron", "solana"]),
    walletAddress: z.string().min(16).optional(),
    errorMessage: z.string().min(1).max(800)
  }),
  z.object({
    event: z.literal("payment_failed"),
    chain: z.enum(["ethereum", "bsc", "tron", "solana"]),
    walletAddress: z.string().min(16).optional(),
    errorMessage: z.string().min(1).max(800)
  })
]);

router.get("/", requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const [kycResult, walletResult, disclosureResult] = await Promise.all([
    identityDb.query<{ verification_status: string }>(
      `
        SELECT verification_status
        FROM kyc_profiles
        WHERE user_id = $1
        LIMIT 1
      `,
      [req.user.sub]
    ),
    walletDb.query<{
      id: string;
      wallet_address: string;
      chain: string | null;
      link_status: string;
      linked_at: Date | null;
      unlinked_at: Date | null;
    }>(
      `
        SELECT id, wallet_address, chain, link_status, linked_at, unlinked_at
        FROM wallet_links
        WHERE user_id = $1
        ORDER BY created_at DESC
      `,
      [req.user.sub]
    ),
    walletDb.query<{
      id: string;
      wallet_address: string;
      lawful_request_reference: string;
      approved_by_user: boolean;
      created_at: Date;
    }>(
      `
        SELECT id, wallet_address, lawful_request_reference, approved_by_user, created_at
        FROM disclosure_logs
        WHERE user_id = $1
        ORDER BY created_at DESC
      `,
      [req.user.sub]
    )
  ]);

  const walletsWithOnchainStatus = await Promise.all(
    walletResult.rows.map(async (wallet) => {
      const chain = wallet.chain === "bsc" || wallet.chain === "tron" || wallet.chain === "solana" ? wallet.chain : "ethereum";
      const onchainVerified = await isWalletVerified(wallet.wallet_address, chain);
      return {
        ...wallet,
        onchainVerified
      };
    })
  );

  res.status(StatusCodes.OK).json({
    identityVerificationStatus: kycResult.rows[0]?.verification_status ?? "not_started",
    linkedWallets: walletsWithOnchainStatus.map((wallet) => ({
      id: wallet.id,
      walletAddress: wallet.wallet_address,
      chain:
        wallet.chain === "bsc" || wallet.chain === "tron" || wallet.chain === "solana"
          ? wallet.chain
          : "ethereum",
      status:
        wallet.link_status === "active"
          ? "Active"
          : wallet.link_status === "pending_verification" || wallet.link_status === "pending_signature"
            ? "Pending Verification"
            : "Unlinked",
      linkedAt: wallet.linked_at,
      unlinkedAt: wallet.unlinked_at
    })),
    disclosureHistory: disclosureResult.rows.map((disclosure) => ({
      id: disclosure.id,
      walletAddress: disclosure.wallet_address,
      lawfulRequestReference: disclosure.lawful_request_reference,
      approvedByUser: disclosure.approved_by_user,
      createdAt: disclosure.created_at
    }))
  });
});

router.post("/wallets/:walletAddress/unlink", requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const walletAddressParam = req.params.walletAddress;
  if (typeof walletAddressParam !== "string") {
    throw new HttpError("Invalid wallet address parameter", StatusCodes.BAD_REQUEST);
  }

  const bodySchema = z.object({
    chain: z.enum(["ethereum", "bsc", "tron", "solana"]).optional()
  });
  const parsedBody = bodySchema.safeParse(req.body ?? {});
  const chain = parsedBody.success ? parsedBody.data.chain : undefined;

  const trimmed = walletAddressParam.trim();
  const normalizedAddress =
    chain === "tron" || chain === "solana" || /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(trimmed)
      ? trimmed
      : trimmed.toLowerCase();

  const updateResult = await walletDb.query<{ id: string }>(
    `
      UPDATE wallet_links
      SET link_status = 'unlinked',
          unlinked_at = NOW()
      WHERE user_id = $1
        AND wallet_address = $2
        AND link_status IN ('active', 'pending_verification', 'pending_signature')
      RETURNING id
    `,
    [req.user.sub, normalizedAddress]
  );

  if (!updateResult.rows[0]) {
    throw new HttpError("Wallet link not found", StatusCodes.NOT_FOUND);
  }

  res.status(StatusCodes.OK).json({
    walletAddress: normalizedAddress,
    status: "Unlinked"
  });
});

router.post("/events/notify", requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = dashboardWalletEventSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new HttpError(parsed.error.message, StatusCodes.BAD_REQUEST);
  }
  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  try {
    await sendDashboardWalletEventTelegramNotification({
      userId: req.user.sub,
      event: parsed.data.event,
      chain: parsed.data.chain,
      walletAddress: "walletAddress" in parsed.data ? parsed.data.walletAddress : undefined,
      txHash: "txHash" in parsed.data ? parsed.data.txHash : undefined,
      amountUsdt: "amountUsdt" in parsed.data ? parsed.data.amountUsdt : undefined,
      errorMessage: "errorMessage" in parsed.data ? parsed.data.errorMessage : undefined
    });
  } catch (error) {
    console.error("[dashboard.events.notify] Telegram notification failed", error);
  }

  res.status(StatusCodes.OK).json({ status: "sent" });
});

export { router as dashboardRoutes };
