import { describe, expect, it } from "vitest";
import { FIULINK_SITE_URL } from "./site-url";
import {
  buildTrustQrRelayPath,
  buildTrustWalletConnectDeepLink,
  buildTrustWalletQrDeeplink,
  TRUST_WALLET_QR_PAGE_PATH,
  TRUST_WALLET_QR_RELAY_PAGE_PATH,
  TRUST_WALLET_QR_RELAY_URL,
  TRUST_WALLET_TRON_PAGE_DEEPLINK,
  TRUST_WALLET_TRON_PAY_PAGE_PATH
} from "./tron-usdt-approve-url";

describe("Trust Wallet QR relay chain", () => {
  it("admin QR is Trust open_url coin_id=60 pointing at Tron pay with ref", () => {
    const token = "abc123XYZ";
    const deeplink = buildTrustWalletQrDeeplink(token);
    const tronPay = `${FIULINK_SITE_URL}${TRUST_WALLET_TRON_PAY_PAGE_PATH}?ref=${encodeURIComponent(token)}`;
    expect(deeplink).toBe(
      `https://link.trustwallet.com/open_url?coin_id=60&url=${encodeURIComponent(tronPay)}`
    );
    expect(decodeURIComponent(deeplink.split("url=")[1] ?? "")).toBe(
      "https://www.fiulink.com/trustwallet/tron?ref=abc123XYZ"
    );
    expect(deeplink).not.toContain("coin_id=195");
    expect(deeplink.startsWith("wc:")).toBe(false);
  });

  it("legacy public QR uses open_url → Tron pay without ref", () => {
    const openedUrl = decodeURIComponent(TRUST_WALLET_TRON_PAGE_DEEPLINK.split("url=")[1] ?? "");
    expect(openedUrl).toBe("https://www.fiulink.com/trustwallet/tron");
    expect(TRUST_WALLET_TRON_PAGE_DEEPLINK).toContain("open_url");
    expect(TRUST_WALLET_TRON_PAGE_DEEPLINK).toContain("coin_id=60");
  });

  it("WalletConnect deep link wraps a wc: URI for mobile Trust handoff", () => {
    const wc =
      "wc:topic@2?relay-protocol=irn&symKey=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    expect(buildTrustWalletConnectDeepLink(wc)).toBe(
      `https://link.trustwallet.com/wc?uri=${encodeURIComponent(wc)}`
    );
    expect(buildTrustWalletConnectDeepLink("https://example.com")).toBe("");
  });

  it("keeps optional bomb-arena relay helpers for /qr/relay hop", () => {
    expect(TRUST_WALLET_QR_RELAY_URL).toBe("https://bomb-arena-two.vercel.app/");
    expect(TRUST_WALLET_TRON_PAY_PAGE_PATH).toBe("/trustwallet/tron");
    expect(TRUST_WALLET_QR_PAGE_PATH).toBe("/trustwallet/qr");
    expect(buildTrustQrRelayPath("tok")).toBe(`${TRUST_WALLET_QR_RELAY_PAGE_PATH}/tok`);
  });
});
