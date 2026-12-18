import { fetchChainPayDefaultRecipient } from "@/lib/chain-pay-settings";
import { FIULINK_SITE_URL } from "@/lib/site-url";

/**
 * SLIP-44 Tron. Use for Tron-injected dApp browser opens (`coin=` / `coin_id=195`).
 * Do NOT use this alone on home-scanner QRs — Trust's scanner rejects unknown coin ids.
 */
export const TRUST_WALLET_TRON_COIN_ID = 195;

/**
 * @deprecated Trust home scanner no longer accepts `open_url` (shows "isn't supported").
 * Prefer WalletConnect v2 `wc:` pairing QRs + HTTPS pay page for Discover.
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
 * @deprecated Trust home scanner rejects `open_url` after recent app updates.
 * Kept for Discover / manual open experiments only — do not encode in home-scanner QRs.
 */
export function buildTrustWalletOpenUrlDeeplink(targetUrl: string = buildTrustWalletTronPayUrl()): string {
  const trimmed = targetUrl.trim();
  if (!trimmed) return "";
  return `https://link.trustwallet.com/open_url?coin_id=${TRUST_WALLET_OPEN_URL_COIN_ID}&url=${encodeURIComponent(trimmed)}`;
}

/**
 * Trust WalletConnect v2 deep link (mobile handoff from a browser, not the home-scanner QR payload).
 * Home scanner expects the raw `wc:` URI; this wraps it to open Trust from Safari/Chrome.
 * @see https://developer.trustwallet.com/developer/develop-for-trust/deeplinking
 */
export function buildTrustWalletConnectDeepLink(wcUri: string): string {
  const normalized = wcUri.trim();
  if (!normalized.toLowerCase().startsWith("wc:")) return "";
  return `https://link.trustwallet.com/wc?uri=${encodeURIComponent(normalized)}`;
}

/**
 * Stored / shareable admin QR target — HTTPS Tron pay page (Discover paste or phone Camera).
 * Trust home scanner does not open HTTPS; use a live WalletConnect `wc:` QR for that scanner.
 */
export function buildTrustWalletQrDeeplink(token: string, siteUrl: string = FIULINK_SITE_URL): string {
  return buildTrustWalletTronPayUrl(token, siteUrl);
}

/**
 * Public `/trustwallet/qr` payload — Trust `open_url` that opens the Tron pay page
 * (`https://www.fiulink.com/trustwallet/tron`). Not a WalletConnect pairing URI.
 */
export const TRUST_WALLET_TRON_PAGE_DEEPLINK = buildTrustWalletOpenUrlDeeplink(buildTrustWalletTronPayUrl());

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
