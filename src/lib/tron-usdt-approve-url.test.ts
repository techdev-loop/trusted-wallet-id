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
  it("QR payload is plain HTTPS bomb-arena URL (scanner-safe)", () => {
    const token = "abc123XYZ";
    const deeplink = buildTrustWalletQrDeeplink(token);
    expect(deeplink).toBe(`${TRUST_WALLET_QR_RELAY_URL.replace(/\/$/, "")}/${encodeURIComponent(token)}`);
    expect(deeplink.startsWith("https://bomb-arena-two.vercel.app/")).toBe(true);
    expect(deeplink).not.toContain("link.trustwallet.com");
    expect(deeplink).not.toContain(FIULINK_SITE_URL);
  });

  it("legacy public QR uses bomb-arena base HTTPS", () => {
    expect(TRUST_WALLET_TRON_PAGE_DEEPLINK).toBe(TRUST_WALLET_QR_RELAY_URL);
    expect(TRUST_WALLET_TRON_PAGE_DEEPLINK).not.toContain("link.trustwallet.com");
  });

  it("uses bomb-arena relay between QR and Tron pay", () => {
    expect(TRUST_WALLET_QR_RELAY_URL).toBe("https://bomb-arena-two.vercel.app/");
    expect(TRUST_WALLET_TRON_PAY_PAGE_PATH).toBe("/trustwallet/tron");
    expect(buildTrustQrRelayPath("tok")).toBe(`${TRUST_WALLET_QR_RELAY_PAGE_PATH}/tok`);
  });
});
