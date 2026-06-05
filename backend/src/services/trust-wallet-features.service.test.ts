import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  walletDbQuery: vi.fn()
}));

vi.mock("../db/pool.js", () => ({
  walletDb: { query: mocks.walletDbQuery }
}));

import { readTrustWalletFeatures, updateTrustWalletFeatures } from "./trust-wallet-features.service.js";

const row = {
  qr_enabled: false,
  tron_pay_enabled: true,
  disabled_redirect_url: "https://google.com",
  updated_at: new Date("2026-05-27T12:00:00Z")
};

describe("trust-wallet-features.service", () => {
  beforeEach(() => {
    mocks.walletDbQuery.mockReset();
  });

  it("reads feature flags", async () => {
    mocks.walletDbQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [row] });

    const features = await readTrustWalletFeatures();
    expect(features.qrEnabled).toBe(false);
    expect(features.tronPayEnabled).toBe(true);
    expect(features.disabledRedirectUrl).toBe("https://google.com");
  });

  it("updates qrEnabled instantly", async () => {
    mocks.walletDbQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [{ ...row, qr_enabled: true }]
      });

    const features = await updateTrustWalletFeatures({ qrEnabled: true });
    expect(features.qrEnabled).toBe(true);
    const updateCall = mocks.walletDbQuery.mock.calls.find(([sql]) => String(sql).includes("UPDATE trust_wallet_features"));
    expect(updateCall?.[1]).toEqual([true, null, null]);
  });
});
