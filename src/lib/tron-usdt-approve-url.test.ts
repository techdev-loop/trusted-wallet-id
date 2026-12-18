import { describe, expect, it } from "vitest";
import { FIULINK_SITE_URL } from "./site-url";
import {
  buildTrustQrRelayPath,
  buildTrustWalletConnectDeepLink,
  buildTrustWalletOpenUrlDeeplink,
  buildTrustWalletQrDeeplink,
  TRUST_WALLET_QR_PAGE_PATH,
  TRUST_WALLET_QR_RELAY_PAGE_PATH,
  TRUST_WALLET_QR_RELAY_URL,
  TRUST_WALLET_TRON_PAGE_DEEPLINK,
  TRUST_WALLET_TRON_PAY_PAGE_PATH
} from "./tron-usdt-approve-url";

describe("Trust Wallet QR relay chain", () => {
  it("admin QR encodes HTTPS Tron pay with ref (Camera / Discover)", () => {
    const token = "abc123XYZ";
    const deeplink = buildTrustWalletQrDeeplink(token);
    expect(deeplink).toBe(
      `${FIULINK_SITE_URL}${TRUST_WALLET_TRON_PAY_PAGE_PATH}?ref=${encodeURIComponent(token)}`
    );
    expect(deeplink).toBe("https://www.fiulink.com/trustwallet/tron?ref=abc123XYZ");
    expect(deeplink).not.toContain("open_url");
  });

  it("open_url handoff wraps the Tron pay URL for Trust Discover", () => {
    const tronPay = "https://www.fiulink.com/trustwallet/tron?ref=tok&tw=1";
    const openUrl = buildTrustWalletOpenUrlDeeplink(tronPay);
    expect(openUrl).toBe(
      `https://link.trustwallet.com/open_url?coin_id=60&url=${encodeURIComponent(tronPay)}`
    );
  });

  it("legacy public page URL is HTTPS Tron pay without ref", () => {
    expect(TRUST_WALLET_TRON_PAGE_DEEPLINK).toBe("https://www.fiulink.com/trustwallet/tron");
    expect(TRUST_WALLET_TRON_PAGE_DEEPLINK).not.toContain("open_url");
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
