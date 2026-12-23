import { createAppKit, modal } from "@reown/appkit/react";
import { WagmiAdapter } from "@reown/appkit-adapter-wagmi";
import { bsc, mainnet, type AppKitNetwork } from "@reown/appkit/networks";
import type UniversalProviderInstance from "@walletconnect/universal-provider";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactNode } from "react";
import { WagmiProvider as WagmiProviderBase } from "wagmi";
import { WagmiEvmProviderSync } from "./wagmi-evm-provider-sync";
import { getEvmWalletReturnUrl } from "./evm-wallet-return-url";
import { getWalletConnectAppUrl, getWalletConnectIconUrls } from "./walletconnect-app-url";

const rawProjectId = (import.meta as { env?: Record<string, string | undefined> }).env
  ?.VITE_WALLETCONNECT_PROJECT_ID;
const projectId = rawProjectId?.trim() || "00000000000000000000000000000000";

const networks: [AppKitNetwork, ...AppKitNetwork[]] = [mainnet, bsc];

const metadata = {
  name: "FIU ID",
  description: "Web3 Identity Wallet Registry",
  url: getWalletConnectAppUrl() || "https://www.fiulink.com",
  icons: getWalletConnectIconUrls().length
    ? getWalletConnectIconUrls()
    : ["https://www.fiulink.com/apple-touch-icon.png"],
};

export const wagmiAdapter = new WagmiAdapter({
  networks,
  projectId,
  ssr: false,
});

/** Wagmi config from Reown AppKit (WalletConnect v2). */
export const wagmiConfig = wagmiAdapter.wagmiConfig;

let evmAppKitReady = false;
let evmAppKitInit: Promise<void> | null = null;

function buildEvmMetadata() {
  return {
    ...metadata,
    url: getWalletConnectAppUrl() || metadata.url,
    icons: getWalletConnectIconUrls().length ? getWalletConnectIconUrls() : metadata.icons,
  };
}

/**
 * Create the EVM Reown AppKit on first Ethereum/BSC connect.
 * AppKit is a process-wide singleton, so the EVM modal must not be created at
 * boot. Isolated Tron WalletConnect does not create AppKit; creating EVM AppKit
 * first makes Tron pairing crash with `Cannot read properties of undefined (reading 'chains')`.
 *
 * AppKit strips WalletConnect `redirect` when it builds its own provider, so we
 * init UniversalProvider ourselves with a path-only return URL. Mobile wallets
 * then bounce back to `/dashboard` instead of the site root.
 */
export async function ensureEvmAppKit(): Promise<void> {
  if (evmAppKitReady || modal) {
    evmAppKitReady = true;
    return;
  }
  if (evmAppKitInit) {
    await evmAppKitInit;
    return;
  }

  evmAppKitInit = (async () => {
    const evmMetadata = buildEvmMetadata();
    const returnUrl = getEvmWalletReturnUrl();
    let universalProvider: UniversalProviderInstance | undefined;
    try {
      const { UniversalProvider } = await import("@walletconnect/universal-provider");
      universalProvider = await UniversalProvider.init({
        projectId,
        metadata: {
          name: evmMetadata.name,
          description: evmMetadata.description,
          url: evmMetadata.url,
          icons: evmMetadata.icons,
          redirect: {
            universal: returnUrl,
          },
        },
      });
    } catch (error) {
      console.debug("[evm.wc] custom UniversalProvider init failed; using AppKit default", error);
    }

    createAppKit({
      adapters: [wagmiAdapter],
      networks,
      projectId,
      metadata: evmMetadata,
      ...(universalProvider ? { universalProvider } : {}),
      features: {
        analytics: false,
        email: false,
        socials: [],
        swaps: false,
        onramp: false,
      },
      themeMode: "dark",
    });
    evmAppKitReady = true;
  })();

  try {
    await evmAppKitInit;
  } catch (error) {
    evmAppKitInit = null;
    throw error;
  }
}

/** True after the EVM AppKit modal has been created in this page session. */
export function isEvmAppKitReady(): boolean {
  return evmAppKitReady || Boolean(modal);
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
    },
  },
});

/** App-wide Wagmi provider. EVM AppKit is created lazily on first EVM connect. */
export function WagmiProvider({ children }: { children: ReactNode }) {
  return (
    <WagmiProviderBase config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <WagmiEvmProviderSync />
        {children}
      </QueryClientProvider>
    </WagmiProviderBase>
  );
}
