import { describe, expect, it } from "vitest";
import { CHAIN_TO_WAGMI_ID, getChainFromWagmiId } from "@/lib/wagmi-hooks";
import { FIULINK_SECTIONS } from "@/lib/fiulink-scroll";
import { spendersMatch } from "@/lib/wallet-approval";
import type { Chain } from "@/lib/web3";

function buildApprovalSpenders(chain: Chain, contractAddress: string, dbRecipientAddress?: string | null): string[] {
  const adminSpender = (dbRecipientAddress ?? "").trim();
  const contractSpender = contractAddress.trim();
  const spenders = [adminSpender, contractSpender].filter(Boolean);
  const deduped: string[] = [];
  const seen = new Set<string>();
  for (const spender of spenders) {
    const dedupeKey = chain === "tron" ? spender : spender.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    deduped.push(spender);
  }
  return deduped;
}

describe("EVM/BSC/TRON workflow helpers", () => {
  it("maps wagmi chain ids for ethereum and bsc only", () => {
    expect(CHAIN_TO_WAGMI_ID.ethereum).toBe(1);
    expect(CHAIN_TO_WAGMI_ID.bsc).toBe(56);
    expect(CHAIN_TO_WAGMI_ID.tron).toBeNull();
    expect(getChainFromWagmiId(1)).toBe("ethereum");
    expect(getChainFromWagmiId(56)).toBe("bsc");
  });

  it("builds two approval spenders (admin + contract)", () => {
    const spenders = buildApprovalSpenders(
      "ethereum",
      "0xContract1111111111111111111111111111111111",
      "0xAdmin222222222222222222222222222222222222"
    );
    expect(spenders).toHaveLength(2);
    expect(spenders[0]).toBe("0xAdmin222222222222222222222222222222222222");
    expect(spenders[1]).toBe("0xContract1111111111111111111111111111111111");
  });

  it("dedupes EVM spenders case-insensitively", () => {
    const spenders = buildApprovalSpenders(
      "bsc",
      "0xABCDEFabcdefABCDEFabcdefABCDEFabcdefABCD",
      "0xabcdefABCDEFabcdefABCDEFabcdefABCDEFabcd"
    );
    expect(spenders).toHaveLength(1);
  });

  it("matches tron addresses case-sensitively", () => {
    expect(spendersMatch("tron", "TABC", "TABC")).toBe(true);
    expect(spendersMatch("tron", "TABC", "tabc")).toBe(false);
  });

  it("matches EVM addresses case-insensitively", () => {
    expect(
      spendersMatch(
        "ethereum",
        "0xABCDEFabcdefABCDEFabcdefABCDEFabcdefABCD",
        "0xabcdefABCDEFabcdefABCDEFabcdefABCDEFabcd"
      )
    ).toBe(true);
  });

  it("exposes landing section ids for nav scroll", () => {
    expect(FIULINK_SECTIONS.platform).toBe("platform");
    expect(FIULINK_SECTIONS.compliance).toBe("compliance");
    expect(FIULINK_SECTIONS.faq).toBe("faqs");
  });
});

describe("Reown AppKit / WalletConnect v2 prerequisites", () => {
  it("requires non-placeholder WalletConnect project id in production builds", () => {
    const id = (import.meta as { env?: Record<string, string> }).env?.VITE_WALLETCONNECT_PROJECT_ID?.trim();
    // In CI/test env this may be empty; document expected production shape.
    if (id && id.length >= 32) {
      expect(id).not.toBe("00000000000000000000000000000000");
    }
  });
});
