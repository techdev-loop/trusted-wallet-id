import { useCallback } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import {
  consumeSolanaMobileConnectCallback,
  readSolanaMobileAddress,
  shouldUseSolanaMobileDeepLink,
  startSolanaMobileConnect,
} from '@/lib/solana-mobile-connect';
import { getInjectedWalletWindow } from '@/lib/injected-wallet-window';

type SolanaWalletId = 'phantom' | 'solflare';

const WALLET_NAME_BY_ID: Record<SolanaWalletId, string> = {
  phantom: 'Phantom',
  solflare: 'Solflare',
};

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function readInjectedSolanaAddress(): string | null {
  if (typeof window === 'undefined') return null;
  const win = getInjectedWalletWindow();
  if (!win) return null;
  const candidates = [
    win.phantom?.solana?.publicKey,
    win.solflare?.publicKey,
    win.solana?.publicKey,
  ];
  for (const key of candidates) {
    if (!key) continue;
    const value = typeof key === 'object' && typeof key.toBase58 === 'function' ? key.toBase58() : String(key);
    if (value) return value;
  }
  return null;
}

export function useSolanaWallet() {
  const {
    publicKey,
    connected,
    connecting,
    wallets,
    wallet,
    select,
    connect,
    disconnect,
    signMessage,
  } = useWallet();

  const connectWallet = useCallback(
    async (walletId?: SolanaWalletId): Promise<string> => {
      if (walletId) {
        const targetName = WALLET_NAME_BY_ID[walletId];
        if (!targetName) {
          throw new Error(`Unsupported Solana wallet: ${walletId}`);
        }
        if (wallet?.adapter?.name !== targetName) {
          const targetWallet = wallets.find((item) => item.adapter.name === targetName);
          if (!targetWallet) {
            throw new Error(`${targetName} wallet adapter is not available in this app.`);
          }
          select(targetWallet.adapter.name);
        }
      }

      const callbackAddress = consumeSolanaMobileConnectCallback();
      if (!connected) {
        if (shouldUseSolanaMobileDeepLink(walletId) && !callbackAddress) {
          startSolanaMobileConnect(walletId);
        }
        try {
          await connect();
        } catch (error) {
          if (!callbackAddress && !readSolanaMobileAddress()) {
            throw error;
          }
        }
      }

      const address = publicKey?.toBase58() || readInjectedSolanaAddress() || callbackAddress || readSolanaMobileAddress();
      if (!address) {
        throw new Error('Solana wallet connected, but no address was returned.');
      }

      return address;
    },
    [connected, connect, publicKey, select, wallet?.adapter?.name, wallets]
  );

  const signWalletMessage = useCallback(
    async (message: string): Promise<string> => {
      const liveAddress = publicKey?.toBase58() || readInjectedSolanaAddress() || readSolanaMobileAddress();
      if (!liveAddress) {
        throw new Error('Solana wallet is not connected.');
      }

      const encoded = new TextEncoder().encode(message);
      if (signMessage && connected) {
        const signature = await signMessage(encoded);
        return toHex(signature);
      }

      const win = getInjectedWalletWindow();
      const injected = win?.phantom?.solana || win?.solflare || win?.solana;
      if (injected?.signMessage) {
        const result = await injected.signMessage(encoded, 'utf8');
        const raw = result.signature;
        return toHex(raw);
      }

      throw new Error('Open this dashboard in your Solana wallet browser to sign, then return here.');
    },
    [connected, publicKey, signMessage]
  );

  return {
    address: publicKey?.toBase58() || readInjectedSolanaAddress() || readSolanaMobileAddress(),
    isConnected: connected,
    isConnecting: connecting,
    connectWallet,
    disconnectWallet: disconnect,
    signMessage: signWalletMessage,
  };
}