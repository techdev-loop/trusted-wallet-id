import { hasDashboardEvmLinkPending } from "@/lib/dashboard-evm-link-pending";
import { hasDashboardSolanaLinkPending } from "@/lib/dashboard-solana-link-pending";
import { hasDashboardTronLinkPending } from "@/lib/dashboard-tron-link-pending";
import { readDashboardPayReady } from "@/lib/dashboard-pay-ready";
import { getWalletConnectAppUrl } from "@/lib/walletconnect-app-url";

function hasFreshPending(key: string, ttlMs: number): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { ts?: number };
    return Boolean(parsed?.ts && Date.now() - parsed.ts < ttlMs);
  } catch {
    return false;
  }
}

export function shouldReturnToDashboardAfterWallet(): boolean {
  if (typeof window === "undefined") return false;
  return (
    hasDashboardEvmLinkPending() ||
    hasDashboardTronLinkPending() ||
    hasDashboardSolanaLinkPending() ||
    hasFreshPending("fiulink:tron-wc-pending", 15 * 60 * 1000) ||
    Boolean(readDashboardPayReady()) ||
    window.location.pathname === "/dashboard"
  );
}

/**
 * Path-only WalletConnect return URL.
 * Dashboard linking always comes back to `/dashboard` so Pay 10 USDT can appear.
 */
export function getDashboardWalletReturnUrl(): string {
  if (typeof window === "undefined") {
    return getWalletConnectAppUrl() || "https://www.fiulink.com";
  }
  if (shouldReturnToDashboardAfterWallet()) {
    return `${window.location.origin}/dashboard`;
  }
  const path = window.location.pathname || "/dashboard";
  return `${window.location.origin}${path}`;
}
