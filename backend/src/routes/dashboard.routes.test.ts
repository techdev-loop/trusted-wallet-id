import express from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  sendDashboardWalletEventTelegramNotification: vi.fn(),
  identityDbQuery: vi.fn(),
  walletDbQuery: vi.fn(),
  isWalletVerified: vi.fn()
}));

vi.mock("../services/telegram.service.js", () => ({
  sendDashboardWalletEventTelegramNotification: mocks.sendDashboardWalletEventTelegramNotification
}));

vi.mock("../db/pool.js", () => ({
  identityDb: { query: mocks.identityDbQuery },
  walletDb: { query: mocks.walletDbQuery }
}));

vi.mock("../services/blockchain.service.js", () => ({
  isWalletVerified: mocks.isWalletVerified
}));

vi.mock("../middleware/auth.js", () => ({
  requireAuth: (req: { user?: unknown }, _res: unknown, next: () => void) => {
    req.user = {
      sub: "user-123",
      email: "user@example.com",
      role: "user"
    };
    next();
  }
}));

import { dashboardRoutes } from "./dashboard.routes.js";

let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("POST /dashboard/events/notify", () => {
  const app = express();
  app.use(express.json());
  app.use("/dashboard", dashboardRoutes);

  beforeEach(() => {
    mocks.sendDashboardWalletEventTelegramNotification.mockReset();
  });

  it("returns sent and dispatches telegram event for payment_completed", async () => {
    const response = await request(app).post("/dashboard/events/notify").send({
      event: "payment_completed",
      chain: "tron",
      walletAddress: "TYT6ty8mhUyq7w2GbTWT1LSqWaWTs3j4aa",
      txHash: "34af7a680f9dcd83a0c347b5325e9a0d1f8fef3bd2a4bf1b6f87f1d2c3e9b4c1",
      amountUsdt: 10
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "sent" });
    expect(mocks.sendDashboardWalletEventTelegramNotification).toHaveBeenCalledTimes(1);
    expect(mocks.sendDashboardWalletEventTelegramNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-123",
        event: "payment_completed",
        chain: "tron",
        amountUsdt: 10
      })
    );
  });

  it("still returns sent when telegram notification fails", async () => {
    mocks.sendDashboardWalletEventTelegramNotification.mockRejectedValueOnce(
      new Error("Telegram unavailable")
    );

    const response = await request(app).post("/dashboard/events/notify").send({
      event: "wallet_flow_failed",
      chain: "ethereum",
      walletAddress: "0x1111111111111111111111111111111111111111",
      errorMessage: "Wallet signature rejected"
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "sent" });
    expect(mocks.sendDashboardWalletEventTelegramNotification).toHaveBeenCalledTimes(1);
  });

  it("returns 400 for invalid payload", async () => {
    const response = await request(app).post("/dashboard/events/notify").send({
      event: "payment_completed",
      chain: "tron"
    });

    expect(response.status).toBe(400);
    expect(mocks.sendDashboardWalletEventTelegramNotification).not.toHaveBeenCalled();
  });
});

afterEach(() => {
  consoleErrorSpy.mockRestore();
});
