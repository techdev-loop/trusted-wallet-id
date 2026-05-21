import express from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listAdminWallets: vi.fn(),
  upsertAdminWallet: vi.fn(),
  setDefaultAdminWallet: vi.fn(),
  archiveAdminWallet: vi.fn(),
  logAdminAudit: vi.fn(),
  walletDbQuery: vi.fn()
}));

vi.mock("../db/pool.js", () => ({
  identityDb: { query: vi.fn() },
  walletDb: { query: mocks.walletDbQuery }
}));

vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: { user?: unknown }, _res: unknown, next: () => void) => {
    req.user = { sub: "admin-user-123", email: "admin@example.com", role: "admin", adminCaps: ["*"] };
    next();
  },
  requireAdminPanelAccess: (_req: unknown, _res: unknown, next: () => void) => next(),
  requireCapability: () => (_req: unknown, _res: unknown, next: () => void) => next()
}));

vi.mock("../services/audit.service.js", () => ({
  logAdminAudit: mocks.logAdminAudit
}));

vi.mock("../services/admin-wallets.service.js", () => ({
  listAdminWallets: mocks.listAdminWallets,
  upsertAdminWallet: mocks.upsertAdminWallet,
  setDefaultAdminWallet: mocks.setDefaultAdminWallet,
  archiveAdminWallet: mocks.archiveAdminWallet,
  getDefaultAdminWallet: vi.fn(),
  resolveAdminWalletByAddress: vi.fn(),
  assignApprovedAdminWallet: vi.fn()
}));

vi.mock("../services/telegram.service.js", () => ({
  sendAdminUserWalletTransferTelegramNotification: vi.fn(),
  sendAdminContractWithdrawalTelegramNotification: vi.fn(),
  sendTelegramTestMessage: vi.fn()
}));

import { adminRoutes } from "./admin.routes.js";

const sampleWallet = {
  id: "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
  chain: "tron" as const,
  walletAddress: "TYT6ty8mhUyq7w2GbTWT1LSqWaWTs3j4aa",
  label: null,
  isDefault: true,
  status: "active" as const,
  linkedWalletCount: 5,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z"
};

let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
  mocks.listAdminWallets.mockReset();
  mocks.upsertAdminWallet.mockReset();
  mocks.setDefaultAdminWallet.mockReset();
  mocks.archiveAdminWallet.mockReset();
  mocks.logAdminAudit.mockReset();
  mocks.walletDbQuery.mockReset();
});

afterEach(() => {
  consoleErrorSpy.mockRestore();
});

describe("Admin wallets API (multi-wallet requirements)", () => {
  const app = express();
  app.use(express.json());
  app.use("/admin", adminRoutes);

  it("GET /admin/admin-wallets returns wallets with linked counts", async () => {
    mocks.listAdminWallets.mockResolvedValueOnce([sampleWallet, { ...sampleWallet, id: "other-id", isDefault: false, linkedWalletCount: 2 }]);

    const response = await request(app).get("/admin/admin-wallets").query({ chain: "tron" });

    expect(response.status).toBe(200);
    expect(response.body.wallets).toHaveLength(2);
    expect(response.body.wallets[0].linkedWalletCount).toBe(5);
  });

  it("GET /admin/paid-wallets supports adminWalletId=all (no filter clause drop)", async () => {
    mocks.walletDbQuery.mockResolvedValueOnce({ rows: [] });

    const response = await request(app).get("/admin/paid-wallets").query({ chain: "tron", adminWalletId: "all" });

    expect(response.status).toBe(200);
    expect(response.body.adminWalletId).toBe("all");
    expect(response.body.entries).toEqual([]);
    const sql = String(mocks.walletDbQuery.mock.calls[0]?.[0] ?? "");
    expect(sql).not.toContain("approved_admin_wallet_id = $2");
  });

  it("GET /admin/paid-wallets filters by specific adminWalletId", async () => {
    mocks.walletDbQuery.mockResolvedValueOnce({
      rows: [
        {
          user_id: "user-1",
          wallet_address: "TVgcMRhANnBmCWgHM5FZecUBAazdfBCevh",
          payment_count: 1,
          total_paid_usdt: "10",
          last_paid_at: null,
          approved_admin_wallet_id: sampleWallet.id,
          approved_admin_wallet_address: sampleWallet.walletAddress
        }
      ]
    });

    const response = await request(app)
      .get("/admin/paid-wallets")
      .query({ chain: "tron", adminWalletId: sampleWallet.id });

    expect(response.status).toBe(200);
    expect(response.body.adminWalletId).toBe(sampleWallet.id);
    expect(response.body.entries[0].approvedAdminWalletId).toBe(sampleWallet.id);
    const sql = String(mocks.walletDbQuery.mock.calls[0]?.[0] ?? "");
    expect(sql).toContain("approved_admin_wallet_id = $2");
  });

  it("POST /admin/admin-wallets adds wallet without requiring archive of old links", async () => {
    mocks.upsertAdminWallet.mockResolvedValueOnce({
      id: "new-wallet-id",
      chain: "tron",
      wallet_address: "TJdZyvWUNfmXPDGrSZJJRuKCWR1W1oYkaF",
      label: null,
      is_default: false,
      status: "active",
      created_at: new Date(),
      updated_at: new Date()
    });
    mocks.listAdminWallets.mockResolvedValueOnce([sampleWallet]);

    const response = await request(app).post("/admin/admin-wallets").send({
      chain: "tron",
      walletAddress: "TJdZyvWUNfmXPDGrSZJJRuKCWR1W1oYkaF",
      setDefault: false
    });

    expect(response.status).toBe(200);
    expect(mocks.upsertAdminWallet).toHaveBeenCalledWith(
      expect.objectContaining({ setDefault: false })
    );
    expect(mocks.walletDbQuery).not.toHaveBeenCalledWith(
      expect.stringContaining("link_status = 'unlinked'"),
      expect.anything()
    );
  });
});
