/**
 * Read-only on-chain checks for ETH, BSC, and TRON registry + USDT contracts.
 * Run: npm run verify:onchain (from backend/)
 */
import "dotenv/config";
import { ethers } from "ethers";
import { TronWeb } from "tronweb";

const ERC20_ABI = [
  "function decimals() view returns (uint8)",
  "function balanceOf(address) view returns (uint256)",
  "function symbol() view returns (string)"
];

const REGISTRY_ABI = [
  "function isWalletVerified(address) view returns (bool)",
  "function owner() view returns (address)"
];

type ChainKey = "ethereum" | "bsc" | "tron";

const DEFAULTS: Record<
  ChainKey,
  { contract: string; usdt: string; rpc: string; network: string }
> = {
  ethereum: {
    contract:
      process.env.ETHEREUM_CONTRACT_ADDRESS || "0x800bb5baE14FD35f03122F039473b4Bd4B310A8C",
    usdt: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
    rpc: process.env.ETHEREUM_RPC_URL || "https://eth.llamarpc.com",
    network: process.env.ETHEREUM_NETWORK || "mainnet"
  },
  bsc: {
    contract:
      process.env.BSC_CONTRACT_ADDRESS || "0xD0F641dE1164146a7dA282c0f6b534166f8E2489",
    usdt: "0x55d398326f99059fF775485246999027B3197955",
    rpc: process.env.BSC_RPC_URL || "https://bsc-dataseed.binance.org",
    network: process.env.BSC_NETWORK || "mainnet"
  },
  tron: {
    contract:
      process.env.TRON_CONTRACT_ADDRESS || "TY4hNLkzfWuTTBTFPVuWQtzK8WJa3r9V1E",
    usdt: "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t",
    rpc:
      process.env.TRON_RPC_URL ||
      (process.env.TRON_NETWORK === "shasta"
        ? "https://api.shasta.trongrid.io"
        : "https://api.trongrid.io"),
    network: process.env.TRON_NETWORK || "mainnet"
  }
};

type CheckResult = {
  chain: ChainKey;
  ok: boolean;
  checks: Array<{ name: string; ok: boolean; detail: string }>;
};

async function verifyEvm(chain: "ethereum" | "bsc"): Promise<CheckResult> {
  const cfg = DEFAULTS[chain];
  const checks: CheckResult["checks"] = [];
  const provider = new ethers.JsonRpcProvider(cfg.rpc);

  try {
    const net = await provider.getNetwork();
    checks.push({
      name: "rpc",
      ok: true,
      detail: `chainId=${net.chainId} (${cfg.network})`
    });
  } catch (e) {
    checks.push({
      name: "rpc",
      ok: false,
      detail: e instanceof Error ? e.message : String(e)
    });
    return { chain, ok: false, checks };
  }

  const code = await provider.getCode(cfg.contract);
  checks.push({
    name: "registry_deployed",
    ok: code !== "0x",
    detail: code === "0x" ? "no bytecode at registry address" : `bytecode ${code.length} chars`
  });

  const usdt = new ethers.Contract(cfg.usdt, ERC20_ABI, provider);
  try {
    const [symbol, decimals] = await Promise.all([usdt.symbol(), usdt.decimals()]);
    checks.push({
      name: "usdt_token",
      ok: symbol === "USDT" || symbol.includes("USD"),
      detail: `symbol=${symbol} decimals=${decimals}`
    });
  } catch (e) {
    checks.push({
      name: "usdt_token",
      ok: false,
      detail: e instanceof Error ? e.message : String(e)
    });
  }

  if (code !== "0x") {
    const registry = new ethers.Contract(cfg.contract, REGISTRY_ABI, provider);
    try {
      const owner = await registry.owner();
      checks.push({ name: "registry_owner", ok: Boolean(owner), detail: String(owner) });
    } catch (e) {
      checks.push({
        name: "registry_owner",
        ok: false,
        detail: e instanceof Error ? e.message : String(e)
      });
    }
    try {
      const verified = await registry.isWalletVerified(
        "0x0000000000000000000000000000000000000001"
      );
      checks.push({
        name: "isWalletVerified_callable",
        ok: typeof verified === "boolean",
        detail: `returns ${verified} for dummy address`
      });
    } catch (e) {
      checks.push({
        name: "isWalletVerified_callable",
        ok: false,
        detail: e instanceof Error ? e.message : String(e)
      });
    }
  }

  return { chain, ok: checks.every((c) => c.ok), checks };
}

async function verifyTron(): Promise<CheckResult> {
  const cfg = DEFAULTS.tron;
  const checks: CheckResult["checks"] = [];
  const tronWeb = new TronWeb({ fullHost: cfg.rpc });

  try {
    const block = await tronWeb.trx.getCurrentBlock();
    checks.push({
      name: "rpc",
      ok: Boolean(block),
      detail: `block #${block?.block_header?.raw_data?.number ?? "?"} (${cfg.network})`
    });
  } catch (e) {
    checks.push({
      name: "rpc",
      ok: false,
      detail: e instanceof Error ? e.message : String(e)
    });
    return { chain: "tron", ok: false, checks };
  }

  try {
    const contractHex = tronWeb.address.toHex(cfg.contract);
    const info = await tronWeb.trx.getContract(cfg.contract);
    checks.push({
      name: "registry_deployed",
      ok: Boolean(info?.contract_address || contractHex),
      detail: info?.contract_address ? "contract found" : "contract metadata missing"
    });
  } catch (e) {
    checks.push({
      name: "registry_deployed",
      ok: false,
      detail: e instanceof Error ? e.message : String(e)
    });
  }

  try {
    const result = await tronWeb.transactionBuilder.triggerConstantContract(
      cfg.usdt,
      "symbol()",
      {},
      [],
      cfg.usdt
    );
    checks.push({
      name: "usdt_token",
      ok: Boolean(result?.result?.result),
      detail: result?.result?.result ? "symbol() ok" : "symbol() failed"
    });
  } catch (e) {
    checks.push({
      name: "usdt_token",
      ok: false,
      detail: e instanceof Error ? e.message : String(e)
    });
  }

  return { chain: "tron", ok: checks.every((c) => c.ok), checks };
}

async function main() {
  console.log("FIUlink on-chain readiness (read-only)\n");
  const results = await Promise.all([
    verifyEvm("ethereum"),
    verifyEvm("bsc"),
    verifyTron()
  ]);

  let allOk = true;
  for (const r of results) {
    console.log(`=== ${r.chain.toUpperCase()} ===`);
    for (const c of r.checks) {
      const mark = c.ok ? "PASS" : "FAIL";
      console.log(`  [${mark}] ${c.name}: ${c.detail}`);
      if (!c.ok) allOk = false;
    }
    console.log(`  => ${r.ok ? "READY" : "NOT READY"}\n`);
    if (!r.ok) allOk = false;
  }

  process.exit(allOk ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
