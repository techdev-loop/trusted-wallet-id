const TRON_ADDRESS_RE = /^T[1-9A-HJ-NP-Za-km-z]{33}$/;
const EVM_ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const SOLANA_ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export type WalletChain = "ethereum" | "bsc" | "tron" | "solana";

export function isTronAddress(value: string | null | undefined): boolean {
  return Boolean(value && TRON_ADDRESS_RE.test(value.trim()));
}

export function isEvmAddress(value: string | null | undefined): boolean {
  return Boolean(value && EVM_ADDRESS_RE.test(value.trim()));
}

export function isSolanaAddress(value: string | null | undefined): boolean {
  return Boolean(value && SOLANA_ADDRESS_RE.test(value.trim()));
}

export function addressMatchesChain(address: string, chain: WalletChain): boolean {
  const trimmed = address.trim();
  if (chain === "tron") return isTronAddress(trimmed);
  if (chain === "solana") return isSolanaAddress(trimmed);
  return isEvmAddress(trimmed);
}

export function assertAddressMatchesChain(address: string, chain: WalletChain): string {
  const trimmed = address.trim();
  if (addressMatchesChain(trimmed, chain)) return trimmed;
  if (chain === "tron") {
    throw new Error("Connect a Tron wallet that returns a T... address, then try again.");
  }
  if (chain === "solana") {
    throw new Error("Connect a Solana wallet and try again.");
  }
  throw new Error("Connect an Ethereum/BSC wallet that returns a 0x address, then try again.");
}
