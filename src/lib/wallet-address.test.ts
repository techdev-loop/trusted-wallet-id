import { describe, expect, it } from "vitest";
import {
  addressMatchesChain,
  assertAddressMatchesChain,
  isEvmAddress,
  isTronAddress,
} from "@/lib/wallet-address";

describe("wallet address guards", () => {
  it("accepts Tron T-addresses and rejects EVM addresses for tron", () => {
    expect(isTronAddress("T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb")).toBe(true);
    expect(isTronAddress("0x22fe7e4bd4e3d8edbe16f63e36abae1cf55f425b")).toBe(false);
    expect(addressMatchesChain("T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb", "tron")).toBe(true);
    expect(() =>
      assertAddressMatchesChain("0x22fe7e4bd4e3d8edbe16f63e36abae1cf55f425b", "tron")
    ).toThrow(/T\.\.\./);
  });

  it("accepts EVM addresses for ethereum and bsc", () => {
    expect(isEvmAddress("0x22fe7e4bd4e3d8edbe16f63e36abae1cf55f425b")).toBe(true);
    expect(addressMatchesChain("0x22fe7e4bd4e3d8edbe16f63e36abae1cf55f425b", "bsc")).toBe(true);
  });
});
