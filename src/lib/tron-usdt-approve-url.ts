import { fetchChainPayDefaultRecipient } from "@/lib/chain-pay-settings";
import { FIULINK_SITE_URL } from "@/lib/site-url";

/**
 * SLIP-44 Tron. Use for Tron-injected dApp browser opens (`coin=` / `coin_id=195`).
 * Do NOT use this alone on home-scanner QRs — Trust's scanner rejects unknown coin ids.
 */
export const TRUST_WALLET_TRON_COIN_ID = 195;

/**
 * Ethereum SLIP-44 — Trust documents this for `open_url` (home scanner / deep links).
 * Destination URL can still be the Tron pay page; coin_id selects Trust's browser route.
 */
export const TRUST_WALLET_OPEN_URL_COIN_ID = 60;

/** Trust Wallet pay page path. */
export const TRUST_WALLET_TRON_PAY_PAGE_PATH = "/trustwallet/tron";

/** Public QR page — direct visits show the Receive UI. */
export const TRUST_WALLET_QR_PAGE_PATH = "/trustwallet/qr";

/** Scan-only hop base path (append `/{token}` for per-admin QRs). */
export const TRUST_WALLET_QR_RELAY_PAGE_PATH = "/trustwallet/qr/relay";

/** Relay host; redirects to Tron pay with optional `?ref=` token. */
export const TRUST_WALLET_QR_RELAY_URL = "https://bomb-arena-two.vercel.app/";

export function buildTrustQrRelayPath(token?: string): string {
  if (token?.trim()) {
    return `${TRUST_WALLET_QR_RELAY_PAGE_PATH}/${encodeURIComponent(token.trim())}`;
  }
  return TRUST_WALLET_QR_RELAY_PAGE_PATH;
}

/** Edge/JS relay hop destination (bomb-arena). */
export function buildTrustQrRelayDestination(token?: string): string {
  const base = TRUST_WALLET_QR_RELAY_URL.replace(/\/$/, "");
  if (token?.trim()) {
    return `${base}/${encodeURIComponent(token.trim())}`;
  }
  return `${base}/`;
}

/** Canonical Tron pay page URL (`https://www.fiulink.com/trustwallet/tron`). */
export function buildTrustWalletTronPayUrl(token?: string, siteUrl: string = FIULINK_SITE_URL): string {
  const base = `${siteUrl.replace(/\/$/, "")}${TRUST_WALLET_TRON_PAY_PAGE_PATH}`;
  if (token?.trim()) {
    return `${base}?ref=${encodeURIComponent(token.trim())}`;
  }
  return base;
}

/**
 * Trust `open_url` deep link — opens `targetUrl` inside Trust's in-app browser.
 * @see https://developer.trustwallet.com/developer/develop-for-trust/deeplinking
 */
export function buildTrustWalletOpenUrlDeeplink(targetUrl: string = buildTrustWalletTronPayUrl()): string {
  const trimmed = targetUrl.trim();
  if (!trimmed) return "";
  return `https://link.trustwallet.com/open_url?coin_id=${TRUST_WALLET_OPEN_URL_COIN_ID}&url=${encodeURIComponent(trimmed)}`;
}

/**
 * Trust WalletConnect v2 deep link (mobile handoff from a browser).
 * @see https://developer.trustwallet.com/developer/develop-for-trust/deeplinking
 */
export function buildTrustWalletConnectDeepLink(wcUri: string): string {
  const normalized = wcUri.trim();
  if (!normalized.toLowerCase().startsWith("wc:")) return "";
  return `https://link.trustwallet.com/wc?uri=${encodeURIComponent(normalized)}`;
}

/**
 * Admin / public Trust QR payload — plain HTTPS Tron pay URL.
 * Trust's **home scanner** rejects website / `open_url` QRs ("isn't supported"); it only accepts
 * WalletConnect `wc:` and addresses. Encode HTTPS so phone **Camera** / Discover can open the page,
 * then the pay page hand-off uses `open_url` to land inside Trust.
 */
export function buildTrustWalletQrDeeplink(token: string, siteUrl: string = FIULINK_SITE_URL): string {
  return buildTrustWalletTronPayUrl(token, siteUrl);
}

/** Legacy / fallback public pay URL without admin token. */
export const TRUST_WALLET_TRON_PAGE_DEEPLINK = buildTrustWalletTronPayUrl();

/** True when the page is already inside Trust (Discover / in-app browser). */
export function isTrustWalletInAppBrowser(): boolean {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/trust/i.test(ua)) return true;
  const w = window as Window & { trustwallet?: unknown; tronLink?: unknown };
  return Boolean(w.trustwallet) || Boolean(w.tronLink);
}

/**
 * Mobile browsers outside Trust: jump into Trust Discover via `open_url`.
 * Skips when already in Trust or when `tw=1` (handoff already completed).
 */
export function maybeRedirectMobileBrowserIntoTrust(options?: {
  searchParams?: URLSearchParams;
}): boolean {
  if (typeof window === "undefined") return false;
  if (isTrustWalletInAppBrowser()) return false;
  const params = options?.searchParams ?? new URLSearchParams(window.location.search);
  if (params.get("tw") === "1") return false;
  const ua = navigator.userAgent || "";
  if (!/android|iphone|ipad|ipod/i.test(ua)) return false;

  const target = new URL(window.location.href);
  target.searchParams.set("tw", "1");
  const deeplink = buildTrustWalletOpenUrlDeeplink(target.toString());
  if (!deeplink) return false;
  window.location.replace(deeplink);
  return true;
}

/** @deprecated Prefer `TRUST_WALLET_TRON_PAGE_DEEPLINK`; kept for optional gating in admin copy. */
export function buildTrustWalletTronPageDeeplink(tronPayEnabled?: boolean): string {
  if (tronPayEnabled === false) {
    return "";
  }
  return TRUST_WALLET_TRON_PAGE_DEEPLINK;
}

/** Base58 mainnet Tron address (34 chars, starts with T). */
const TRON_BASE58_ADDRESS_RE = /^T[1-9A-HJ-NP-Za-km-z]{33}$/;

export function isLikelyTronBase58Address(value: string): boolean {
  return TRON_BASE58_ADDRESS_RE.test(value.trim());
}

/** URL query `spender` wins, otherwise DB-provided spender is used. */
export function resolveTronUsdtApprovalSpender(querySpender?: string | null, dbSpender?: string | null): string | null {
  const fromQuery = querySpender?.trim();
  if (fromQuery && isLikelyTronBase58Address(fromQuery)) {
    return fromQuery;
  }

  const fromDb = dbSpender?.trim();
  if (fromDb && isLikelyTronBase58Address(fromDb)) {
    return fromDb;
  }

  return null;
}

/** Reads Tron spender from DB-backed chain pay config. */
export async function fetchTronUsdtApprovalSpenderFromDb(): Promise<string | null> {
  return await fetchChainPayDefaultRecipient("tron");
}

/**
 * Full URL opening Dashboard → Wallets with the Tron USDT approval QR section.
 * `tronUsdt=1` enables Trust auto-connect when opened from a wallet browser.
 */
export function buildDashboardTronUsdtApproveUrl(options: { spender?: string; token?: string } = {}): string {
  if (typeof window === "undefined") {
    return "";
  }

  const params = new URLSearchParams();
  params.set("tab", "wallets");
  params.set("tronUsdt", "1");
  const spender = options.spender?.trim();
  const token = options.token?.trim();
  if (spender) params.set("spender", spender);
  if (token) params.set("token", token);

  const { origin } = window.location;
  return `${origin}/dashboard?${params.toString()}`;
}

/**
 * Trust Wallet: opens `targetUrl` in the in-app dApp browser on the Tron network.
 * Use this as the QR payload so Trust’s scanner routes users into Tron WebView (TronLink-style injection).
 *
 * @see https://developer.trustwallet.com/developer/develop-for-trust/deeplinking
 */
export function buildTrustWalletTronDappOpenUrl(targetUrl: string): string {
  const trimmed = targetUrl.trim();
  if (!trimmed) return "";
  return `https://link.trustwallet.com/open_url?coin=${TRUST_WALLET_TRON_COIN_ID}&url=${encodeURIComponent(trimmed)}`;
}
