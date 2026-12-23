import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("isolated Tron WalletConnect adapter", () => {
  const adapterSource = readFileSync(
    resolve(process.cwd(), "src/lib/tron-walletconnect-adapter.ts"),
    "utf8"
  );
  const providerSource = readFileSync(
    resolve(process.cwd(), "src/lib/tronwallet-adapter.tsx"),
    "utf8"
  );

  it("does not construct WalletConnectAdapter or Reown AppKit", () => {
    expect(adapterSource).not.toMatch(/from ["']@tronweb3\/tronwallet-adapter-walletconnect["']/);
    expect(adapterSource).not.toMatch(/new WalletConnectAdapter/);
    expect(adapterSource).toContain("connectTronWalletConnectWithUri");
    expect(adapterSource).toContain("tryRestoreTronWalletConnectSession");
    expect(adapterSource).toContain("Never starts a new pairing UI");
  });

  it("keeps Trust pairing on the isolated UniversalProvider path", () => {
    expect(providerSource).not.toContain("@tronweb3/tronwallet-adapter-walletconnect");
    expect(providerSource).toContain("TronWalletConnectSessionHandle");
    expect(providerSource).toContain("isolated Tron WalletConnect");
  });
});
