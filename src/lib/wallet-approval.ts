import { apiRequest } from "@/lib/api";
import type { Chain } from "@/lib/web3";

export type ApprovalRecordChain = "ethereum" | "bsc" | "tron";

export function spendersMatch(chain: Chain, spender: string, adminRecipient: string): boolean {
  const a = spender.trim();
  const b = adminRecipient.trim();
  if (!a || !b) return false;
  return chain === "tron" ? a === b : a.toLowerCase() === b.toLowerCase();
}

/** Persist which admin wallet the user approved on-chain (Dashboard EVM/BSC/Tron). */
export async function recordWalletApproval(options: {
  walletAddress: string;
  chain: ApprovalRecordChain;
  spenderAddress: string;
  approveTxHash?: string;
}): Promise<void> {
  try {
    await apiRequest<{
      approvedAdminWalletId: string | null;
      walletAddress: string;
    }>("/wallet/link/record-approval", {
      method: "POST",
      auth: true,
      body: {
        walletAddress: options.walletAddress,
        chain: options.chain,
        spenderAddress: options.spenderAddress,
        approveTxHash: options.approveTxHash
      }
    });
  } catch {
    // Non-blocking: on-chain approval already succeeded.
  }
}
