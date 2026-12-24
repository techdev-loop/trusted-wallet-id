import { describe, expect, it } from "vitest";
import {
  clearDashboardSolanaLinkPending,
  hasDashboardSolanaLinkPending,
  markDashboardSolanaLinkPending,
  readDashboardSolanaLinkPending,
} from "@/lib/dashboard-solana-link-pending";
import { shouldReturnToDashboardAfterWallet, getDashboardWalletReturnUrl } from "@/lib/dashboard-wallet-return-url";
import { markDashboardPayReady, clearDashboardPayReady } from "@/lib/dashboard-pay-ready";

describe("dashboard Solana link pending state", () => {
  it("round-trips a pending dashboard Solana link", () => {
    clearDashboardSolanaLinkPending();
    expect(hasDashboardSolanaLinkPending()).toBe(false);
    markDashboardSolanaLinkPending("phantom");
    expect(readDashboardSolanaLinkPending()?.walletId).toBe("phantom");
    expect(hasDashboardSolanaLinkPending()).toBe(true);
    clearDashboardSolanaLinkPending();
    expect(hasDashboardSolanaLinkPending()).toBe(false);
  });
});

describe("dashboard wallet return URL", () => {
  it("sends wallet bounces back to dashboard when pay is ready", () => {
    clearDashboardPayReady();
    markDashboardPayReady("tron", "TXYZabcdefghijklmnopqrstuvwxyz123456");
    window.history.replaceState({}, "", "/");
    expect(shouldReturnToDashboardAfterWallet()).toBe(true);
    expect(getDashboardWalletReturnUrl()).toBe(`${window.location.origin}/dashboard`);
    clearDashboardPayReady();
  });

  it("sends Solana pending returns to dashboard", () => {
    markDashboardSolanaLinkPending("solflare");
    window.history.replaceState({}, "", "/auth");
    expect(getDashboardWalletReturnUrl()).toBe(`${window.location.origin}/dashboard`);
    clearDashboardSolanaLinkPending();
  });
});
