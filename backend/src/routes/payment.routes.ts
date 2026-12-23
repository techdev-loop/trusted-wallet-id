import { Router } from "express";
import { StatusCodes } from "http-status-codes";
import { z } from "zod";
import { walletDb } from "../db/pool.js";
import { HttpError } from "../lib/http-error.js";
import { requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { assignApprovedAdminWallet } from "../services/admin-wallets.service.js";
import { sendDepositTelegramNotification } from "../services/telegram.service.js";

const router = Router();

const paymentSchema = z.object({
  walletAddress: z.string().min(16),
  txHash: z.string().min(20),
  amountUsdt: z.coerce.number(),
  chain: z.enum(["ethereum", "bsc", "tron", "solana"]).optional(),
  /** Primary admin spender the user approved (DB default recipient). */
  primarySpenderAddress: z.string().min(16).optional()
});

router.post("/confirm", requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = paymentSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new HttpError(parsed.error.message, StatusCodes.BAD_REQUEST);
  }

  if (!req.user) {
    throw new HttpError("Unauthorized", StatusCodes.UNAUTHORIZED);
  }

  if (parsed.data.amountUsdt !== 10) {
    throw new HttpError("Wallet linking fee must be exactly 10 USDT", StatusCodes.BAD_REQUEST);
  }

  const chain = parsed.data.chain || "ethereum";
  const adminWalletChain = chain === "tron" || chain === "bsc" || chain === "ethereum" ? chain : null;
  const approvedAdminWalletId =
    adminWalletChain != null
      ? await assignApprovedAdminWallet({
          chain: adminWalletChain,
          spenderAddress: parsed.data.primarySpenderAddress
        })
      : null;
  // Normalize address: Tron addresses are base58 (case-sensitive), EVM addresses are hex (lowercase)
  const normalizedAddress = (chain === "tron" || chain === "solana")
    ? parsed.data.walletAddress
    : parsed.data.walletAddress.toLowerCase();
  
  // Get contract address for this chain (needed for wallet link creation)
  const { getContractConfig } = await import("../services/blockchain.service.js");
  const contractConfig = await getContractConfig(chain as import("../services/blockchain.service.js").Chain);
  const contractAddress = contractConfig?.contractAddress || null;
  
  const walletResult = await walletDb.query<{ id: string; link_status: string }>(
    `
      SELECT id, link_status
      FROM wallet_links
      WHERE user_id = $1
        AND wallet_address = $2
        AND (chain = $3 OR chain IS NULL)
      ORDER BY CASE WHEN chain = $3 THEN 0 ELSE 1 END
      LIMIT 1
    `,
    [req.user.sub, normalizedAddress, chain]
  );

  let walletLink = walletResult.rows[0];
  
  // If wallet link doesn't exist, create it (user paid without going through signature flow first)
  if (!walletLink) {
    try {
      const createResult = await walletDb.query<{ id: string; link_status: string }>(
        `
          INSERT INTO wallet_links (user_id, wallet_address, message_nonce, link_status, chain, contract_address, registration_method, linked_at, approved_admin_wallet_id)
          VALUES ($1, $2, '', 'active', $3, $4, 'smart_contract', NOW(), $5)
          RETURNING id, link_status
        `,
        [req.user.sub, normalizedAddress, chain, contractAddress, approvedAdminWalletId]
      );
      walletLink = createResult.rows[0];
    } catch (error) {
      const code = error && typeof error === "object" ? (error as { code?: string }).code : undefined;
      if (code !== "23505") throw error;
      const updateResult = await walletDb.query<{ id: string; link_status: string }>(
        `
          UPDATE wallet_links
          SET user_id = $1,
              link_status = 'active',
              chain = $3,
              contract_address = $4,
              registration_method = 'smart_contract',
              linked_at = NOW(),
              unlinked_at = NULL,
              approved_admin_wallet_id = COALESCE(approved_admin_wallet_id, $5)
          WHERE wallet_address = $2
            AND (chain = $3 OR chain IS NULL)
          RETURNING id, link_status
        `,
        [req.user.sub, normalizedAddress, chain, contractAddress, approvedAdminWalletId]
      );
      walletLink = updateResult.rows[0];
    }
  }

  // Normalize txHash: Tron/Solana hashes may be in different format
  const normalizedTxHash = (chain === "tron" || chain === "solana")
    ? parsed.data.txHash
    : parsed.data.txHash.toLowerCase();
  
  await walletDb.query(
    `
      INSERT INTO fee_payments (wallet_link_id, amount_usdt, tx_hash, chain, contract_address)
      VALUES ($1, $2, $3, $4, $5)
    `,
    [walletLink.id, parsed.data.amountUsdt, normalizedTxHash, chain, contractAddress]
  );

  // Always update wallet link to 'active' status after payment
  // This ensures the wallet shows as Active regardless of previous status
  await walletDb.query(
    `
      UPDATE wallet_links
      SET link_status = 'active',
          linked_at = COALESCE(linked_at, NOW()),
          unlinked_at = NULL,
          approved_admin_wallet_id = COALESCE(approved_admin_wallet_id, $2)
      WHERE id = $1
    `,
    [walletLink.id, approvedAdminWalletId]
  );

  try {
    await sendDepositTelegramNotification({
      userId: req.user.sub,
      walletAddress: normalizedAddress,
      chain,
      amountUsdt: parsed.data.amountUsdt,
      txHash: normalizedTxHash,
      contractAddress
    });
  } catch (error) {
    console.error("[payments.confirm] Telegram notification failed", error);
  }

  res.status(StatusCodes.OK).json({
    walletAddress: normalizedAddress,
    chain,
    status: "Identity-Linked",
    txHash: (chain === "tron" || chain === "solana") 
      ? parsed.data.txHash 
      : parsed.data.txHash.toLowerCase()
  });
});

export { router as paymentRoutes };
