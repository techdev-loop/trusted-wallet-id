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

import {
  consumeSingleUseTrustQrToken,
  lookupTrustQrToken,
  resolveTrustQrToken
} from "./trust-qr-codes.service.js";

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
          single_use: true,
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

describe("resolveTrustQrToken", () => {
  beforeEach(() => {
    mocks.walletDbQuery.mockReset();
  });

  it("returns null for invalid token format without querying the db", async () => {
    await expect(resolveTrustQrToken("bad token!")).resolves.toBeNull();
    expect(mocks.walletDbQuery).not.toHaveBeenCalled();
  });

  it("returns null when the token is missing or already inactive", async () => {
    mocks.walletDbQuery.mockResolvedValueOnce({ rows: [] });
    await expect(resolveTrustQrToken("abc123XYZ012")).resolves.toBeNull();
    expect(mocks.walletDbQuery).toHaveBeenCalledTimes(1);
  });

  it("does NOT revoke a single-use QR just from being scanned — only tracks the scan", async () => {
    mocks.walletDbQuery.mockResolvedValueOnce({
      rows: [
        {
          id: "qr-1",
          token: "abc123XYZ012",
          created_by_user_id: "user-1",
          label: "Campaign A",
          admin_wallet_id: "admin-1",
          chain: "tron",
          status: "active",
          single_use: true,
          scan_count: 3,
          last_scanned_at: new Date(),
          created_at: new Date(),
          updated_at: new Date()
        }
      ]
    });

    const resolved = await resolveTrustQrToken("abc123XYZ012");
    expect(resolved?.singleUse).toBe(true);
    const [sql] = mocks.walletDbQuery.mock.calls[0] as [string, unknown[]];
    expect(sql).not.toContain("revoked");
    expect(sql).toContain("scan_count = scan_count + 1");
    expect(sql).toContain("WHERE token = $1");
    expect(sql).toContain("status = 'active'");
  });

  it("keeps a reusable QR active after scanning", async () => {
    mocks.walletDbQuery.mockResolvedValueOnce({
      rows: [
        {
          id: "qr-2",
          token: "def456XYZ012",
          created_by_user_id: "user-1",
          label: null,
          admin_wallet_id: null,
          chain: "tron",
          status: "active",
          single_use: false,
          scan_count: 5,
          last_scanned_at: new Date(),
          created_at: new Date(),
          updated_at: new Date()
        }
      ]
    });

    const resolved = await resolveTrustQrToken("def456XYZ012");
    expect(resolved?.singleUse).toBe(false);
  });
});

describe("consumeSingleUseTrustQrToken", () => {
  beforeEach(() => {
    mocks.walletDbQuery.mockReset();
  });

  it("returns false for invalid token format without querying the db", async () => {
    await expect(consumeSingleUseTrustQrToken("bad token!")).resolves.toBe(false);
    expect(mocks.walletDbQuery).not.toHaveBeenCalled();
  });

  it("revokes a single-use token once the flow completes and returns true", async () => {
    mocks.walletDbQuery.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: "qr-1" }] });
    await expect(consumeSingleUseTrustQrToken("abc123XYZ012")).resolves.toBe(true);
    const [sql, params] = mocks.walletDbQuery.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain("SET status = 'revoked'");
    expect(sql).toContain("single_use = true");
    expect(params).toEqual(["abc123XYZ012"]);
  });

  it("returns false when the token is already revoked, missing, or reusable", async () => {
    mocks.walletDbQuery.mockResolvedValueOnce({ rowCount: 0, rows: [] });
    await expect(consumeSingleUseTrustQrToken("abc123XYZ012")).resolves.toBe(false);
  });
});
