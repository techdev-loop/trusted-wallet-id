import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  walletDbQuery: vi.fn()
}));

vi.mock("../db/pool.js", () => ({
  walletDb: { query: mocks.walletDbQuery }
}));

vi.mock("./admin-wallets.service.js", () => ({
  getAdminWalletById: vi.fn(),
  getDefaultAdminWallet: vi.fn().mockResolvedValue({ id: "admin-1" })
}));

import { lookupTrustQrToken } from "./trust-qr-codes.service.js";

describe("lookupTrustQrToken", () => {
  beforeEach(() => {
    mocks.walletDbQuery.mockReset();
  });

  it("returns null for invalid token format", async () => {
    await expect(lookupTrustQrToken("bad token!")).resolves.toBeNull();
    expect(mocks.walletDbQuery).not.toHaveBeenCalled();
  });

  it("returns active QR row without incrementing scans", async () => {
    mocks.walletDbQuery.mockResolvedValueOnce({
      rows: [
        {
          id: "qr-1",
          token: "abc123XYZ012",
          created_by_user_id: "user-1",
          label: "Test",
          admin_wallet_id: "admin-1",
          chain: "tron",
          status: "active",
          scan_count: 2,
          last_scanned_at: null,
          created_at: new Date(),
          updated_at: new Date()
        }
      ]
    });

    const row = await lookupTrustQrToken("abc123XYZ012");
    expect(row?.token).toBe("abc123XYZ012");
    expect(mocks.walletDbQuery).toHaveBeenCalledTimes(1);
  });
});
