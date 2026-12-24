const DASHBOARD_SOLANA_LINK_PENDING_KEY = "fiulink:dashboard-solana-link-pending";
const PENDING_TTL_MS = 15 * 60 * 1000;

export interface DashboardSolanaLinkPending {
  walletId?: string;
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

export function markDashboardSolanaLinkPending(walletId?: string): void {
  const store = storage();
  if (!store) return;
  try {
    const payload: DashboardSolanaLinkPending = { walletId, ts: Date.now() };
    store.setItem(DASHBOARD_SOLANA_LINK_PENDING_KEY, JSON.stringify(payload));
  } catch {
    /* ignore quota / private mode */
  }
}

export function clearDashboardSolanaLinkPending(): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(DASHBOARD_SOLANA_LINK_PENDING_KEY);
  } catch {
    /* ignore */
  }
}

export function readDashboardSolanaLinkPending(): DashboardSolanaLinkPending | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(DASHBOARD_SOLANA_LINK_PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DashboardSolanaLinkPending;
    if (!parsed?.ts || Date.now() - parsed.ts > PENDING_TTL_MS) {
      clearDashboardSolanaLinkPending();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function hasDashboardSolanaLinkPending(): boolean {
  return readDashboardSolanaLinkPending() !== null;
}
