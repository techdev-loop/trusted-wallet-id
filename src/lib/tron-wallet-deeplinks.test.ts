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

  it("routes WalletConnect picker to Trust WC redirect on mobile", () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel) Mobile" });
    expect(isMobileBrowser()).toBe(true);
    expect(resolveTronConnectStrategy("walletconnect", "walletconnect")).toEqual({
      mode: "wc-redirect",
      walletId: "trust",
      adapterType: "walletconnect",
    });
  });

  it("routes Trust button to WC redirect on mobile (not open_url)", () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)" });
    expect(resolveTronConnectStrategy("trust", "trust")).toEqual({
      mode: "wc-redirect",
      walletId: "trust",
      adapterType: "walletconnect",
    });
  });

  it("routes SafePal to WC redirect on mobile", () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Linux; Android 14) Mobile" });
    expect(resolveTronConnectStrategy("safepal", "auto")).toEqual({
      mode: "wc-redirect",
      walletId: "safepal",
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

  it("uses direct mode on desktop", () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" });
    expect(resolveTronConnectStrategy("walletconnect", "walletconnect")).toEqual({
      mode: "direct",
      adapterType: "walletconnect",
    });
  });
});

describe("buildTronWalletConnectDeepLinkUrl encoding", () => {
  it("builds a single-encoded Trust WC HTTPS link (no Intent, no double-encode)", () => {
    const uri = "wc:abc123@2?relay-protocol=irn&symKey=deadbeef";
    const deepLink = buildTronWalletConnectDeepLinkUrl("trust", uri);
    expect(deepLink).toBe(`https://link.trustwallet.com/wc?uri=${encodeURIComponent(uri)}`);
    expect(deepLink).not.toContain("%253A");
    expect(deepLink?.startsWith("https://")).toBe(true);
    expect(deepLink?.startsWith("intent://")).toBe(false);
  });
});
