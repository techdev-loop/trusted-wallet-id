import { apiRequest } from "@/lib/api";

export type ChainPayChain = "tron" | "ethereum" | "bsc";

const EVM_ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const TRON_ADDRESS_RE = /^T[1-9A-HJ-NP-Za-km-z]{33}$/;

function isValidChainRecipient(chain: ChainPayChain, value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (chain === "tron") {
    return TRON_ADDRESS_RE.test(trimmed);
  }
  return EVM_ADDRESS_RE.test(trimmed);
}

export async function fetchChainPayDefaultRecipient(chain: ChainPayChain): Promise<string | null> {
  try {
    const response = await apiRequest<{ defaultRecipientAddress?: string }>(`/chain-pay/${chain}/config`, {
      auth: false
    });
    const value = response.defaultRecipientAddress?.trim() ?? "";
    return isValidChainRecipient(chain, value) ? value : null;
  } catch {
    return null;
  }
}
