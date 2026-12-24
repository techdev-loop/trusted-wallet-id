/**
 * Mobile Tron WalletConnect without Reown AppKit.
 *
 * Isolated from EVM AppKit via `customStoragePrefix`. Restores only sessions
 * that contain a `tron:` account so an Ethereum WC session cannot be mistaken
 * for a Tron wallet.
 *
 * Trust / WalletConnect still document `tron:0x2b6653dc`. Canonical CAIP-2
 * (Aug 2026) is `tron:728126428`. Pair with both aliases and sign against the
 * chain ID the wallet actually approved. Required namespaces avoid the Trust
 * iOS hang that happens when Tron is optional-only.
 */

import { UniversalProvider } from "@walletconnect/universal-provider";
import { getWalletConnectAppUrl, getWalletConnectIconUrls } from "@/lib/walletconnect-app-url";
import {
  clearTronWalletConnectUri,
  publishTronWalletConnectUri,
} from "@/lib/tron-wc-pairing-uri";
import { getDashboardWalletReturnUrl } from "@/lib/dashboard-wallet-return-url";

/** WalletConnect / Trust documented Tron mainnet CAIP-2 (hex alias). */
export const TRON_WC_CHAIN_ID = "tron:0x2b6653dc" as const;
/** Canonical CAIP-2 Tron mainnet ID agreed August 2026. */
export const TRON_WC_CHAIN_ID_DECIMAL = "tron:728126428" as const;
export const TRON_WC_CHAIN_IDS = [TRON_WC_CHAIN_ID, TRON_WC_CHAIN_ID_DECIMAL] as const;
export const TRON_WC_STORAGE_PREFIX = "fiulink-tron";
const TRON_WC_METHODS = ["tron_signTransaction", "tron_signMessage"] as const;
const TRON_WC_PENDING_KEY = "fiulink:tron-wc-pending";
const TRON_ADDRESS_RE = /^T[1-9A-HJ-NP-Za-km-z]{33}$/;

export function isTronBase58Address(value: string | null | undefined): boolean {
  return Boolean(value && TRON_ADDRESS_RE.test(value.trim()));
}

export interface TronWalletConnectSessionHandle {
  address: string;
  signMessage: (message: string) => Promise<string>;
  signTransaction: (transaction: unknown) => Promise<unknown>;
  disconnect: () => Promise<void>;
  on: (event: string, listener: (...args: unknown[]) => void) => void;
  off: (event: string, listener: (...args: unknown[]) => void) => void;
}

type WcSessionLike = {
  topic?: string;
  namespaces?: Record<string, { accounts?: string[]; chains?: string[] }>;
  sessionProperties?: { tron_method_version?: string };
};

type UniversalProviderInstance = Awaited<ReturnType<typeof UniversalProvider.init>>;

let sharedProvider: UniversalProviderInstance | null = null;
let activeTronSession: WcSessionLike | null = null;
let activeTronChainId: string = TRON_WC_CHAIN_ID;
let inflightConnect: Promise<TronWalletConnectSessionHandle> | null = null;

function getProjectId(): string {
  const rawProjectId = (import.meta as { env?: Record<string, string | undefined> }).env
    ?.VITE_WALLETCONNECT_PROJECT_ID;
  const projectId = rawProjectId?.trim();
  if (!projectId) {
    throw new Error("WalletConnect project ID not configured. Set VITE_WALLETCONNECT_PROJECT_ID.");
  }
  return projectId;
}

function tronNamespaces(chains: readonly string[]) {
  return {
    tron: {
      chains: [...chains],
      methods: [...TRON_WC_METHODS],
      events: [] as string[],
    },
  };
}

function isTronMainnetChainRef(ref: string): boolean {
  const normalized = ref.trim().toLowerCase();
  return normalized === "0x2b6653dc" || normalized === "728126428";
}

/** Accept only Tron CAIP accounts (`tron:<chain>:T...`) or a bare T-address. */
export function extractTronAddressFromAccount(account: unknown): string | null {
  if (typeof account !== "string") return null;
  const trimmed = account.trim();
  if (!trimmed) return null;
  if (TRON_ADDRESS_RE.test(trimmed)) return trimmed;
  const parts = trimmed.split(":");
  if (parts[0] === "tron" && parts[2] && TRON_ADDRESS_RE.test(parts[2])) {
    return parts[2];
  }
  return null;
}

export function extractTronChainIdFromAccount(account: unknown): string | null {
  if (typeof account !== "string") return null;
  const parts = account.trim().split(":");
  if (parts[0] !== "tron" || !parts[1] || !isTronMainnetChainRef(parts[1])) return null;
  return `tron:${parts[1]}`;
}

export function extractTronAddressFromSession(session: WcSessionLike | null | undefined): string | null {
  if (!session) return null;
  const namespaces = session.namespaces ?? {};
  const tronAccounts = namespaces.tron?.accounts ?? [];
  const fallback = Object.values(namespaces).flatMap((ns) => ns.accounts ?? []);
  for (const account of [...tronAccounts, ...fallback]) {
    const address = extractTronAddressFromAccount(account);
    if (address) return address;
  }
  return null;
}

export function extractTronChainIdFromSession(session: WcSessionLike | null | undefined): string {
  if (!session) return TRON_WC_CHAIN_ID;
  const namespaces = session.namespaces ?? {};
  const tronAccounts = namespaces.tron?.accounts ?? [];
  const fallback = Object.values(namespaces).flatMap((ns) => ns.accounts ?? []);
  for (const account of [...tronAccounts, ...fallback]) {
    const chainId = extractTronChainIdFromAccount(account);
    if (chainId) return chainId;
  }
  const declared = [...(namespaces.tron?.chains ?? [])];
  for (const chainId of declared) {
    const ref = chainId.includes(":") ? chainId.split(":")[1] : chainId;
    if (ref && isTronMainnetChainRef(ref)) return chainId.startsWith("tron:") ? chainId : `tron:${ref}`;
  }
  return TRON_WC_CHAIN_ID;
}

function listProviderSessions(provider: UniversalProviderInstance): WcSessionLike[] {
  try {
    const all = provider.client?.session?.getAll?.() as WcSessionLike[] | undefined;
    if (Array.isArray(all) && all.length) return all;
  } catch {
    /* ignore */
  }
  return provider.session ? [provider.session as WcSessionLike] : [];
}

function bindActiveTronSession(provider: UniversalProviderInstance): {
  session: WcSessionLike;
  address: string;
  chainId: string;
} | null {
  const sessions = listProviderSessions(provider);
  for (const session of sessions) {
    const address = extractTronAddressFromSession(session);
    if (!address) continue;
    const chainId = extractTronChainIdFromSession(session);
    activeTronSession = session;
    activeTronChainId = chainId;
    try {
      provider.session = session as typeof provider.session;
    } catch {
      /* getter-only in some builds; topic is still used below */
    }
    return { session, address, chainId };
  }
  return null;
}

function currentSession(provider: UniversalProviderInstance): WcSessionLike | null {
  return activeTronSession ?? (provider.session as WcSessionLike | undefined) ?? null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function walletReturnUrl(): string {
  if (typeof window === "undefined") return getWalletConnectAppUrl();
  // Path-only return URL: wallets bounce back to /dashboard, while some reject query strings.
  return getDashboardWalletReturnUrl();
}

let sharedProviderReturnUrl = "";

async function getProvider(): Promise<UniversalProviderInstance> {
  const returnUrl = walletReturnUrl();
  if (sharedProvider && sharedProviderReturnUrl === returnUrl) return sharedProvider;
  const appUrl = getWalletConnectAppUrl();
  sharedProvider = await UniversalProvider.init({
    projectId: getProjectId(),
    customStoragePrefix: TRON_WC_STORAGE_PREFIX,
    metadata: {
      name: "FIU ID",
      description: "Web3 Identity Wallet Registry",
      url: appUrl || "https://www.fiulink.com",
      icons: getWalletConnectIconUrls().length
        ? getWalletConnectIconUrls()
        : ["https://www.fiulink.com/apple-touch-icon.png"],
      redirect: {
        universal: returnUrl || appUrl,
      },
    },
  });
  sharedProviderReturnUrl = returnUrl;
  bindActiveTronSession(sharedProvider);
  return sharedProvider;
}

function buildSessionHandle(
  provider: UniversalProviderInstance,
  address: string
): TronWalletConnectSessionHandle {
  return {
    address,
    on() {
      /* WC session handle is stored as the active adapter; event emitter is optional. */
    },
    off() {
      /* see on() */
    },
    async signMessage(message: string) {
      const session = currentSession(provider);
      if (!session?.topic) throw new Error("WalletConnect session not active");
      const result = (await provider.client.request({
        chainId: activeTronChainId,
        topic: session.topic,
        request: {
          method: "tron_signMessage",
          // WalletConnect Tron JSON-RPC expects the original message string.
          params: { address, message },
        },
      })) as { signature?: string } | string;
      if (typeof result === "string") return result;
      if (result?.signature) return result.signature;
      throw new Error("WalletConnect signMessage returned no signature");
    },
    async signTransaction(transaction: unknown) {
      const session = currentSession(provider);
      if (!session?.topic) throw new Error("WalletConnect session not active");
      const isV1 = session.sessionProperties?.tron_method_version === "v1";
      const result = await provider.client.request({
        chainId: activeTronChainId,
        topic: session.topic,
        request: {
          method: "tron_signTransaction",
          params: isV1
            ? { address, transaction }
            : { address, transaction: { transaction } },
        },
      });
      const wrapped = result as { result?: unknown };
      return wrapped?.result ?? result;
    },
    async disconnect() {
      try {
        const session = currentSession(provider);
        if (session?.topic && provider.client) {
          await provider.client.disconnect({
            topic: session.topic,
            reason: { code: 6000, message: "User disconnected" },
          });
        } else {
          await provider.disconnect();
        }
      } finally {
        activeTronSession = null;
        activeTronChainId = TRON_WC_CHAIN_ID;
        clearTronWcPending();
        clearTronWalletConnectUri();
      }
    },
  };
}

function pendingStorages(): Storage[] {
  if (typeof window === "undefined") return [];
  const storages: Storage[] = [];
  try {
    storages.push(window.localStorage);
  } catch {
    /* ignore */
  }
  try {
    storages.push(window.sessionStorage);
  } catch {
    /* ignore */
  }
  return storages;
}

export function markTronWcPending(): void {
  const payload = JSON.stringify({ ts: Date.now(), path: window.location.pathname });
  for (const storage of pendingStorages()) {
    try {
      storage.setItem(TRON_WC_PENDING_KEY, payload);
    } catch {
      /* ignore quota / private mode */
    }
  }
}

export function clearTronWcPending(): void {
  for (const storage of pendingStorages()) {
    try {
      storage.removeItem(TRON_WC_PENDING_KEY);
    } catch {
      /* ignore */
    }
  }
}

export function hasTronWcPending(): boolean {
  for (const storage of pendingStorages()) {
    try {
      const raw = storage.getItem(TRON_WC_PENDING_KEY);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as { ts?: number };
      if (!parsed?.ts) continue;
      if (Date.now() - parsed.ts < 15 * 60 * 1000) return true;
    } catch {
      /* ignore */
    }
  }
  return false;
}

export function hasPersistedTronWalletConnectSession(): boolean {
  if (hasTronWcPending()) return true;
  if (typeof window === "undefined") return false;
  const storages: Storage[] = [];
  try {
    storages.push(window.localStorage);
  } catch {
    /* ignore */
  }
  try {
    storages.push(window.sessionStorage);
  } catch {
    /* ignore */
  }
  for (const storage of storages) {
    try {
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (!key) continue;
        if (!key.includes(TRON_WC_STORAGE_PREFIX)) continue;
        if (!/session/i.test(key)) continue;
        const value = storage.getItem(key);
        if (!value) continue;
        try {
          const parsed = JSON.parse(value);
          if (Array.isArray(parsed) && parsed.length > 0) return true;
          if (parsed && typeof parsed === "object") return true;
        } catch {
          if (value.includes("tron:")) return true;
        }
      }
    } catch {
      /* ignore */
    }
  }
  return false;
}

export async function tryRestoreTronWalletConnectSession(options?: {
  attempts?: number;
  delayMs?: number;
}): Promise<TronWalletConnectSessionHandle | null> {
  const attempts = Math.max(1, options?.attempts ?? 1);
  const delayMs = options?.delayMs ?? 400;
  for (let i = 0; i < attempts; i++) {
    try {
      const provider = await getProvider();
      const bound = bindActiveTronSession(provider);
      if (bound) {
        clearTronWcPending();
        clearTronWalletConnectUri();
        return buildSessionHandle(provider, bound.address);
      }
    } catch {
      /* retry — session storage can lag after a mobile wallet return */
    }
    if (i < attempts - 1) await sleep(delayMs);
  }
  return null;
}

async function pollForTronSession(
  provider: UniversalProviderInstance,
  timeoutMs: number,
  isCancelled: () => boolean
): Promise<TronWalletConnectSessionHandle> {
  const started = Date.now();
  while (!isCancelled() && Date.now() - started < timeoutMs) {
    const bound = bindActiveTronSession(provider);
    if (bound) {
      clearTronWcPending();
      clearTronWalletConnectUri();
      return buildSessionHandle(provider, bound.address);
    }
    await sleep(500);
  }
  throw new Error("Adapter connect timeout");
}

export async function connectTronWalletConnectWithUri(options?: {
  timeoutMs?: number;
  forceFresh?: boolean;
}): Promise<TronWalletConnectSessionHandle> {
  if (inflightConnect) return inflightConnect;

  const run = (async () => {
    const timeoutMs = options?.timeoutMs ?? 180_000;
    const provider = await getProvider();
    const pending = hasTronWcPending();

    const existing = bindActiveTronSession(provider);
    if (existing && !(options?.forceFresh && !pending)) {
      clearTronWcPending();
      clearTronWalletConnectUri();
      return buildSessionHandle(provider, existing.address);
    }

    if (options?.forceFresh && existing && !pending) {
      try {
        await provider.client.disconnect({
          topic: existing.session.topic!,
          reason: { code: 6000, message: "User disconnected" },
        });
      } catch {
        /* continue pairing */
      }
      activeTronSession = null;
      activeTronChainId = TRON_WC_CHAIN_ID;
    }

    markTronWcPending();

    const configuredOnUri =
      typeof window !== "undefined"
        ? (window as unknown as { __tronWalletConnectOnUri?: (uri: string) => void })
            .__tronWalletConnectOnUri
        : undefined;

    const onUri = (uri: string) => {
      const published = publishTronWalletConnectUri(uri);
      if (!published) return;
      if (typeof configuredOnUri === "function") {
        configuredOnUri(published);
      }
      // Stay on this tab and let the WalletConnect QR overlay handle pairing.
    };

    provider.on("display_uri", onUri);

    let cancelled = false;
    let timeoutTimer: ReturnType<typeof setInterval> | null = null;
    const timeoutPromise = new Promise<never>((_, reject) => {
      let elapsed = 0;
      timeoutTimer = setInterval(() => {
        // Pause while the user is inside Trust / another app so approval time is not counted.
        if (typeof document !== "undefined" && document.hidden) return;
        elapsed += 1000;
        if (elapsed >= timeoutMs) {
          if (timeoutTimer) clearInterval(timeoutTimer);
          reject(new Error("Adapter connect timeout"));
        }
      }, 1000);
    });

    try {
      const requiredNamespaces = tronNamespaces([TRON_WC_CHAIN_ID]);
      const optionalNamespaces = tronNamespaces(TRON_WC_CHAIN_IDS);
      const connectPromise = provider
        .connect({
          namespaces: requiredNamespaces,
          optionalNamespaces,
        })
        .then((session) => {
          const address = extractTronAddressFromSession(session as WcSessionLike);
          if (!session || !address) {
            throw new Error("WalletConnect returned an empty Tron session");
          }
          activeTronSession = session as WcSessionLike;
          activeTronChainId = extractTronChainIdFromSession(session as WcSessionLike);
          clearTronWcPending();
          clearTronWalletConnectUri();
          return buildSessionHandle(provider, address);
        });

      const pollPromise = pollForTronSession(provider, timeoutMs, () => cancelled).catch((err) => {
        if (cancelled) return new Promise<TronWalletConnectSessionHandle>(() => undefined);
        throw err;
      });

      const handle = await Promise.race([
        connectPromise,
        pollPromise,
        timeoutPromise,
      ]);
      cancelled = true;
      return handle;
    } finally {
      cancelled = true;
      if (timeoutTimer) clearInterval(timeoutTimer);
      try {
        provider.off("display_uri", onUri);
      } catch {
        /* ignore */
      }
    }
  })();

  inflightConnect = run;
  try {
    return await run;
  } finally {
    if (inflightConnect === run) inflightConnect = null;
  }
}
