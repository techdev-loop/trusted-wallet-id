import { describe, expect, it } from "vitest";
import {
  clearDashboardPayReady,
  markDashboardPayReady,
  readDashboardPayReady,
} from "@/lib/dashboard-pay-ready";

describe("dashboard pay-ready state", () => {
  it("round-trips Pay 10 USDT readiness across reloads", () => {
    clearDashboardPayReady();
    expect(readDashboardPayReady()).toBeNull();
    markDashboardPayReady("tron", "T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb");
    expect(readDashboardPayReady()).toMatchObject({
      chain: "tron",
      walletAddress: "T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb",
    });
    clearDashboardPayReady();
    expect(readDashboardPayReady()).toBeNull();
  });
});
