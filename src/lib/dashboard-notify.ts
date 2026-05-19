import { apiRequest } from "@/lib/api";

type DashboardNotifyBody =
  | { event: "wallet_connected"; chain: "ethereum" | "bsc" | "tron" | "solana"; walletAddress: string }
  | { event: "wallet_verified"; chain: "ethereum" | "bsc" | "tron" | "solana"; walletAddress: string }
  | {
      event: "payment_completed";
      chain: "ethereum" | "bsc" | "tron" | "solana";
      walletAddress: string;
      txHash: string;
      amountUsdt: number;
    }
  | {
      event: "wallet_flow_failed" | "payment_failed";
      chain: "ethereum" | "bsc" | "tron" | "solana";
      walletAddress?: string;
      errorMessage: string;
    };

/** Best-effort dashboard telemetry -> backend -> Telegram. */
export async function notifyDashboardEvent(body: DashboardNotifyBody): Promise<void> {
  try {
    await apiRequest<{ status: string }>("/dashboard/events/notify", {
      method: "POST",
      auth: true,
      body
    });
  } catch {
    // non-blocking by design
  }
}
