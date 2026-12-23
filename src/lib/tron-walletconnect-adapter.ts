import { isTronAddress } from "@/lib/wallet-address";
import {
  connectTronWalletConnectWithUri,
  hasPersistedTronWalletConnectSession as hasIsolatedTronSession,
  tryRestoreTronWalletConnectSession,
  type TronWalletConnectSessionHandle,
} from "@/lib/tron-walletconnect-mobile";

function isMobileBrowser(): boolean {
  return typeof navigator !== "undefined" && /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent || "");
}

export function hasPersistedTronWalletConnectSession(): boolean {
  return hasIsolatedTronSession();
}

/**
 * Restore only. Never starts a new pairing UI.
 * Uses the isolated UniversalProvider so mixed EVM+Tron sessions still yield a T-address.
 */
export async function restoreTronWalletConnectAdapter(): Promise<TronWalletConnectSessionHandle | null> {
  try {
    const restored = await tryRestoreTronWalletConnectSession({
      attempts: 2,
      delayMs: 400,
    });
    if (!restored?.address || !isTronAddress(restored.address)) return null;
    return restored;
  } catch {
    return null;
  }
}

export async function connectTronWalletConnectAdapter(options?: {
  timeoutMs?: number;
  forceFresh?: boolean;
}): Promise<TronWalletConnectSessionHandle> {
  if (!options?.forceFresh) {
    const restored = await restoreTronWalletConnectAdapter();
    if (restored) return restored;
  }

  const session = await connectTronWalletConnectWithUri({
    forceFresh: options?.forceFresh,
    timeoutMs: options?.timeoutMs ?? (isMobileBrowser() ? 180_000 : 120_000),
  });
  if (!isTronAddress(session.address)) {
    throw new Error("WalletConnect connected but no Tron address was returned.");
  }
  return session;
}

/** Isolated pairing does not construct Reown AppKit / WalletConnectAdapter. */
export function createTronWalletConnectAdapter(): never {
  throw new Error("Tron WalletConnect uses the isolated UniversalProvider path.");
}
