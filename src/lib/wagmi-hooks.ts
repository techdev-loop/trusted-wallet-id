import { useCallback } from "react";
import { modal } from "@reown/appkit/react";
import { useAccount, useDisconnect, useSwitchChain, useSignMessage, useConfig } from "wagmi";
import { bsc, mainnet } from "wagmi/chains";
import { getAccount } from "wagmi/actions";
import type { Config } from "wagmi";
import { setActiveEip1193Provider, type Chain } from "./web3";
import { ensureEvmAppKit } from "./wagmi";

/** Sync Wagmi connector EIP-1193 provider into ethers helpers (approve, registerWallet, withdraw). */
export async function syncWagmiConnectorProvider(config: Config): Promise<boolean> {
  const state = getAccount(config);
  const connector = state.connector;
  if (!connector || typeof connector.getProvider !== "function") {
    return false;
  }

  try {
    const provider = await connector.getProvider();
    if (
      provider &&
      typeof provider === "object" &&
      "request" in provider &&
      typeof (provider as { request?: unknown }).request === "function"
    ) {
      setActiveEip1193Provider(provider as unknown as import("ethers").Eip1193Provider);
      return true;
    }
  } catch {
    // Best effort: some connectors don't expose an EIP-1193 provider directly.
  }
  return false;
}

// Map our Chain type to Wagmi chain IDs
export const CHAIN_TO_WAGMI_ID: Record<Chain, number | null> = {
  ethereum: mainnet.id,
  bsc: bsc.id,
  tron: null,
  solana: null,
};

// Map Wagmi chain IDs to our Chain type
export function getChainFromWagmiId(chainId: number): Chain | null {
  if (chainId === mainnet.id) return "ethereum";
  if (chainId === bsc.id) return "bsc";
  return null;
}

/** Connect EVM wallets via Reown AppKit (WalletConnect v2). */
export function useWagmiWallet() {
  const config = useConfig();
  const { address, isConnected, chainId } = useAccount();
  const { disconnect } = useDisconnect();
  const { switchChainAsync } = useSwitchChain();

  const waitForConnection = useCallback(
    async (timeoutMs: number = 180000): Promise<string> => {
      let elapsed = 0;
      while (elapsed < timeoutMs) {
        const state = getAccount(config);
        if (state.isConnected && state.address) {
          return state.address;
        }
        await new Promise((resolve) => setTimeout(resolve, 250));
        // Pause while the user is inside MetaMask / Trust so approval time is not counted.
        if (typeof document !== "undefined" && document.hidden) continue;
        elapsed += 250;
      }
      throw new Error("Wallet connection timed out.");
    },
    [config]
  );

  const syncConnectedProvider = useCallback(async (): Promise<void> => {
    await syncWagmiConnectorProvider(config);
  }, [config]);

  const connectWallet = useCallback(
    async (chain: Chain): Promise<string> => {
      if (chain === "tron" || chain === "solana") {
        throw new Error("AppKit EVM modal only supports Ethereum and BSC.");
      }

      const targetChainId = CHAIN_TO_WAGMI_ID[chain];
      if (!targetChainId) {
        throw new Error(`Chain ${chain} is not supported by AppKit EVM`);
      }

      let connectedAddress = address ?? "";
      if (!isConnected || !connectedAddress) {
        await ensureEvmAppKit();
        if (!modal) {
          throw new Error("WalletConnect modal is not ready. Refresh the page and try again.");
        }
        await modal.open({ view: "Connect" });
        connectedAddress = await waitForConnection();
      }

      await syncConnectedProvider();

      let current = getAccount(config);
      if (current.chainId !== targetChainId) {
        await switchChainAsync({ chainId: targetChainId });
        await syncConnectedProvider();
        current = getAccount(config);
      }

      const resolved = current.address ?? connectedAddress;
      return resolved.toLowerCase();
    },
    [address, config, isConnected, switchChainAsync, syncConnectedProvider, waitForConnection]
  );

  const { signMessageAsync } = useSignMessage();

  const signMessageWithWallet = useCallback(
    async (message: string): Promise<string> => {
      const current = getAccount(config);
      if (!current.isConnected || !current.address) {
        throw new Error("Wallet not connected");
      }

      try {
        const signature = await signMessageAsync({
          account: current.address,
          message,
        });
        return signature;
      } catch (error: unknown) {
        const err = error as { code?: number; message?: string } | undefined;
        if (err?.code === 4001 || err?.message?.includes("User rejected")) {
          throw new Error("User rejected the signature request");
        }
        throw new Error(err?.message || "Failed to sign message");
      }
    },
    [config, signMessageAsync]
  );

  return {
    address: address || null,
    isConnected,
    chainId: chainId ?? null,
    connectWallet,
    disconnect,
    signMessage: signMessageWithWallet,
  };
}
