import { getDashboardWalletReturnUrl } from "@/lib/dashboard-wallet-return-url";

/**
 * Path-only return URL for mobile EVM WalletConnect.
 * Wallets bounce back to the page that started pairing (dashboard for 10 USDT pay).
 * Query strings are omitted because some wallets reject them.
 */
export function getEvmWalletReturnUrl(): string {
  return getDashboardWalletReturnUrl();
}
