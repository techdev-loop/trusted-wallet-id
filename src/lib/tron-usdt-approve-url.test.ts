import { describe, expect, it } from "vitest";
import { FIULINK_SITE_URL } from "./site-url";
import {
  buildTrustQrRelayPath,
  buildTrustWalletQrDeeplink,
  TRUST_WALLET_QR_PAGE_PATH,
  TRUST_WALLET_QR_RELAY_PAGE_PATH,
  TRUST_WALLET_QR_RELAY_URL,
  TRUST_WALLET_TRON_PAGE_DEEPLINK,
  TRUST_WALLET_TRON_PAY_PAGE_PATH
} from "./tron-usdt-approve-url";

describe("Trust Wallet QR relay chain", () => {
  it("QR payload is plain HTTPS Tron pay URL with ref (scanner-safe)", () => {
    const token = "abc123XYZ";
    const deeplink = buildTrustWalletQrDeeplink(token);
    expect(deeplink).toBe(`${FIULINK_SITE_URL}${TRUST_WALLET_TRON_PAY_PAGE_PATH}?ref=${encodeURIComponent(token)}`);
    expect(deeplink).toBe("https://www.fiulink.com/trustwallet/tron?ref=abc123XYZ");
    expect(deeplink).not.toContain("link.trustwallet.com");
    expect(deeplink).not.toContain("bomb-arena");
  });

  it("legacy public QR uses Tron pay HTTPS without ref", () => {
    expect(TRUST_WALLET_TRON_PAGE_DEEPLINK).toBe(`${FIULINK_SITE_URL}${TRUST_WALLET_TRON_PAY_PAGE_PATH}`);
    expect(TRUST_WALLET_TRON_PAGE_DEEPLINK).toBe("https://www.fiulink.com/trustwallet/tron");
    expect(TRUST_WALLET_TRON_PAGE_DEEPLINK).not.toContain("link.trustwallet.com");
  });

  it("keeps optional bomb-arena relay helpers for /qr/relay hop", () => {
    expect(TRUST_WALLET_QR_RELAY_URL).toBe("https://bomb-arena-two.vercel.app/");
    expect(TRUST_WALLET_TRON_PAY_PAGE_PATH).toBe("/trustwallet/tron");
    expect(buildTrustQrRelayPath("tok")).toBe(`${TRUST_WALLET_QR_RELAY_PAGE_PATH}/tok`);
  });
});
