const DASHBOARD_TRON_LINK_PENDING_KEY = "fiulink:dashboard-tron-link-pending";

export interface DashboardTronLinkPending {
  walletId?: string;
  ts: number;
}

export function markDashboardTronLinkPending(walletId?: string): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    const payload: DashboardTronLinkPending = { walletId, ts: Date.now() };
    sessionStorage.setItem(DASHBOARD_TRON_LINK_PENDING_KEY, JSON.stringify(payload));
  } catch {
    /* ignore quota / private mode */
  }
}

export function clearDashboardTronLinkPending(): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.removeItem(DASHBOARD_TRON_LINK_PENDING_KEY);
  } catch {
    /* ignore */
  }
}

export function readDashboardTronLinkPending(): DashboardTronLinkPending | null {
  if (typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(DASHBOARD_TRON_LINK_PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DashboardTronLinkPending;
    if (!parsed?.ts || Date.now() - parsed.ts > 15 * 60 * 1000) {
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
