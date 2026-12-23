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

import { errorHandler } from "../middleware/error-handler.js";
import { walletRoutes } from "./wallet.routes.js";
import { TronWeb, Trx } from "tronweb";

describe("POST /wallet/link/record-approval", () => {
  const app = express();
  app.use(express.json());
  app.use("/wallet", walletRoutes);
  app.use(errorHandler);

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

describe("POST /wallet/link/initiate and /confirm", () => {
  const app = express();
  app.use(express.json());
  app.use("/wallet", walletRoutes);
  app.use(errorHandler);

  beforeEach(() => {
    mocks.identityDbQuery.mockReset();
    mocks.walletDbQuery.mockReset();
  });

  it("rejects an Ethereum address when linking Tron", async () => {
    mocks.identityDbQuery.mockResolvedValueOnce({
      rows: [{ verification_status: "pending" }]
    });

    const response = await request(app).post("/wallet/link/initiate").send({
      walletAddress: "0x22fe7e4bd4e3d8edbe16f63e36abae1cf55f425b",
      chain: "tron"
    });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/Tron T/);
    expect(mocks.walletDbQuery).not.toHaveBeenCalled();
  });

  it("confirms a Tron link only when the signature matches the T-address", async () => {
    const privateKey = "11".repeat(32);
    const walletAddress = TronWeb.address.fromPrivateKey(privateKey) as string;
    const nonce = "nonce-123";
    const message = [
      "FIUlink wallet verification",
      `Wallet: ${walletAddress}`,
      `Nonce: ${nonce}`,
      "Sign to confirm that this self-custody wallet is linked to your verified identity."
    ].join("\n");
    const signature = Trx.signMessageV2(message, privateKey);

    mocks.walletDbQuery.mockResolvedValueOnce({
      rows: [
        {
          id: "link-tron-1",
          user_id: "user-123",
          wallet_address: walletAddress,
          message_nonce: nonce,
          chain: "tron"
        }
      ]
    });
    mocks.identityDbQuery.mockResolvedValueOnce({
      rows: [{ verification_status: "pending" }]
    });
    mocks.walletDbQuery.mockResolvedValueOnce({ rows: [] });

    const response = await request(app).post("/wallet/link/confirm").send({
      walletAddress,
      signature,
      chain: "tron"
    });

    expect(response.status).toBe(200);
    expect(response.body.signatureVerified).toBe(true);
    expect(response.body.status).toBe("pending_verification");
  });

  it("rejects a Tron confirm with a forged signature", async () => {
    const walletAddress = "T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb";
    mocks.walletDbQuery.mockResolvedValueOnce({
      rows: [
        {
          id: "link-tron-2",
          user_id: "user-123",
          wallet_address: walletAddress,
          message_nonce: "nonce-456",
          chain: "tron"
        }
      ]
    });

    const response = await request(app).post("/wallet/link/confirm").send({
      walletAddress,
      signature: "ab".repeat(65),
      chain: "tron"
    });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/signature verification failed/i);
  });
});

