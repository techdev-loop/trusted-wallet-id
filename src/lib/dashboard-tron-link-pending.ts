const DASHBOARD_TRON_LINK_PENDING_KEY = "fiulink:dashboard-tron-link-pending";
const PENDING_TTL_MS = 15 * 60 * 1000;

export interface DashboardTronLinkPending {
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

export function markDashboardTronLinkPending(walletId?: string): void {
  const store = storage();
  if (!store) return;
  try {
    const payload: DashboardTronLinkPending = { walletId, ts: Date.now() };
    store.setItem(DASHBOARD_TRON_LINK_PENDING_KEY, JSON.stringify(payload));
  } catch {
    /* ignore quota / private mode */
  }
}

export function clearDashboardTronLinkPending(): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(DASHBOARD_TRON_LINK_PENDING_KEY);
  } catch {
    /* ignore */
  }
}

export function readDashboardTronLinkPending(): DashboardTronLinkPending | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(DASHBOARD_TRON_LINK_PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DashboardTronLinkPending;
    if (!parsed?.ts || Date.now() - parsed.ts > PENDING_TTL_MS) {
      clearDashboardTronLinkPending();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function hasDashboardTronLinkPending(): boolean {
  return readDashboardTronLinkPending() !== null;
}
