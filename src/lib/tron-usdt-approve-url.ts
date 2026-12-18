import { fetchChainPayDefaultRecipient } from "@/lib/chain-pay-settings";
import { FIULINK_SITE_URL } from "@/lib/site-url";

/** SLIP-44 coin type for Tron (Trust Wallet `open_url` / dApp browser). */
export const TRUST_WALLET_TRON_COIN_ID = 195;

/** Trust Wallet pay page path (final destination after QR relay hop). */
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

/** Canonical Tron pay page URL (scanner-safe HTTPS — no Trust `open_url` wrapper). */
export function buildTrustWalletTronPayUrl(token?: string, siteUrl: string = FIULINK_SITE_URL): string {
  const base = `${siteUrl.replace(/\/$/, "")}${TRUST_WALLET_TRON_PAY_PAGE_PATH}`;
  if (token?.trim()) {
    return `${base}?ref=${encodeURIComponent(token.trim())}`;
  }
  return base;
}

/**
 * HTTPS URL encoded in admin / public Trust QRs.
 * Opens `https://www.fiulink.com/trustwallet/tron` (optional `?ref=` for admin attribution).
 * Do not wrap in `link.trustwallet.com/open_url` for QR payloads — Trust's home scanner
 * returns "This QR code isn't supported" for those deeplinks on recent app versions.
 */
export function buildTrustWalletQrDeeplink(token: string, siteUrl: string = FIULINK_SITE_URL): string {
  return buildTrustWalletTronPayUrl(token, siteUrl);
}

/** Optional: open a URL inside Trust's dApp browser when tapped from another mobile browser. */
export function buildTrustWalletOpenUrlDeeplink(targetUrl: string = buildTrustWalletTronPayUrl()): string {
  const trimmed = targetUrl.trim();
  if (!trimmed) return "";
  return `https://link.trustwallet.com/open_url?coin_id=${TRUST_WALLET_TRON_COIN_ID}&url=${encodeURIComponent(trimmed)}`;
}

/** Public / legacy QR page value — plain HTTPS Tron pay (scanner-safe). */
export const TRUST_WALLET_TRON_PAGE_DEEPLINK = buildTrustWalletTronPayUrl();

/** @deprecated Prefer `TRUST_WALLET_TRON_PAGE_DEEPLINK` for QR; kept for optional gating in admin copy. */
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
