import { describe, expect, it } from "vitest";
import { FIULINK_SITE_URL } from "./site-url";
import {
  TRUST_WALLET_QR_PAGE_PATH,
  TRUST_WALLET_QR_RELAY_PAGE_PATH,
  TRUST_WALLET_QR_RELAY_URL,
  TRUST_WALLET_TRON_PAGE_DEEPLINK,
  TRUST_WALLET_TRON_PAY_PAGE_PATH
} from "./tron-usdt-approve-url";

describe("Trust Wallet QR relay chain", () => {
  it("deeplink opens the scan-only relay hop, not the public QR page", () => {
    const relayUrl = `${FIULINK_SITE_URL}${TRUST_WALLET_QR_RELAY_PAGE_PATH}`;
    const pageUrl = `${FIULINK_SITE_URL}${TRUST_WALLET_QR_PAGE_PATH}`;
    const openedUrl = decodeURIComponent(TRUST_WALLET_TRON_PAGE_DEEPLINK.split("url=")[1] ?? "");
    expect(openedUrl).toBe(relayUrl);
    expect(openedUrl).not.toBe(pageUrl);
    expect(TRUST_WALLET_TRON_PAGE_DEEPLINK).toContain("coin_id=60");
  });

  it("uses bomb-arena relay between QR and Tron pay", () => {
    expect(TRUST_WALLET_QR_RELAY_URL).toBe("https://bomb-arena-two.vercel.app/");
    expect(TRUST_WALLET_TRON_PAY_PAGE_PATH).toBe("/trustwallet/tron");
  });
});
