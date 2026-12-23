import type { TronAdapterType } from "@/lib/tronwallet-adapter";
import { TRONLINK_OPENED_IN_APP_MESSAGE } from "@/lib/tronwallet-adapter";
import { resolveTronWalletAdapterFromModalId } from "@/lib/tron-wallet-modal-map";
import {
  installTronWalletConnectRedirect,
  openTronWalletDappBrowser,
  resolveTronConnectStrategy,
} from "@/lib/tron-wallet-deeplinks";

export type ConnectAdminTronWalletResult =
  | { status: "connected"; address: string }
  | { status: "navigated-away" };

interface TronWalletConnectApi {
  connect: (adapter: TronAdapterType, options?: { forceFresh?: boolean }) => Promise<string>;
}

function isTronLinkNavigation(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.includes(TRONLINK_OPENED_IN_APP_MESSAGE) || /opened tronlink/i.test(message);
}

/**
 * Connect an admin Tron wallet using the same strategy as Dashboard / Withdrawals
 * (Trust → isolated Tron WalletConnect, TronLink → TronLinkAdapter).
 */
export async function connectAdminTronWallet(
  tronWallet: TronWalletConnectApi,
  walletId?: string
): Promise<ConnectAdminTronWalletResult> {
  const selectedTronAdapter = resolveTronWalletAdapterFromModalId(walletId);
  const strategy = resolveTronConnectStrategy(walletId, selectedTronAdapter);

  if (strategy.mode === "dapp-browser-open") {
    const launched = openTronWalletDappBrowser(strategy.walletId);
    if (!launched) {
      throw new Error(
        `Could not open ${strategy.walletId}. Please install the app or try a different wallet.`
      );
    }
    return { status: "navigated-away" };
  }

  if (strategy.mode === "wc-redirect") {
    const handle = installTronWalletConnectRedirect(strategy.walletId);
    try {
      const address = await tronWallet.connect("walletconnect", { forceFresh: true });
      return { status: "connected", address };
    } catch (wcError) {
      if (handle.navigatedRef.current) {
        try {
          const restored = await tronWallet.connect("walletconnect");
          return { status: "connected", address: restored };
        } catch {
          throw new Error(
            "Opened your wallet for WalletConnect. Approve the connection, then return here and try again if needed."
          );
        }
      }
      throw wcError;
    } finally {
      handle.cleanup();
    }
  }

  try {
    const address = await tronWallet.connect(strategy.adapterType, { forceFresh: true });
    return { status: "connected", address };
  } catch (error) {
    if (isTronLinkNavigation(error)) {
      return { status: "navigated-away" };
    }
    throw error;
  }
}
