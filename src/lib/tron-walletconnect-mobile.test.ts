import { describe, expect, it } from "vitest";
import {
  clearTronWcPending,
  hasTronWcPending,
  markTronWcPending,
  TRON_WC_CHAIN_ID,
} from "@/lib/tron-walletconnect-mobile";

describe("tron-walletconnect-mobile helpers", () => {
  it("uses Tron mainnet CAIP-2 chain id", () => {
    expect(TRON_WC_CHAIN_ID).toBe("tron:0x2b6653dc");
  });

  it("tracks pending WC pairing in sessionStorage", () => {
    clearTronWcPending();
    expect(hasTronWcPending()).toBe(false);
    markTronWcPending();
    expect(hasTronWcPending()).toBe(true);
    clearTronWcPending();
    expect(hasTronWcPending()).toBe(false);
  });
});
