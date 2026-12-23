import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildTronWalletConnectDeepLinkUrl,
  isMobileBrowser,
  resolveTronConnectStrategy,
} from "@/lib/tron-wallet-deeplinks";

describe("resolveTronConnectStrategy (mobile Tron WC)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("routes WalletConnect picker to in-page WalletConnect on mobile", () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel) Mobile" });
    expect(isMobileBrowser()).toBe(true);
    expect(resolveTronConnectStrategy("walletconnect", "walletconnect")).toEqual({
      mode: "direct",
      adapterType: "walletconnect",
    });
  });

  it("routes Trust button to in-page WalletConnect on mobile (not open_url)", () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)" });
    expect(resolveTronConnectStrategy("trust", "trust")).toEqual({
      mode: "direct",
      adapterType: "walletconnect",
    });
  });

  it("routes SafePal to in-page WalletConnect on mobile", () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Linux; Android 14) Mobile" });
    expect(resolveTronConnectStrategy("safepal", "auto")).toEqual({
      mode: "direct",
      adapterType: "walletconnect",
    });
  });

  it("keeps TronLink on dapp-browser open on mobile", () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Linux; Android 14) Mobile" });
    expect(resolveTronConnectStrategy("tronlink", "tronlink")).toEqual({
      mode: "dapp-browser-open",
      walletId: "tronlink",
      adapterType: "auto",
    });
  });

  it("keeps Trust on the injected adapter when Trust is already in the page", () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel) Mobile" });
    (window as unknown as { trustwallet?: unknown }).trustwallet = { tronLink: {} };
    expect(resolveTronConnectStrategy("trust", "trust")).toEqual({
      mode: "direct",
      adapterType: "trust",
    });
    delete (window as unknown as { trustwallet?: unknown }).trustwallet;
  });

  it("uses direct mode on desktop", () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" });
    expect(resolveTronConnectStrategy("walletconnect", "walletconnect")).toEqual({
      mode: "direct",
      adapterType: "walletconnect",
    });
  });
});

describe("buildTronWalletConnectDeepLinkUrl encoding", () => {
  it("builds a single-encoded Trust native WC link (no HTTPS fallback, no double-encode)", () => {
    const uri = "wc:abc123@2?relay-protocol=irn&symKey=deadbeef";
    const deepLink = buildTronWalletConnectDeepLinkUrl("trust", uri);
    expect(deepLink).toBe(`trust://wc?uri=${encodeURIComponent(uri)}`);
    expect(deepLink).not.toContain("%253A");
    expect(deepLink?.startsWith("trust://")).toBe(true);
    expect(deepLink).not.toContain("trustwallet.com");
  });
});
