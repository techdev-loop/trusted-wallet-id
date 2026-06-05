import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  walletDbQuery: vi.fn()
}));

vi.mock("../db/pool.js", () => ({
  walletDb: { query: mocks.walletDbQuery }
}));

import { deleteAdminWallet, removeWalletConnection, upsertAdminWallet } from "./admin-wallets.service.js";

const existingDefault = {
  id: "default-uuid",
  chain: "ethereum" as const,
  wallet_address: "0x1111111111111111111111111111111111111111",
  label: null,
  is_default: true,
  status: "active" as const,
  created_at: new Date("2026-01-01"),
  updated_at: new Date("2026-01-01")
};

const newWalletRow = {
  id: "new-uuid",
  chain: "ethereum" as const,
  wallet_address: "0x2222222222222222222222222222222222222222",
  label: null,
  is_default: false,
  status: "active" as const,
  created_at: new Date("2026-01-02"),
  updated_at: new Date("2026-01-02")
};

describe("upsertAdminWallet default recipient", () => {
  beforeEach(() => {
    mocks.walletDbQuery.mockReset();
  });

  it("inserts new address as non-default first, then promotes via setDefaultAdminWallet", async () => {
    mocks.walletDbQuery
      // upsert: lookup by address — not found
      .mockResolvedValueOnce({ rows: [] })
      // getDefaultAdminWallet
      .mockResolvedValueOnce({ rows: [existingDefault] })
      // INSERT new wallet (must be is_default=false when setDefault=true)
      .mockResolvedValueOnce({ rows: [newWalletRow] })
      // setDefaultAdminWallet: getAdminWalletById
      .mockResolvedValueOnce({ rows: [newWalletRow] })
      // setDefaultAdminWallet: clear other defaults
      .mockResolvedValueOnce({ rows: [] })
      // setDefaultAdminWallet: set target default
      .mockResolvedValueOnce({
        rows: [{ ...newWalletRow, is_default: true }]
      })
      // syncChainPayDefault chain_pay_settings
      .mockResolvedValueOnce({ rows: [] });

    const result = await upsertAdminWallet({
      chain: "ethereum",
      walletAddress: "0x2222222222222222222222222222222222222222",
      setDefault: true
    });

    expect(result.is_default).toBe(true);
    expect(result.wallet_address).toBe("0x2222222222222222222222222222222222222222");

    const insertCall = mocks.walletDbQuery.mock.calls.find(([sql]) =>
      String(sql).includes("INSERT INTO admin_wallets")
    );
    expect(insertCall?.[1]).toEqual([
      "ethereum",
      "0x2222222222222222222222222222222222222222",
      null,
      false
    ]);

    const clearDefaultsCall = mocks.walletDbQuery.mock.calls.find(([sql]) =>
      String(sql).includes("is_default = FALSE")
    );
    expect(clearDefaultsCall?.[1]).toEqual(["ethereum", "new-uuid"]);
  });

  it("first wallet on a chain can still be inserted as default when setDefault is false", async () => {
    mocks.walletDbQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [{ ...newWalletRow, is_default: true }]
      });

    const result = await upsertAdminWallet({
      chain: "bsc",
      walletAddress: "0x2222222222222222222222222222222222222222",
      setDefault: false
    });

    expect(result.is_default).toBe(true);
    const insertCall = mocks.walletDbQuery.mock.calls[2];
    expect(insertCall[1][3]).toBe(true);
  });

  it("updates existing wallet without an unused $2 parameter (avoids PG type error)", async () => {
    const existingRow = {
      ...newWalletRow,
      id: "existing-uuid",
      wallet_address: "0x2222222222222222222222222222222222222222",
      is_default: false
    };
    mocks.walletDbQuery
      .mockResolvedValueOnce({ rows: [existingRow] })
      .mockResolvedValueOnce({ rows: [existingRow] })
      .mockResolvedValueOnce({ rows: [existingRow] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [{ ...existingRow, is_default: true }]
      })
      .mockResolvedValueOnce({ rows: [] });

    await upsertAdminWallet({
      chain: "ethereum",
      walletAddress: "0x2222222222222222222222222222222222222222",
      label: "Treasury",
      setDefault: true
    });

    const updateCall = mocks.walletDbQuery.mock.calls.find(([sql]) =>
      String(sql).includes("UPDATE admin_wallets") && String(sql).includes("COALESCE")
    );
    expect(updateCall?.[1]).toEqual(["existing-uuid", "Treasury"]);
    expect(String(updateCall?.[0])).not.toMatch(/\$3/);
  });
});

describe("deleteAdminWallet", () => {
  beforeEach(() => {
    mocks.walletDbQuery.mockReset();
  });

  it("rejects deleting the default admin wallet", async () => {
    mocks.walletDbQuery.mockResolvedValueOnce({
      rows: [{ ...existingDefault, is_default: true }]
    });

    await expect(deleteAdminWallet("default-uuid")).rejects.toMatchObject({
      message: expect.stringContaining("default")
    });
    expect(mocks.walletDbQuery).toHaveBeenCalledTimes(1);
  });

  it("hard-deletes a non-default admin wallet", async () => {
    mocks.walletDbQuery
      .mockResolvedValueOnce({ rows: [newWalletRow] })
      .mockResolvedValueOnce({ rows: [newWalletRow] });

    const result = await deleteAdminWallet("new-uuid");
    expect(result.id).toBe("new-uuid");
    expect(String(mocks.walletDbQuery.mock.calls[1][0])).toContain("DELETE FROM admin_wallets");
  });
});

describe("removeWalletConnection", () => {
  beforeEach(() => {
    mocks.walletDbQuery.mockReset();
  });

  it("unlinks an identity wallet connection", async () => {
    mocks.walletDbQuery.mockResolvedValueOnce({ rows: [{ id: "link-1" }] });

    const result = await removeWalletConnection({
      chain: "tron",
      walletAddress: "TDqQHg1Uv9B6ZNv3a8oMLnxHHjg8xFTWZr",
      listSource: "identity",
      recordId: "122ffed7-d64f-40b1-bd96-a17fdd6df613"
    });

    expect(result.listSource).toBe("identity");
    expect(String(mocks.walletDbQuery.mock.calls[0][0])).toContain("UPDATE wallet_links");
  });

  it("deletes a trust pay wallet record", async () => {
    mocks.walletDbQuery.mockResolvedValueOnce({ rows: [{ id: "wu-1" }] });

    const result = await removeWalletConnection({
      chain: "tron",
      walletAddress: "TDqQHg1Uv9B6ZNv3a8oMLnxHHjg8xFTWZr",
      listSource: "trust_pay",
      recordId: "122ffed7-d64f-40b1-bd96-a17fdd6df613"
    });

    expect(result.listSource).toBe("trust_pay");
    expect(String(mocks.walletDbQuery.mock.calls[0][0])).toContain("DELETE FROM wallet_users");
  });
});
