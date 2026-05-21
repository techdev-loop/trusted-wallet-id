import { useEffect } from 'react';
import { useAccount, useConfig } from 'wagmi';
import { setActiveEip1193Provider } from './web3';
import { syncWagmiConnectorProvider } from './wagmi-hooks';

/**
 * Keeps ethers `getEthereumProvider()` aligned with the active RainbowKit/Wagmi connector.
 * Without this, Pay/Approve can fall back to `window.ethereum` after reload or WC connect.
 */
export function WagmiEvmProviderSync() {
  const config = useConfig();
  const { isConnected, address, chainId, connector } = useAccount();

  useEffect(() => {
    if (!isConnected || !address) {
      setActiveEip1193Provider(null);
      return;
    }

    let cancelled = false;
    void (async () => {
      const synced = await syncWagmiConnectorProvider(config);
      if (!synced && !cancelled) {
        setActiveEip1193Provider(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [config, isConnected, address, chainId, connector?.id, connector?.uid]);

  return null;
}
