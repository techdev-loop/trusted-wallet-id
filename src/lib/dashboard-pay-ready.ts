import type { WalletChain } from "@/lib/wallet-address";

const DASHBOARD_PAY_READY_KEY = "fiulink:dashboard-pay-ready";
const PAY_READY_TTL_MS = 30 * 60 * 1000;

export interface DashboardPayReady {
  chain: WalletChain;
  walletAddress: string;
  ts: number;
}

function storage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isWalletChain(value: unknown): value is WalletChain {
  return value === "ethereum" || value === "bsc" || value === "tron" || value === "solana";
}

export function markDashboardPayReady(chain: WalletChain, walletAddress: string): void {
  const store = storage();
  if (!store) return;
  try {
    const payload: DashboardPayReady = { chain, walletAddress, ts: Date.now() };
    store.setItem(DASHBOARD_PAY_READY_KEY, JSON.stringify(payload));
  } catch {
    /* ignore quota / private mode */
  }
}

export function clearDashboardPayReady(): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(DASHBOARD_PAY_READY_KEY);
  } catch {
    /* ignore */
  }
}

export function readDashboardPayReady(): DashboardPayReady | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(DASHBOARD_PAY_READY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DashboardPayReady;
    if (
      !isWalletChain(parsed?.chain) ||
      typeof parsed?.walletAddress !== "string" ||
      !parsed.walletAddress ||
      !parsed?.ts ||
      Date.now() - parsed.ts > PAY_READY_TTL_MS
    ) {
      clearDashboardPayReady();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
