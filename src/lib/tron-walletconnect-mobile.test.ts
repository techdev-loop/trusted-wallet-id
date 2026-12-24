import { describe, expect, it } from "vitest";
import {
  clearTronWcPending,
  extractTronAddressFromAccount,
  extractTronAddressFromSession,
  extractTronChainIdFromAccount,
  extractTronChainIdFromSession,
  hasTronWcPending,
  markTronWcPending,
  TRON_WC_CHAIN_ID,
  TRON_WC_CHAIN_ID_DECIMAL,
  TRON_WC_CHAIN_IDS,
  TRON_WC_STORAGE_PREFIX,
} from "@/lib/tron-walletconnect-mobile";

describe("tron-walletconnect-mobile helpers", () => {
  it("uses Tron mainnet CAIP-2 chain id aliases and isolated storage prefix", () => {
    expect(TRON_WC_CHAIN_ID).toBe("tron:0x2b6653dc");
    expect(TRON_WC_CHAIN_ID_DECIMAL).toBe("tron:728126428");
    expect(TRON_WC_CHAIN_IDS).toEqual(["tron:0x2b6653dc", "tron:728126428"]);
    expect(TRON_WC_STORAGE_PREFIX).toBe("fiulink-tron");
  });

  it("tracks pending WC pairing in localStorage so mobile returns survive a new tab", () => {
    clearTronWcPending();
    expect(hasTronWcPending()).toBe(false);
    markTronWcPending();
    expect(hasTronWcPending()).toBe(true);
    expect(window.localStorage.getItem("fiulink:tron-wc-pending")).toBeTruthy();
    window.sessionStorage.removeItem("fiulink:tron-wc-pending");
    expect(hasTronWcPending()).toBe(true);
    clearTronWcPending();
    expect(hasTronWcPending()).toBe(false);
  });

  it("extracts Tron addresses and rejects EVM accounts", () => {
    expect(
      extractTronAddressFromAccount("tron:0x2b6653dc:T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb")
    ).toBe("T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb");
    expect(
      extractTronAddressFromAccount("tron:728126428:T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb")
    ).toBe("T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb");
    expect(extractTronAddressFromAccount("eip155:1:0xabc")).toBeNull();
    expect(extractTronAddressFromAccount("0xabc")).toBeNull();
  });

  it("reads both hex and decimal Tron mainnet chain IDs from a session", () => {
    expect(extractTronChainIdFromAccount("tron:0x2b6653dc:T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb")).toBe(
      "tron:0x2b6653dc"
    );
    expect(extractTronChainIdFromAccount("tron:728126428:T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb")).toBe(
      "tron:728126428"
    );
    expect(
      extractTronChainIdFromSession({
        namespaces: {
          tron: { accounts: ["tron:728126428:T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb"] },
        },
      })
    ).toBe("tron:728126428");
  });

  it("does not treat an EVM WC session as a Tron session", () => {
    expect(
      extractTronAddressFromSession({
        namespaces: {
          eip155: { accounts: ["eip155:1:0x1234567890123456789012345678901234567890"] },
        },
      })
    ).toBeNull();
    expect(
      extractTronAddressFromSession({
        namespaces: {
          tron: { accounts: ["tron:0x2b6653dc:T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb"] },
        },
      })
    ).toBe("T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb");
  });

  it("prefers the Tron T-address from a mixed EVM+Tron session", () => {
    expect(
      extractTronAddressFromSession({
        namespaces: {
          eip155: { accounts: ["eip155:1:0x22fe7e4bd4e3d8edbe16f63e36abae1cf55f425b"] },
          tron: { accounts: ["tron:0x2b6653dc:T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb"] },
        },
      })
    ).toBe("T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb");
  });
});
