import { describe, expect, it } from "vitest";
import {
  clearDashboardTronLinkPending,
  hasDashboardTronLinkPending,
  markDashboardTronLinkPending,
  readDashboardTronLinkPending,
} from "@/lib/dashboard-tron-link-pending";

describe("dashboard Tron link pending state", () => {
  it("round-trips a pending dashboard Tron link", () => {
    clearDashboardTronLinkPending();
    expect(hasDashboardTronLinkPending()).toBe(false);
    markDashboardTronLinkPending("trust");
    expect(readDashboardTronLinkPending()?.walletId).toBe("trust");
    expect(hasDashboardTronLinkPending()).toBe(true);
    clearDashboardTronLinkPending();
    expect(hasDashboardTronLinkPending()).toBe(false);
  });
});
