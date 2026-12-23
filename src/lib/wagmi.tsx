import { createAppKit, modal } from "@reown/appkit/react";
import { WagmiAdapter } from "@reown/appkit-adapter-wagmi";
import { bsc, mainnet, type AppKitNetwork } from "@reown/appkit/networks";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactNode } from "react";
import { WagmiProvider as WagmiProviderBase } from "wagmi";
import { WagmiEvmProviderSync } from "./wagmi-evm-provider-sync";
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

/**
 * Create the EVM Reown AppKit on first Ethereum/BSC connect.
 * Tron WalletConnectAdapter also calls createAppKit; AppKit is a process-wide
 * singleton, so the EVM modal must not be created at boot or Tron pairing crashes
 * with `Cannot read properties of undefined (reading 'chains')`.
 */
export function ensureEvmAppKit(): void {
  if (evmAppKitReady || modal) {
    evmAppKitReady = true;
    return;
  }
  createAppKit({
    adapters: [wagmiAdapter],
    networks,
    projectId,
    metadata,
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
