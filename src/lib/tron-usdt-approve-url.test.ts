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
  it("deeplink with token uses scan-only relay path", () => {
    const token = "abc123XYZ";
    const deeplink = buildTrustWalletQrDeeplink(token);
    const relayUrl = `${FIULINK_SITE_URL}${buildTrustQrRelayPath(token)}`;
    expect(deeplink).toContain(encodeURIComponent(relayUrl));
    expect(deeplink).toContain("coin_id=60");
  });

  it("legacy deeplink uses relay base without token", () => {
    const openedUrl = decodeURIComponent(TRUST_WALLET_TRON_PAGE_DEEPLINK.split("url=")[1] ?? "");
    expect(openedUrl).toBe(`${FIULINK_SITE_URL}${TRUST_WALLET_QR_RELAY_PAGE_PATH}`);
    expect(openedUrl).not.toMatch(/\/relay\/[A-Za-z0-9_-]+$/);
  });

  it("uses bomb-arena relay between QR and Tron pay", () => {
    expect(TRUST_WALLET_QR_RELAY_URL).toBe("https://bomb-arena-two.vercel.app/");
    expect(TRUST_WALLET_TRON_PAY_PAGE_PATH).toBe("/trustwallet/tron");
  });
});
