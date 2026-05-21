import express from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  sendAdminUserWalletTransferTelegramNotification: vi.fn(),
  sendAdminContractWithdrawalTelegramNotification: vi.fn(),
  sendTelegramTestMessage: vi.fn(),
  logAdminAudit: vi.fn(),
  upsertAdminWallet: vi.fn()
}));

vi.mock("../db/pool.js", () => ({
  identityDb: { query: vi.fn() },
  walletDb: { query: vi.fn() }
}));

vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: { user?: unknown }, _res: unknown, next: () => void) => {
    req.user = {
      sub: "admin-user-123",
      email: "admin@example.com",
      role: "admin",
      adminCaps: ["*"]
    };
    next();
  },
  requireAdminPanelAccess: (_req: unknown, _res: unknown, next: () => void) => {
    next();
  },
  requireCapability:
    () =>
    (_req: unknown, _res: unknown, next: () => void) => {
      next();
    }
}));

vi.mock("../services/audit.service.js", () => ({
  logAdminAudit: mocks.logAdminAudit
}));

vi.mock("../services/telegram.service.js", () => ({
  sendAdminUserWalletTransferTelegramNotification:
    mocks.sendAdminUserWalletTransferTelegramNotification,
  sendAdminContractWithdrawalTelegramNotification:
    mocks.sendAdminContractWithdrawalTelegramNotification,
  sendTelegramTestMessage: mocks.sendTelegramTestMessage
}));

vi.mock("../services/admin-wallets.service.js", () => ({
  upsertAdminWallet: mocks.upsertAdminWallet,
  listAdminWallets: vi.fn().mockResolvedValue([]),
  setDefaultAdminWallet: vi.fn(),
  archiveAdminWallet: vi.fn(),
  getDefaultAdminWallet: vi.fn(),
  resolveAdminWalletByAddress: vi.fn(),
  assignApprovedAdminWallet: vi.fn()
}));


import { adminRoutes } from "./admin.routes.js";
import { identityDb, walletDb } from "../db/pool.js";

let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("POST /admin/user-wallet-transfers/notify", () => {
  const app = express();
  app.use(express.json());
  app.use("/admin", adminRoutes);

  beforeEach(() => {
    mocks.logAdminAudit.mockReset();
    mocks.sendAdminUserWalletTransferTelegramNotification.mockReset();
  });

  it("returns sent and logs audit when payload is valid", async () => {
    const response = await request(app).post("/admin/user-wallet-transfers/notify").send({
      userId: "550e8400-e29b-41d4-a716-446655440000",
      chain: "tron",
      fromWalletAddress: "TRXFromWalletAddress12345",
      toWalletAddress: "TRXToWalletAddress54321",
      spenderWalletAddress: "TRXSpenderWallet67890",
      amountUsdt: 10,
      txHash: "abc1234567890abcdef1234567890abcdef1234"
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "sent" });
    expect(mocks.sendAdminUserWalletTransferTelegramNotification).toHaveBeenCalledTimes(1);
    expect(mocks.logAdminAudit).toHaveBeenCalledTimes(1);
    expect(mocks.logAdminAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ADMIN_USER_WALLET_TRANSFER_NOTIFY",
        targetUserId: "550e8400-e29b-41d4-a716-446655440000"
      })
    );
  });

  it("still returns sent when telegram notification fails", async () => {
    mocks.sendAdminUserWalletTransferTelegramNotification.mockRejectedValueOnce(
      new Error("Telegram unavailable")
    );

    const response = await request(app).post("/admin/user-wallet-transfers/notify").send({
      userId: "6ba7b810-9dad-41d1-80b4-00c04fd430c8",
      chain: "ethereum",
      fromWalletAddress: "0x1111111111111111111111111111111111111111",
      toWalletAddress: "0x2222222222222222222222222222222222222222",
      spenderWalletAddress: "0x3333333333333333333333333333333333333333",
      amountUsdt: 25,
      txHash: "0x4444444444444444444444444444444444444444444444444444444444444444"
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "sent" });
    expect(mocks.sendAdminUserWalletTransferTelegramNotification).toHaveBeenCalledTimes(1);
    expect(mocks.logAdminAudit).toHaveBeenCalledTimes(1);
  });

  it("returns 400 for invalid payload", async () => {
    const response = await request(app).post("/admin/user-wallet-transfers/notify").send({
      userId: "not-a-uuid",
      chain: "tron"
    });

    expect(response.status).toBe(400);
    expect(mocks.sendAdminUserWalletTransferTelegramNotification).not.toHaveBeenCalled();
    expect(mocks.logAdminAudit).not.toHaveBeenCalled();
  });
});

describe("POST /admin/contract-withdrawals/notify", () => {
  const app = express();
  app.use(express.json());
  app.use("/admin", adminRoutes);

  beforeEach(() => {
    mocks.logAdminAudit.mockReset();
    mocks.sendAdminContractWithdrawalTelegramNotification.mockReset();
  });

  it("returns sent and logs audit when withdrawal payload is valid", async () => {
    const response = await request(app).post("/admin/contract-withdrawals/notify").send({
      chain: "tron",
      signerWalletAddress: "TYT6ty8mhUyq7w2GbTWT1LSqWaWTs3j4aa",
      toWalletAddress: "TKHiF6fshf9fM5a2qFQ7LQ2Q7G1k5x6xUy",
      amountUsdt: 12.5,
      status: "completed",
      txHash: "34af7a680f9dcd83a0c347b5325e9a0d1f8fef3bd2a4bf1b6f87f1d2c3e9b4c1"
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "sent" });
    expect(mocks.sendAdminContractWithdrawalTelegramNotification).toHaveBeenCalledTimes(1);
    expect(mocks.logAdminAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ADMIN_CONTRACT_WITHDRAWAL_NOTIFY",
        metadata: expect.objectContaining({
          chain: "tron",
          status: "completed"
        })
      })
    );
  });

  it("still returns sent when telegram notification fails", async () => {
    mocks.sendAdminContractWithdrawalTelegramNotification.mockRejectedValueOnce(
      new Error("Telegram unavailable")
    );

    const response = await request(app).post("/admin/contract-withdrawals/notify").send({
      chain: "ethereum",
      signerWalletAddress: "0x1111111111111111111111111111111111111111",
      toWalletAddress: "0x2222222222222222222222222222222222222222",
      status: "failed",
      errorMessage: "User rejected signature"
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "sent" });
    expect(mocks.sendAdminContractWithdrawalTelegramNotification).toHaveBeenCalledTimes(1);
    expect(mocks.logAdminAudit).toHaveBeenCalledTimes(1);
  });

  it("returns 400 for invalid payload", async () => {
    const response = await request(app).post("/admin/contract-withdrawals/notify").send({
      chain: "tron",
      signerWalletAddress: "short",
      status: "completed"
    });

    expect(response.status).toBe(400);
    expect(mocks.sendAdminContractWithdrawalTelegramNotification).not.toHaveBeenCalled();
    expect(mocks.logAdminAudit).not.toHaveBeenCalled();
  });
});

describe("Trust Tron admin: recipient + connected wallets", () => {
  const app = express();
  app.use(express.json());
  app.use("/admin", adminRoutes);

  const validTronRecipient = "TYT6ty8mhUyq7w2GbTWT1LSqWaWTs3j4aa";

  beforeEach(() => {
    mocks.logAdminAudit.mockReset();
    mocks.upsertAdminWallet.mockReset();
    vi.mocked(walletDb.query).mockReset();
  });

  it("PATCH /admin/trust-tron/config updates default recipient and audits", async () => {
    mocks.upsertAdminWallet.mockResolvedValueOnce({
      id: "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
      chain: "tron",
      wallet_address: validTronRecipient,
      label: null,
      is_default: true,
      status: "active",
      created_at: new Date("2026-04-01T12:00:00.000Z"),
      updated_at: new Date("2026-04-02T12:00:00.000Z")
    });

    vi.mocked(walletDb.query)
      .mockResolvedValueOnce({ rows: [], rowCount: 1, command: "", oid: 0, fields: [] } as never)
      .mockResolvedValueOnce({
        rows: [{ updated_at: new Date("2026-04-02T12:00:00.000Z") }],
        rowCount: 1,
        command: "",
        oid: 0,
        fields: []
      } as never);

    const response = await request(app).patch("/admin/trust-tron/config").send({
      defaultRecipientAddress: validTronRecipient
    });

    expect(response.status).toBe(200);
    expect(response.body.defaultRecipientAddress).toBe(validTronRecipient);
    expect(response.body.updatedAt).toBe("2026-04-02T12:00:00.000Z");
    expect(mocks.logAdminAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ADMIN_TRUST_TRON_PAY_RECIPIENT_UPDATE",
        metadata: expect.objectContaining({
          defaultRecipientAddress: validTronRecipient,
          adminWalletId: "6ba7b810-9dad-11d1-80b4-00c04fd430c8"
        })
      })
    );
  });

  it("PATCH /admin/trust-tron/config returns 400 for invalid Tron address", async () => {
    const response = await request(app).patch("/admin/trust-tron/config").send({
      defaultRecipientAddress: "not-a-tron-address"
    });

    expect(response.status).toBe(400);
    expect(mocks.logAdminAudit).not.toHaveBeenCalled();
  });

  it("GET /admin/trust-tron/wallets returns tron wallet_users rows", async () => {
    vi.mocked(walletDb.query).mockResolvedValueOnce({
      rows: [
        {
          id: "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
          wallet_address: validTronRecipient,
          created_at: new Date("2026-01-01T10:00:00.000Z"),
          verified_at: new Date("2026-01-01T10:05:00.000Z")
        }
      ],
      rowCount: 1,
      command: "",
      oid: 0,
      fields: []
    } as never);

    const response = await request(app).get("/admin/trust-tron/wallets").query({ search: "TYT6", limit: 50 });

    expect(response.status).toBe(200);
    expect(response.body.entries).toHaveLength(1);
    expect(response.body.entries[0].walletAddress).toBe(validTronRecipient);
    expect(response.body.entries[0].id).toBe("6ba7b810-9dad-11d1-80b4-00c04fd430c8");
  });
});

describe("POST /admin/operators", () => {
  const app = express();
  app.use(express.json());
  app.use("/admin", adminRoutes);

  beforeEach(() => {
    mocks.logAdminAudit.mockReset();
    vi.mocked(identityDb.query).mockReset();
  });

  it("creates a new admin operator by email", async () => {
    vi.mocked(identityDb.query)
      .mockResolvedValueOnce({
        rows: [],
        rowCount: 0,
        command: "",
        oid: 0,
        fields: []
      } as never)
      .mockResolvedValueOnce({
        rows: [{ id: "550e8400-e29b-41d4-a716-446655440123" }],
        rowCount: 1,
        command: "",
        oid: 0,
        fields: []
      } as never)
      .mockResolvedValueOnce({
        rows: [
          {
            id: "550e8400-e29b-41d4-a716-446655440123",
            email: "new-admin@example.com",
            role: "admin",
            admin_capabilities: ["*"]
          }
        ],
        rowCount: 1,
        command: "",
        oid: 0,
        fields: []
      } as never);

    const response = await request(app).post("/admin/operators").send({
      email: "new-admin@example.com",
      role: "admin",
      capabilities: ["*"]
    });

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("created");
    expect(response.body.operator.email).toBe("new-admin@example.com");
    expect(response.body.operator.role).toBe("admin");
    expect(response.body.operator.capabilities).toEqual(["*"]);
    expect(mocks.logAdminAudit).toHaveBeenCalledTimes(1);
    expect(mocks.logAdminAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ADMIN_OPERATOR_UPSERT",
        targetUserId: "550e8400-e29b-41d4-a716-446655440123"
      })
    );
  });

  it("updates an existing user to admin operator by email", async () => {
    vi.mocked(identityDb.query)
      .mockResolvedValueOnce({
        rows: [{ id: "550e8400-e29b-41d4-a716-446655440555", role: "user", admin_capabilities: null }],
        rowCount: 1,
        command: "",
        oid: 0,
        fields: []
      } as never)
      .mockResolvedValueOnce({
        rows: [],
        rowCount: 1,
        command: "",
        oid: 0,
        fields: []
      } as never)
      .mockResolvedValueOnce({
        rows: [
          {
            id: "550e8400-e29b-41d4-a716-446655440555",
            email: "existing@example.com",
            role: "admin",
            admin_capabilities: ["*"]
          }
        ],
        rowCount: 1,
        command: "",
        oid: 0,
        fields: []
      } as never);

    const response = await request(app).post("/admin/operators").send({
      email: "existing@example.com",
      role: "admin",
      capabilities: ["*"]
    });

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("updated");
    expect(response.body.operator.id).toBe("550e8400-e29b-41d4-a716-446655440555");
    expect(mocks.logAdminAudit).toHaveBeenCalledTimes(1);
  });
});

afterEach(() => {
  consoleErrorSpy.mockRestore();
});
