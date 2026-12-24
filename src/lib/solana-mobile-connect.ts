const SOLANA_MOBILE_SESSION_KEY = "fiulink:solana-mobile-session";
const SOLANA_MOBILE_ADDRESS_KEY = "fiulink:solana-mobile-address";
const SESSION_TTL_MS = 15 * 60 * 1000;

export type SolanaMobileWalletId = "phantom" | "solflare";

interface SolanaMobileSession {
  sessionId: string;
  walletId: SolanaMobileWalletId;
  ts: number;
}

function storage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isMobileBrowser(): boolean {
  return typeof navigator !== "undefined" && /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent || "");
}

export function hasInjectedSolanaWallet(walletId?: string): boolean {
  if (typeof window === "undefined") return false;
  const win = window as unknown as {
    phantom?: { solana?: unknown };
    solflare?: unknown;
    solana?: unknown;
  };
  if (walletId === "solflare") return Boolean(win.solflare);
  if (walletId === "phantom") return Boolean(win.phantom?.solana);
  return Boolean(win.phantom?.solana || win.solflare || win.solana);
}

export function shouldUseSolanaMobileDeepLink(walletId?: string): boolean {
  return isMobileBrowser() && !hasInjectedSolanaWallet(walletId);
}

function readSession(): SolanaMobileSession | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(SOLANA_MOBILE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SolanaMobileSession;
    if (!parsed?.sessionId || !parsed?.ts || Date.now() - parsed.ts > SESSION_TTL_MS) {
      store.removeItem(SOLANA_MOBILE_SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function readSolanaMobileAddress(): string | null {
  const store = storage();
  if (!store) return null;
  try {
    const value = store.getItem(SOLANA_MOBILE_ADDRESS_KEY);
    return value?.trim() || null;
  } catch {
    return null;
  }
}

export function clearSolanaMobileConnect(): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(SOLANA_MOBILE_SESSION_KEY);
    store.removeItem(SOLANA_MOBILE_ADDRESS_KEY);
  } catch {
    /* ignore */
  }
}

function dashboardRedirectUrl(sessionId: string): string {
  return `${window.location.origin}/dashboard?solana_connect=${encodeURIComponent(sessionId)}`;
}

/**
 * Phantom/Solflare mobile connect returns to `/dashboard` with the public key.
 * Session is stored in localStorage so a new tab or app switch can finish the link.
 */
export function consumeSolanaMobileConnectCallback(): string | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const sessionId = params.get("solana_connect") || params.get("phantom_connect");
  if (!sessionId) return readSolanaMobileAddress();

  const stored = readSession();
  const error = params.get("errorCode") || params.get("phantom_error") || params.get("error");
  const publicKey =
    params.get("phantom_public_key") ||
    params.get("public_key") ||
    params.get("solflare_public_key") ||
    params.get("address");

  const clean = window.location.pathname || "/dashboard";
  window.history.replaceState({}, "", clean);

  if (error) {
    clearSolanaMobileConnect();
    throw new Error(decodeURIComponent(error));
  }
  if (!stored || stored.sessionId !== sessionId) {
    return readSolanaMobileAddress();
  }
  if (!publicKey) {
    return readSolanaMobileAddress();
  }

  const address = decodeURIComponent(publicKey);
  const store = storage();
  try {
    store?.setItem(SOLANA_MOBILE_ADDRESS_KEY, address);
  } catch {
    /* ignore */
  }
  return address;
}

export function startSolanaMobileConnect(walletId?: string): never {
  const resolved: SolanaMobileWalletId = walletId === "solflare" ? "solflare" : "phantom";
  const sessionId = `solana_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
  const store = storage();
  try {
    store?.setItem(
      SOLANA_MOBILE_SESSION_KEY,
      JSON.stringify({ sessionId, walletId: resolved, ts: Date.now() } satisfies SolanaMobileSession)
    );
  } catch {
    /* ignore */
  }

  const appUrl = encodeURIComponent(window.location.origin);
  const redirectLink = encodeURIComponent(dashboardRedirectUrl(sessionId));
  const deepLink =
    resolved === "solflare"
      ? `https://solflare.com/ul/v1/connect?app_url=${appUrl}&redirect_link=${redirectLink}`
      : `https://phantom.app/ul/v1/connect?app_url=${appUrl}&redirect_link=${redirectLink}`;

  window.location.href = deepLink;
  throw new Error("Opened your wallet. Approve Solana access, then return to this dashboard.");
}
