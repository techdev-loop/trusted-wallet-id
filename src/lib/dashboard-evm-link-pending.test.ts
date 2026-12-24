import { describe, expect, it } from "vitest";
import {
  clearDashboardEvmLinkPending,
  hasDashboardEvmLinkPending,
  markDashboardEvmLinkPending,
  readDashboardEvmLinkPending,
} from "@/lib/dashboard-evm-link-pending";
import { getEvmWalletReturnUrl } from "@/lib/evm-wallet-return-url";

describe("dashboard EVM link pending state", () => {
  it("round-trips a pending dashboard ETH/BSC link", () => {
    clearDashboardEvmLinkPending();
    expect(hasDashboardEvmLinkPending()).toBe(false);
    markDashboardEvmLinkPending("bsc");
    expect(readDashboardEvmLinkPending()?.chain).toBe("bsc");
    expect(hasDashboardEvmLinkPending()).toBe(true);
    clearDashboardEvmLinkPending();
    expect(hasDashboardEvmLinkPending()).toBe(false);
  });
});

describe("EVM WalletConnect return URL", () => {
  it("returns the current path without a query string", () => {
    window.history.replaceState({}, "", "/dashboard?tab=wallets");
    expect(getEvmWalletReturnUrl()).toBe(`${window.location.origin}/dashboard`);
  });

  it("returns dashboard when a wallet bounce lands on the site root", () => {
    markDashboardEvmLinkPending("ethereum");
    window.history.replaceState({}, "", "/");
    expect(getEvmWalletReturnUrl()).toBe(`${window.location.origin}/dashboard`);
    clearDashboardEvmLinkPending();
  });
});
