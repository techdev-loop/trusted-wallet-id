import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  recordWalletLinkApproval: vi.fn(),
  identityDbQuery: vi.fn(),
  walletDbQuery: vi.fn()
}));

vi.mock("../db/pool.js", () => ({
  identityDb: { query: mocks.identityDbQuery },
  walletDb: { query: mocks.walletDbQuery }
}));

vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: { user?: unknown }, _res: unknown, next: () => void) => {
    req.user = { sub: "user-123", email: "user@example.com", role: "user" };
    next();
  }
}));

vi.mock("../services/admin-wallets.service.js", () => ({
  recordWalletLinkApproval: mocks.recordWalletLinkApproval
}));

import { walletRoutes } from "./wallet.routes.js";

describe("POST /wallet/link/record-approval", () => {
  const app = express();
  app.use(express.json());
  app.use("/wallet", walletRoutes);

  beforeEach(() => {
    mocks.recordWalletLinkApproval.mockReset();
  });

  it("records EVM approval attribution for ethereum", async () => {
    mocks.recordWalletLinkApproval.mockResolvedValueOnce({
      adminWalletId: "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
      walletAddress: "0x1111111111111111111111111111111111111111"
    });

    const response = await request(app).post("/wallet/link/record-approval").send({
      walletAddress: "0x1111111111111111111111111111111111111111",
      chain: "ethereum",
      spenderAddress: "0x2222222222222222222222222222222222222222",
      approveTxHash: "0xabc1234567890abcdef1234567890abcdef1234567890abcdef1234567890ab"
    });

    expect(response.status).toBe(200);
    expect(response.body.approvedAdminWalletId).toBe("6ba7b810-9dad-11d1-80b4-00c04fd430c8");
    expect(mocks.recordWalletLinkApproval).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-123",
        chain: "ethereum",
        spenderAddress: "0x2222222222222222222222222222222222222222"
      })
    );
  });

  it("records BSC approval attribution", async () => {
    mocks.recordWalletLinkApproval.mockResolvedValueOnce({
      adminWalletId: "6ba7b810-9dad-11d1-80b4-00c04fd430c9",
      walletAddress: "0x3333333333333333333333333333333333333333"
    });

    const response = await request(app).post("/wallet/link/record-approval").send({
      walletAddress: "0x3333333333333333333333333333333333333333",
      chain: "bsc",
      spenderAddress: "0x4444444444444444444444444444444444444444"
    });

    expect(response.status).toBe(200);
    expect(response.body.chain).toBe("bsc");
  });

  it("returns 400 for invalid payload", async () => {
    const response = await request(app).post("/wallet/link/record-approval").send({
      walletAddress: "short",
      chain: "ethereum"
    });

    expect(response.status).toBe(400);
    expect(mocks.recordWalletLinkApproval).not.toHaveBeenCalled();
  });
});
