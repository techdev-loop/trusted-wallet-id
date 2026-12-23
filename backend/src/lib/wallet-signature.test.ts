import { describe, expect, it } from "vitest";
import { Wallet } from "ethers";
import { TronWeb, Trx } from "tronweb";
import {
  assertWalletAddressForChain,
  verifyEvmWalletSignature,
  verifyTronWalletSignature
} from "./wallet-signature.js";

describe("wallet address and signature verification", () => {
  it("rejects an EVM address for Tron linking", () => {
    expect(() =>
      assertWalletAddressForChain("tron", "0x22fe7e4bd4e3d8edbe16f63e36abae1cf55f425b")
    ).toThrow(/Tron T/);
  });

  it("verifies a Tron signMessageV2 signature", () => {
    const privateKey = "11".repeat(32);
    const address = TronWeb.address.fromPrivateKey(privateKey);
    const message = "FIUlink wallet verification";
    const signature = Trx.signMessageV2(message, privateKey);
    expect(verifyTronWalletSignature(message, signature, address)).toBe(true);
    expect(verifyTronWalletSignature(message, signature, "T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb")).toBe(
      false
    );
  });

  it("verifies an EVM personal_sign signature", async () => {
    const wallet = new Wallet(`0x${"22".repeat(32)}`);
    const message = "FIUlink wallet verification";
    const signature = await wallet.signMessage(message);
    expect(verifyEvmWalletSignature(message, signature, wallet.address)).toBe(true);
  });
});
