import { describe, expect, it } from "vitest";
import { normalizeWalletConnectPairingUri } from "@/lib/tron-wc-pairing-uri";

describe("normalizeWalletConnectPairingUri", () => {
  it("accepts wc: pairing URIs", () => {
    const uri = "wc:abc123@2?relay-protocol=irn&symKey=deadbeef";
    expect(normalizeWalletConnectPairingUri(uri)).toBe(uri);
  });

  it("rejects empty and non-wc payloads", () => {
    expect(normalizeWalletConnectPairingUri("")).toBeNull();
    expect(normalizeWalletConnectPairingUri("https://link.trustwallet.com/wc")).toBeNull();
    expect(normalizeWalletConnectPairingUri(null)).toBeNull();
  });
});
