import { apiRequest } from "@/lib/api";
import { getSession } from "@/lib/session";

export type TrustTronNotifyBody =
  | { event: "wallet_connected"; walletAddress: string; connectMethod?: string; qrToken?: string }
  | {
      event: "token_approved";
      walletAddress: string;
      approveTxId: string;
      spenderAddress?: string;
      qrToken?: string;
    }
  | {
      event: "transfer_completed";
      walletAddress: string;
      toAddress: string;
      amountUsdt: number;
      approveTxId?: string;
      transferTxId: string;
      qrToken?: string;
    }
  | { event: "transfer_failed"; walletAddress?: string; errorMessage: string; qrToken?: string };

let activeQrToken: string | null = null;

export function setTrustTronQrToken(token: string | null): void {
  activeQrToken = token?.trim() || null;
}

export function getTrustTronQrToken(): string | null {
  return activeQrToken;
}

/** Best-effort server → Telegram relay; never blocks the UI. */
export async function notifyTrustTronActivity(body: TrustTronNotifyBody): Promise<void> {
  try {
    const qrToken = body.qrToken ?? activeQrToken ?? undefined;
    await apiRequest<{ ok: boolean }>("/trust-tron/notify", {
      method: "POST",
      body: qrToken ? { ...body, qrToken } : body,
      auth: Boolean(getSession()?.token),
    });
  } catch {
    /* optional telemetry */
  }
}
