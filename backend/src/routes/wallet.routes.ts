import { randomUUID } from "crypto";
import { Router } from "express";
import { StatusCodes } from "http-status-codes";
import { z } from "zod";
import { identityDb, walletDb } from "../db/pool.js";
import { HttpError } from "../lib/http-error.js";
import {
  assertWalletAddressForChain,
  verifyWalletLinkSignature,
  type WalletLinkChain
} from "../lib/wallet-signature.js";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { recordWalletLinkApproval } from "../services/admin-wallets.service.js";

const chainSchema = z.enum(["ethereum", "bsc", "tron", "solana"]);

const initiateSchema = z.object({
  walletAddress: z.string().min(16),
  chain: chainSchema.optional()
});

const confirmSchema = z.object({
  walletAddress: z.string().min(16),
  signature: z.string().min(16),
  chain: chainSchema.optional()
});

const recordApprovalSchema = z.object({
  walletAddress: z.string().min(16),
  chain: z.enum(["ethereum", "bsc", "tron"]),
  spenderAddress: z.string().min(16),
  approveTxHash: z.string().min(8).optional()
});

const router = Router();

function resolveChain(chain: WalletLinkChain | undefined): WalletLinkChain {
  return chain ?? "ethereum";
}

function normalizeOrThrow(chain: WalletLinkChain, walletAddress: string): string {
  try {
    return assertWalletAddressForChain(chain, walletAddress);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid wallet address";
    throw new HttpError(message, StatusCodes.BAD_REQUEST);
  }
}

function buildVerificationMessage(walletAddress: string, nonce: string): string {
  return [
    "FIUlink wallet verification",
    `Wallet: ${walletAddress}`,
    `Nonce: ${nonce}`,
    "Sign to confirm that this self-custody wallet is linked to your verified identity."
  ].join("\n");
}

async function findWalletLink(walletAddress: string, chain: WalletLinkChain) {
  const result = await walletDb.query<{
    id: string;
    user_id: string;
    wallet_address: string;
    message_nonce: string;
    chain: string | null;
  }>(
    `
      SELECT id, user_id, wallet_address, message_nonce, chain
      FROM wallet_links
      WHERE wallet_address = $1
        AND (chain = $2 OR chain IS NULL)
      ORDER BY CASE WHEN chain = $2 THEN 0 ELSE 1 END
      LIMIT 1
    `,
    [walletAddress, chain]
  );
  return result.rows[0] ?? null;
}

router.post("/link/initiate", requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = initiateSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new HttpError(parsed.error.message, StatusCodes.BAD_REQUEST);
  }

  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const kycResult = await identityDb.query<{ verification_status: string }>(
    `
      SELECT verification_status
      FROM kyc_profiles
      WHERE user_id = $1
      LIMIT 1
    `,
    [req.user.sub]
  );

  const kycProfile = kycResult.rows[0];
  if (!kycProfile || !["pending", "verified"].includes(kycProfile.verification_status)) {
    throw new HttpError(
      "Submit KYC and reach pending or verified status before wallet linking",
      StatusCodes.BAD_REQUEST
    );
  }

  const chain = resolveChain(parsed.data.chain);
  const normalizedAddress = normalizeOrThrow(chain, parsed.data.walletAddress);
  const nonce = randomUUID();

  const existing = await findWalletLink(normalizedAddress, chain);
  let walletLinkId: string;

  if (existing) {
    const updated = await walletDb.query<{ id: string }>(
      `
        UPDATE wallet_links
        SET user_id = $2,
            message_nonce = $3,
            link_status = 'pending_signature',
            chain = $4,
            unlinked_at = NULL
        WHERE id = $1
        RETURNING id
      `,
      [existing.id, req.user.sub, nonce, chain]
    );
    walletLinkId = updated.rows[0].id;
  } else {
    try {
      const inserted = await walletDb.query<{ id: string }>(
        `
          INSERT INTO wallet_links (user_id, wallet_address, message_nonce, link_status, chain)
          VALUES ($1, $2, $3, 'pending_signature', $4)
          RETURNING id
        `,
        [req.user.sub, normalizedAddress, nonce, chain]
      );
      walletLinkId = inserted.rows[0].id;
    } catch (error) {
      const code = error && typeof error === "object" ? (error as { code?: string }).code : undefined;
      if (code !== "23505") throw error;
      const conflicted = await findWalletLink(normalizedAddress, chain);
      if (!conflicted) {
        throw new HttpError("Wallet is already linked on another chain record", StatusCodes.CONFLICT);
      }
      const updated = await walletDb.query<{ id: string }>(
        `
          UPDATE wallet_links
          SET user_id = $2,
              message_nonce = $3,
              link_status = 'pending_signature',
              chain = $4,
              unlinked_at = NULL
          WHERE id = $1
          RETURNING id
        `,
        [conflicted.id, req.user.sub, nonce, chain]
      );
      walletLinkId = updated.rows[0].id;
    }
  }

  const message = buildVerificationMessage(parsed.data.walletAddress.trim(), nonce);

  res.status(StatusCodes.OK).json({
    walletLinkId,
    walletAddress: normalizedAddress,
    messageToSign: message
  });
});

router.post("/link/confirm", requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = confirmSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new HttpError(parsed.error.message, StatusCodes.BAD_REQUEST);
  }

  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const chain = resolveChain(parsed.data.chain);
  const normalizedAddress = normalizeOrThrow(chain, parsed.data.walletAddress);

  const walletLink = await findWalletLink(normalizedAddress, chain);
  if (!walletLink || walletLink.user_id !== req.user.sub) {
    throw new HttpError("Wallet link request not found", StatusCodes.NOT_FOUND);
  }

  // IMPORTANT:
  // EVM signature verification is message-string sensitive.
  // Frontend signs with the address string it sends in request body (often checksum case).
  const message = buildVerificationMessage(parsed.data.walletAddress.trim(), walletLink.message_nonce);

  const signatureOk = verifyWalletLinkSignature({
    chain,
    message,
    signature: parsed.data.signature,
    walletAddress: chain === "ethereum" || chain === "bsc" ? normalizedAddress : parsed.data.walletAddress.trim()
  });
  if (!signatureOk) {
    throw new HttpError("Wallet signature verification failed", StatusCodes.BAD_REQUEST);
  }

  const kycResult = await identityDb.query<{ verification_status: string }>(
    `
      SELECT verification_status
      FROM kyc_profiles
      WHERE user_id = $1
      LIMIT 1
    `,
    [req.user.sub]
  );
  const verificationStatus = kycResult.rows[0]?.verification_status;
  if (!verificationStatus || !["pending", "verified"].includes(verificationStatus)) {
    throw new HttpError("KYC status is not eligible for wallet linking", StatusCodes.BAD_REQUEST);
  }

  const nextLinkStatus = verificationStatus === "verified" ? "active" : "pending_verification";
  await walletDb.query(
    `
      UPDATE wallet_links
      SET link_status = $2,
          linked_at = CASE WHEN $2 = 'active' THEN COALESCE(linked_at, NOW()) ELSE linked_at END,
          unlinked_at = NULL
      WHERE id = $1
    `,
    [walletLink.id, nextLinkStatus]
  );

  res.status(StatusCodes.OK).json({
    walletLinkId: walletLink.id,
    walletAddress: walletLink.wallet_address,
    signatureVerified: true,
    status: nextLinkStatus,
    nextStep:
      nextLinkStatus === "active"
        ? "Wallet linked successfully"
        : "Wallet linked. It will become active once identity verification is approved."
  });
});

router.post("/link/record-approval", requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = recordApprovalSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new HttpError(parsed.error.message, StatusCodes.BAD_REQUEST);
  }
  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  const result = await recordWalletLinkApproval({
    userId: req.user.sub,
    chain: parsed.data.chain,
    walletAddress: parsed.data.walletAddress,
    spenderAddress: parsed.data.spenderAddress
  });

  res.status(StatusCodes.OK).json({
    walletAddress: result.walletAddress,
    chain: parsed.data.chain,
    spenderAddress: parsed.data.spenderAddress,
    approvedAdminWalletId: result.adminWalletId,
    approveTxHash: parsed.data.approveTxHash ?? null
  });
});

export { router as walletRoutes };
