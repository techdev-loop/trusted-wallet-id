import { createPublicKey, verify } from "node:crypto";
import { PublicKey } from "@solana/web3.js";
import { verifyMessage } from "ethers";
import { Trx } from "tronweb";

const TRON_ADDRESS_RE = /^T[1-9A-HJ-NP-Za-km-z]{33}$/;
const EVM_ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const SOLANA_ADDRESS_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

export type WalletLinkChain = "ethereum" | "bsc" | "tron" | "solana";

export function normalizeWalletAddress(chain: WalletLinkChain, walletAddress: string): string {
  const trimmed = walletAddress.trim();
  if (chain === "tron" || chain === "solana") return trimmed;
  return trimmed.toLowerCase();
}

export function assertWalletAddressForChain(chain: WalletLinkChain, walletAddress: string): string {
  const trimmed = walletAddress.trim();
  if (chain === "tron") {
    if (!TRON_ADDRESS_RE.test(trimmed)) {
      throw new Error("Wallet address must be a Tron T... address");
    }
    return trimmed;
  }
  if (chain === "solana") {
    if (!SOLANA_ADDRESS_RE.test(trimmed)) {
      throw new Error("Wallet address must be a Solana base58 address");
    }
    try {
      return new PublicKey(trimmed).toBase58();
    } catch {
      throw new Error("Wallet address must be a Solana base58 address");
    }
  }
  if (!EVM_ADDRESS_RE.test(trimmed)) {
    throw new Error("Wallet address must be an Ethereum/BSC 0x address");
  }
  return trimmed.toLowerCase();
}

function normalizeTronSignature(signature: string): string {
  return signature.trim().replace(/^0x/i, "");
}

function recoverTronAddress(message: string, signature: string): string | null {
  try {
    return Trx.verifyMessageV2(message, normalizeTronSignature(signature));
  } catch {
    return null;
  }
}

export function verifyTronWalletSignature(
  message: string,
  signature: string,
  expectedAddress: string
): boolean {
  const candidates = [message, Buffer.from(message, "utf8").toString("hex")];
  for (const candidate of candidates) {
    const recovered = recoverTronAddress(candidate, signature);
    if (recovered && recovered === expectedAddress) return true;
  }

  const messageHex = Buffer.from(message, "utf8").toString("hex");
  try {
    return Trx.verifySignature(
      messageHex,
      expectedAddress,
      normalizeTronSignature(signature),
      true
    );
  } catch {
    return false;
  }
}

function decodeSolanaSignature(signature: string): Buffer | null {
  const trimmed = signature.trim();
  if (/^[0-9a-fA-F]+$/.test(trimmed) && trimmed.length === 128) {
    return Buffer.from(trimmed, "hex");
  }
  try {
    const decoded = Buffer.from(trimmed, "base64");
    if (decoded.length === 64) return decoded;
  } catch {
    /* try next encoding */
  }
  return null;
}

export function verifySolanaWalletSignature(
  message: string,
  signature: string,
  expectedAddress: string
): boolean {
  const signatureBytes = decodeSolanaSignature(signature);
  if (!signatureBytes) return false;
  try {
    const publicKeyBytes = new PublicKey(expectedAddress).toBytes();
    const key = createPublicKey({
      key: Buffer.concat([ED25519_SPKI_PREFIX, Buffer.from(publicKeyBytes)]),
      format: "der",
      type: "spki"
    });
    return verify(null, Buffer.from(message, "utf8"), key, signatureBytes);
  } catch {
    return false;
  }
}

export function verifyEvmWalletSignature(
  message: string,
  signature: string,
  expectedAddress: string
): boolean {
  try {
    return verifyMessage(message, signature).toLowerCase() === expectedAddress.toLowerCase();
  } catch {
    return false;
  }
}

export function verifyWalletLinkSignature(options: {
  chain: WalletLinkChain;
  message: string;
  signature: string;
  walletAddress: string;
}): boolean {
  if (options.chain === "tron") {
    return verifyTronWalletSignature(options.message, options.signature, options.walletAddress);
  }
  if (options.chain === "solana") {
    return verifySolanaWalletSignature(options.message, options.signature, options.walletAddress);
  }
  return verifyEvmWalletSignature(options.message, options.signature, options.walletAddress);
}
