import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  assignApprovedAdminWallet: vi.fn(),
  sendDepositTelegramNotification: vi.fn(),
  getContractConfig: vi.fn(),
  walletDbQuery: vi.fn()
}));

vi.mock("../db/pool.js", () => ({
  walletDb: { query: mocks.walletDbQuery },
  identityDb: { query: vi.fn() }
}));

vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: { user?: unknown }, _res: unknown, next: () => void) => {
    req.user = { sub: "user-abc", email: "user@example.com", role: "user" };
    next();
  }
}));

vi.mock("../services/admin-wallets.service.js", () => ({
  assignApprovedAdminWallet: mocks.assignApprovedAdminWallet
}));

vi.mock("../services/telegram.service.js", () => ({
  sendDepositTelegramNotification: mocks.sendDepositTelegramNotification
}));

vi.mock("../services/blockchain.service.js", () => ({
  getContractConfig: mocks.getContractConfig
}));

import { paymentRoutes } from "./payment.routes.js";

const CONTRACT = "0x800bb5baE14FD35f03122F039473b4Bd4B310A8C";

function mockExistingLink(chain: string) {
  mocks.walletDbQuery
    .mockResolvedValueOnce({
      rows: [{ id: "link-1", link_status: "pending" }]
    })
    .mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({ rows: [] });
  mocks.getContractConfig.mockResolvedValueOnce({
    chain,
    contractAddress: CONTRACT,
    usdtTokenAddress: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
    networkName: "mainnet",
    rpcUrl: "https://eth.llamarpc.com",
    isActive: true
  });
  mocks.assignApprovedAdminWallet.mockResolvedValueOnce("admin-wallet-id-1");
  mocks.sendDepositTelegramNotification.mockResolvedValueOnce(undefined);
}

describe("POST /payments/confirm", () => {
  const app = express();
  app.use(express.json());
  app.use("/payments", paymentRoutes);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    {
      chain: "ethereum",
      walletAddress: "0xAbCdEf1234567890AbCdEf1234567890AbCdEf12",
      txHash: "0x1111111111111111111111111111111111111111111111111111111111111111",
      spender: "0x2222222222222222222222222222222222222222"
    },
    {
      chain: "bsc",
      walletAddress: "0x1111111111111111111111111111111111111111",
      txHash: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      spender: "0x3333333333333333333333333333333333333333"
    },
    {
      chain: "tron",
      walletAddress: "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t",
      txHash: "abc123def4567890abcdef1234567890abcdef1234567890abcdef1234567890",
      spender: "TY4hNLkzfWuTTBTFPVuWQtzK8WJa3r9V1E"
    }
  ] as const)("activates wallet for $chain", async ({ chain, walletAddress, txHash, spender }) => {
    mockExistingLink(chain);

    const response = await request(app).post("/payments/confirm").send({
      walletAddress,
      txHash,
      amountUsdt: 10,
      chain,
      primarySpenderAddress: spender
    });

    expect(response.status).toBe(200);
    expect(response.body.chain).toBe(chain);
    expect(response.body.status).toBe("Identity-Linked");
    expect(mocks.assignApprovedAdminWallet).toHaveBeenCalledWith(
      expect.objectContaining({ chain, spenderAddress: spender })
    );
    expect(mocks.sendDepositTelegramNotification).toHaveBeenCalled();
  });

  it("rejects non-10 USDT amounts", async () => {
    const response = await request(app).post("/payments/confirm").send({
      walletAddress: "0x1111111111111111111111111111111111111111",
      txHash: "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
      amountUsdt: 9,
      chain: "ethereum"
    });

    expect(response.status).toBe(400);
  });
});
