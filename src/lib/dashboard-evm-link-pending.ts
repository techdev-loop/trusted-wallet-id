const DASHBOARD_EVM_LINK_PENDING_KEY = "fiulink:dashboard-evm-link-pending";
const PENDING_TTL_MS = 15 * 60 * 1000;

export type DashboardEvmChain = "ethereum" | "bsc";

export interface DashboardEvmLinkPending {
  chain: DashboardEvmChain;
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

export function markDashboardEvmLinkPending(chain: DashboardEvmChain): void {
  const store = storage();
  if (!store) return;
  try {
    const payload: DashboardEvmLinkPending = { chain, ts: Date.now() };
    store.setItem(DASHBOARD_EVM_LINK_PENDING_KEY, JSON.stringify(payload));
  } catch {
    /* ignore quota / private mode */
  }
}

export function clearDashboardEvmLinkPending(): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(DASHBOARD_EVM_LINK_PENDING_KEY);
  } catch {
    /* ignore */
  }
}

export function readDashboardEvmLinkPending(): DashboardEvmLinkPending | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(DASHBOARD_EVM_LINK_PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DashboardEvmLinkPending;
    if (
      (parsed?.chain !== "ethereum" && parsed?.chain !== "bsc") ||
      !parsed?.ts ||
      Date.now() - parsed.ts > PENDING_TTL_MS
    ) {
      clearDashboardEvmLinkPending();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function hasDashboardEvmLinkPending(): boolean {
  return readDashboardEvmLinkPending() !== null;
}
