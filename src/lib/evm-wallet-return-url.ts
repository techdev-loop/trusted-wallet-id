import { getWalletConnectAppUrl } from "@/lib/walletconnect-app-url";

/**
 * Path-only return URL for mobile EVM WalletConnect.
 * Wallets bounce back to the page that started pairing (dashboard for 10 USDT pay).
 * Query strings are omitted because some wallets reject them.
 */
export function getEvmWalletReturnUrl(): string {
  if (typeof window === "undefined") {
    return getWalletConnectAppUrl() || "https://www.fiulink.com";
  }
  const path = window.location.pathname || "/dashboard";
  return `${window.location.origin}${path}`;
}
