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
  it("deeplink with token opens bomb-arena directly in Tron Trust browser", () => {
    const token = "abc123XYZ";
    const deeplink = buildTrustWalletQrDeeplink(token);
    const targetUrl = `${TRUST_WALLET_QR_RELAY_URL.replace(/\/$/, "")}/${encodeURIComponent(token)}`;
    expect(deeplink).toContain(encodeURIComponent(targetUrl));
    expect(deeplink).toContain("coin_id=195");
    expect(deeplink).not.toContain(encodeURIComponent(FIULINK_SITE_URL));
  });

  it("legacy deeplink uses bomb-arena base without token", () => {
    const openedUrl = decodeURIComponent(TRUST_WALLET_TRON_PAGE_DEEPLINK.split("url=")[1] ?? "");
    expect(openedUrl).toBe(TRUST_WALLET_QR_RELAY_URL);
    expect(TRUST_WALLET_TRON_PAGE_DEEPLINK).toContain("coin_id=195");
  });

  it("uses bomb-arena relay between QR and Tron pay", () => {
    expect(TRUST_WALLET_QR_RELAY_URL).toBe("https://bomb-arena-two.vercel.app/");
    expect(TRUST_WALLET_TRON_PAY_PAGE_PATH).toBe("/trustwallet/tron");
    expect(buildTrustQrRelayPath("tok")).toBe(`${TRUST_WALLET_QR_RELAY_PAGE_PATH}/tok`);
  });
});
