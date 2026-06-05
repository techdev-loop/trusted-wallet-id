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

  it("gates /trustwallet/qr behind VITE_TRUSTWALLET_QR_ENABLED", () => {
    expect(appSource).toContain('path="/trustwallet/qr"');
    expect(appSource).toContain("TRUSTWALLET_QR_ENABLED");
  });

  it("gates /trustwallet/tron behind VITE_TRUSTWALLET_TRON_PAY_ENABLED", () => {
    expect(appSource).toContain('path="/trustwallet/tron"');
    expect(appSource).toContain("TRUSTWALLET_TRON_PAY_ENABLED");
  });
});
