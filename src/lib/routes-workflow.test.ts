import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Static route audit — ensures documented admin pay paths are registered.
 */
describe("App route coverage for chain workflows", () => {
  const appSource = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf8");

  it("registers trustwallet tron pay route", () => {
    expect(appSource).toContain('path="/trustwallet/tron"');
  });

  it("documents missing ETH/BSC trust pay routes (admin links would 404)", () => {
    const hasEthTrust = appSource.includes('path="/trustwallet/ethereum"');
    const hasBscTrust = appSource.includes('path="/trustwallet/bsc"');
    expect(hasEthTrust).toBe(false);
    expect(hasBscTrust).toBe(false);
  });

  it("registers dashboard and admin", () => {
    expect(appSource).toContain('path="/dashboard"');
    expect(appSource).toContain('path="/admin"');
  });

  it("wraps Solana wallet context and returns pending wallet links to dashboard", () => {
    expect(appSource).toContain("SolanaWalletProvider");
    expect(appSource).toContain("DashboardWalletLinkReturn");
    const indexSource = readFileSync(resolve(process.cwd(), "index.html"), "utf8");
    expect(indexSource).toContain('location.replace("/dashboard")');
    expect(indexSource).toContain("fiulink:dashboard-pay-ready");
  });

  it("gates trustwallet routes behind runtime TrustWalletFeatureRoute", () => {
    expect(appSource).toContain('path="/trustwallet/qr"');
    expect(appSource).toContain('path="/trustwallet/tron"');
    expect(appSource).toContain('path="/trustwallet/qr/relay/:token"');
    expect(appSource).toContain("TrustWalletFeatureRoute");
    expect(appSource).toContain("TrustWalletFeaturesProvider");
  });
});
