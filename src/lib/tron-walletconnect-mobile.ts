/**
 * Mobile Tron WalletConnect without Reown AppKit.
 *
 * Why this exists:
 * - `@tronweb3/walletconnect-tron` uses optionalNamespaces-only and may open a
 *   second createAppKit (conflicts with our EVM AppKit → `.chains` crash).
 * - Trust Wallet on iOS often hangs forever when Tron is optional-only.
 * - Trust `open_url` from Chrome frequently does NOT inject the Tron provider,
 *   so Discover deep-links are a dead end for connect-from-Chrome.
 *
 * This module pairs via UniversalProvider + requiredNamespaces and returns a
 * slim session handle compatible with `window.__tronSessionAdapter` signing.
 */

import { UniversalProvider } from "@walletconnect/universal-provider";
import { getWalletConnectAppUrl, getWalletConnectIconUrls } from "@/lib/walletconnect-app-url";
import {
  clearTronWalletConnectUri,
  publishTronWalletConnectUri,
} from "@/lib/tron-wc-pairing-uri";
import { buildTrustWalletConnectDeepLink } from "@/lib/tron-usdt-approve-url";

export const TRON_WC_CHAIN_ID = "tron:0x2b6653dc" as const;
const TRON_WC_METHODS = ["tron_signTransaction", "tron_signMessage"] as const;
const TRON_WC_PENDING_KEY = "fiulink:tron-wc-pending";

export interface TronWalletConnectSessionHandle {
  address: string;
  signMessage: (messageHex: string) => Promise<string>;
  signTransaction: (transaction: unknown) => Promise<unknown>;
  disconnect: () => Promise<void>;
}

type UniversalProviderInstance = Awaited<ReturnType<typeof UniversalProvider.init>>;

let sharedProvider: UniversalProviderInstance | null = null;

function getProjectId(): string {
  const rawProjectId = (import.meta as { env?: Record<string, string | undefined> }).env
    ?.VITE_WALLETCONNECT_PROJECT_ID;
  const projectId = rawProjectId?.trim();
  if (!projectId) {
    throw new Error("WalletConnect project ID not configured. Set VITE_WALLETCONNECT_PROJECT_ID.");
  }
  return projectId;
}

function tronNamespaces() {
  return {
    tron: {
      chains: [TRON_WC_CHAIN_ID],
      methods: [...TRON_WC_METHODS],
      events: [] as string[],
    },
  };
}

function extractAddressFromSession(session: {
  namespaces?: Record<string, { accounts?: string[] }>;
}): string {
  const accounts = Object.values(session.namespaces ?? {}).flatMap((ns) => ns.accounts ?? []);
  const account = accounts[0];
  if (!account) {
    throw new Error("WalletConnect Tron session has no accounts");
  }
  const address = account.split(":")[2];
  if (!address) {
    throw new Error(`Invalid WalletConnect Tron account: ${account}`);
  }
  return address;
}

async function getProvider(): Promise<UniversalProviderInstance> {
  if (sharedProvider) return sharedProvider;
  const appUrl = getWalletConnectAppUrl();
  const returnUrl = typeof window !== "undefined" ? window.location.href : appUrl;
  sharedProvider = await UniversalProvider.init({
    projectId: getProjectId(),
    metadata: {
      name: "FIU ID",
      description: "Web3 Identity Wallet Registry",
      url: appUrl || "https://www.fiulink.com",
      icons: getWalletConnectIconUrls().length
        ? getWalletConnectIconUrls()
        : ["https://www.fiulink.com/apple-touch-icon.png"],
      redirect: {
        // Origin-level universal redirect — full dashboard URLs confuse some wallets.
        universal: appUrl || returnUrl,
      },
    },
  });
  return sharedProvider;
}

function buildSessionHandle(
  provider: UniversalProviderInstance,
  address: string
): TronWalletConnectSessionHandle {
  return {
    address,
    async signMessage(messageHex: string) {
      const session = provider.session;
      if (!session) throw new Error("WalletConnect session not active");
      const result = (await provider.client.request({
        chainId: TRON_WC_CHAIN_ID,
        topic: session.topic,
        request: {
          method: "tron_signMessage",
          params: { address, message: messageHex },
        },
      })) as { signature?: string } | string;
      if (typeof result === "string") return result;
      if (result?.signature) return result.signature;
      throw new Error("WalletConnect signMessage returned no signature");
    },
    async signTransaction(transaction: unknown) {
      const session = provider.session;
      if (!session) throw new Error("WalletConnect session not active");
      const sessionProperties = session.sessionProperties as
        | { tron_method_version?: string }
        | undefined;
      const isV1 = sessionProperties?.tron_method_version === "v1";
      const result = await provider.client.request({
        chainId: TRON_WC_CHAIN_ID,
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
        await provider.disconnect();
      } finally {
        clearTronWcPending();
      }
    },
  };
}

export function markTronWcPending(): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(
      TRON_WC_PENDING_KEY,
      JSON.stringify({ ts: Date.now(), path: window.location.pathname })
    );
  } catch {
    /* ignore quota / private mode */
  }
}

export function clearTronWcPending(): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.removeItem(TRON_WC_PENDING_KEY);
  } catch {
    /* ignore */
  }
}

export function hasTronWcPending(): boolean {
  if (typeof sessionStorage === "undefined") return false;
  try {
    const raw = sessionStorage.getItem(TRON_WC_PENDING_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { ts?: number };
    if (!parsed?.ts) return false;
    // Expire after 15 minutes
    return Date.now() - parsed.ts < 15 * 60 * 1000;
  } catch {
    return false;
  }
}

/**
 * Try to hydrate an already-approved Tron WC session (e.g. after returning from Trust).
 */
export async function tryRestoreTronWalletConnectSession(): Promise<TronWalletConnectSessionHandle | null> {
  try {
    const provider = await getProvider();
    const session = provider.session;
    if (!session) return null;
    const address = extractAddressFromSession(session);
    clearTronWcPending();
    return buildSessionHandle(provider, address);
  } catch {
    return null;
  }
}

/**
 * Mobile/desktop pairing that never opens AppKit. Emits `onUri` (and publishes
 * the global QR bus). On mobile, also deep-links Trust when no custom redirect
 * is installed on `window.__tronWalletConnectOnUri`.
 */
export async function connectTronWalletConnectWithUri(options?: {
  timeoutMs?: number;
  /** When true, disconnect any existing session before pairing. */
  forceFresh?: boolean;
}): Promise<TronWalletConnectSessionHandle> {
  const timeoutMs = options?.timeoutMs ?? 180_000;
  const provider = await getProvider();

  if (options?.forceFresh && provider.session) {
    try {
      await provider.disconnect();
    } catch {
      /* continue */
    }
  } else if (provider.session) {
    try {
      const address = extractAddressFromSession(provider.session);
      clearTronWcPending();
      return buildSessionHandle(provider, address);
    } catch {
      /* fall through to fresh pairing */
    }
  }

  const isMobile =
    typeof navigator !== "undefined" &&
    /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent || "");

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
      return;
    }
    if (isMobile) {
      const deepLink = buildTrustWalletConnectDeepLink(published);
      if (deepLink) {
        try {
          window.location.assign(deepLink);
        } catch {
          /* QR overlay remains */
        }
      }
    }
  };

  provider.on("display_uri", onUri);

  const timeoutPromise = new Promise<never>((_, reject) => {
    let elapsed = 0;
    const tick = 1000;
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      elapsed += tick;
      if (elapsed >= timeoutMs) {
        clearInterval(timer);
        reject(new Error("Adapter connect timeout"));
      }
    }, tick);
  });

  try {
    const namespaces = tronNamespaces();
    const session = await Promise.race([
      provider.connect({
        // `namespaces` = required (fixes Trust iOS hang when Tron is optional-only)
        namespaces,
        optionalNamespaces: namespaces,
      }),
      timeoutPromise,
    ]);

    if (!session) {
      throw new Error("WalletConnect returned an empty Tron session");
    }
    const address = extractAddressFromSession(session);
    clearTronWcPending();
    return buildSessionHandle(provider, address);
  } finally {
    try {
      provider.off("display_uri", onUri);
    } catch {
      /* ignore */
    }
    clearTronWalletConnectUri();
  }
}
