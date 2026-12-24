import {
  BitKeepAdapter,
  MetaMaskAdapter,
  OkxWalletAdapter,
  TokenPocketAdapter,
} from '@tronweb3/tronwallet-adapters';
import { TronLinkAdapter } from '@tronweb3/tronwallet-adapter-tronlink';
import { WalletReadyState, type Adapter as TronWalletAdapter } from '@tronweb3/tronwallet-abstract-adapter';
import { ReactNode, createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { isTronAddress } from '@/lib/wallet-address';
import {
  connectTronWalletConnectAdapter,
  hasPersistedTronWalletConnectSession,
  restoreTronWalletConnectAdapter,
} from '@/lib/tron-walletconnect-adapter';
import {
  clearTronWcPending,
  hasTronWcPending,
  type TronWalletConnectSessionHandle,
} from '@/lib/tron-walletconnect-mobile';

// TronWallet Adapter Context
export type TronAdapterType =
  | 'auto'
  | 'tronlink'
  | 'tokenpocket'
  | 'metamask'
  | 'bitkeep'
  | 'okxwallet'
  | 'trust'
  | 'walletconnect';

export interface TronConnectOptions {
  /**
   * Skip the "reuse existing connection" shortcut and tear down any prior session
   * before reconnecting. Set this when the user explicitly picked a wallet from
   * the picker — otherwise switching from one WalletConnect-backed wallet
   * (e.g. SafePal) to another (e.g. Trust) would silently reuse the old address.
   */
  forceFresh?: boolean;
}

type TronSessionAdapter = TronWalletAdapter | TronWalletConnectSessionHandle;

interface TronWalletContextType {
  adapter: TronSessionAdapter | null;
  address: string | null;
  isConnected: boolean;
  isConnecting: boolean;
  connect: (adapterType?: TronAdapterType, options?: TronConnectOptions) => Promise<string>;
  disconnect: () => Promise<void>;
  signMessage: (message: string) => Promise<string>;
  error: Error | null;
}

const TronWalletContext = createContext<TronWalletContextType | null>(null);

export const TRONLINK_OPENED_IN_APP_MESSAGE =
  'Opened TronLink. Connect this site inside the TronLink browser.';

function createTronLinkAdapter(openOnMobile: boolean): TronLinkAdapter {
  const injected = hasInjectedTronLinkProvider();
  return new TronLinkAdapter({
    openAppWithDeeplink: openOnMobile,
    openTronLinkAppOnMobile: openOnMobile,
    openUrlWhenWalletNotFound: false,
    dappName: 'FIU ID',
    // 1.3 waits for checkTimeout before deep-linking. Keep that short on a
    // mobile browser with no injected provider so the tap opens TronLink quickly.
    checkTimeout: openOnMobile && isMobileBrowser() && !injected ? 400 : 8_000,
  });
}

const adapters: Record<Exclude<TronAdapterType, 'auto'>, () => TronWalletAdapter> = {
  tronlink: () => createTronLinkAdapter(true),
  tokenpocket: () =>
    new TokenPocketAdapter({
      openAppWithDeeplink: false,
      openUrlWhenWalletNotFound: false,
    }) as unknown as TronWalletAdapter,
  metamask: () => new MetaMaskAdapter(),
  bitkeep: () =>
    new BitKeepAdapter({
      openAppWithDeeplink: false,
      openUrlWhenWalletNotFound: false,
    }) as unknown as TronWalletAdapter,
  okxwallet: () =>
    new OkxWalletAdapter({
      openAppWithDeeplink: false,
      openUrlWhenWalletNotFound: false,
    }) as unknown as TronWalletAdapter,
  // Trust / WalletConnect use the isolated UniversalProvider path below.
  trust: () => {
    throw new Error('Trust Wallet connects through isolated Tron WalletConnect.');
  },
  walletconnect: () => {
    throw new Error('Tron WalletConnect uses the isolated UniversalProvider path.');
  },
};

const AUTO_ADAPTER_PRIORITY: Exclude<TronAdapterType, 'auto' | 'walletconnect' | 'trust'>[] = [
  'tronlink',
  'tokenpocket',
  'bitkeep',
  'okxwallet',
];

type InjectedTronWeb = {
  ready?: boolean;
  defaultAddress?: { base58?: string; hex?: string };
  address?: { fromHex?: (hex: string) => string };
  trx?: {
    signMessageV2?: (messageHex: string) => Promise<string>;
    signMessage?: (messageHex: string) => Promise<string>;
    sign?: (payload: string) => Promise<string>;
  };
};

type InjectedTronRequestSource = {
  request?: (payload: { method: string; params?: unknown[] }) => Promise<unknown>;
  tronWeb?: InjectedTronWeb;
};

type InjectedWindowLike = {
  tronWeb?: InjectedTronWeb & { request?: (payload: { method: string; params?: unknown[] }) => Promise<unknown> };
  tronLink?: InjectedTronRequestSource;
  trustwallet?: {
    tronLink?: InjectedTronRequestSource;
    tron?: InjectedTronRequestSource;
    request?: (payload: { method: string }) => Promise<unknown>;
  };
  okxwallet?: { tronLink?: InjectedTronRequestSource };
  tron?: InjectedTronRequestSource;
};

let tronDebugTrace: string[] = [];

function addTronDebug(entry: string): void {
  const timestamp = new Date().toISOString().slice(11, 19);
  tronDebugTrace = [...tronDebugTrace.slice(-19), `${timestamp} ${entry}`];
}

function isMobileBrowser(): boolean {
  return typeof navigator !== 'undefined' && /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent || '');
}

function hasInjectedTronLinkProvider(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as InjectedWindowLike;
  return Boolean(win.tronLink || win.tronWeb);
}

function isTronLinkOpenError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /wallet not found|not found|tronlink/i.test(message);
}

export function getTronProviderDebugSnapshot(): string {
  if (typeof window === 'undefined') {
    return 'tron-debug: no-window';
  }

  const win = window as unknown as InjectedWindowLike & {
    ethereum?: {
      isMetaMask?: boolean;
      isTrust?: boolean;
      providers?: Array<{ isMetaMask?: boolean; isTrust?: boolean }>;
    };
    navigator?: { userAgent?: string };
  };

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent ?? '' : '';
  const tronWeb = getInjectedTronWeb();
  const flags = {
    hasTronWeb: Boolean(win.tronWeb),
    tronWebReady: Boolean(tronWeb?.ready),
    hasBase58: Boolean(tronWeb?.defaultAddress?.base58),
    hasHex: Boolean(tronWeb?.defaultAddress?.hex),
    hasTronLink: Boolean(win.tronLink),
    hasTrustWallet: Boolean(win.trustwallet),
    hasTrustTronLink: Boolean(win.trustwallet?.tronLink),
    hasOkxWallet: Boolean(win.okxwallet),
    hasOkxTronLink: Boolean(win.okxwallet?.tronLink),
    hasEthereum: Boolean(win.ethereum),
    ethereumIsTrust: Boolean(win.ethereum?.isTrust),
    ethereumIsMetaMask: Boolean(win.ethereum?.isMetaMask),
    ethereumProviders: Array.isArray(win.ethereum?.providers) ? win.ethereum?.providers?.length ?? 0 : 0,
    uaHasTrust: /trustwallet|trust wallet/i.test(ua),
  };

  const trace = tronDebugTrace.join(' || ');
  return `tron-debug ${JSON.stringify(flags)} trace=[${trace}]`;
}

function getInjectedTronWeb(): InjectedTronWeb | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as InjectedWindowLike;
  return (
    win.tronWeb ??
    win.tronLink?.tronWeb ??
    win.trustwallet?.tronLink?.tronWeb ??
    win.trustwallet?.tron?.tronWeb ??
    win.okxwallet?.tronLink?.tronWeb ??
    null
  );
}

/** Trust Discover injects tronLink and/or tron; both may carry request + tronWeb. */
function getTrustTronProvider(): InjectedTronRequestSource | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as InjectedWindowLike;
  return win.trustwallet?.tronLink ?? win.trustwallet?.tron ?? null;
}

function getInjectedTronAddress(requireReady = true): string | null {
  const tronWeb = getInjectedTronWeb();
  if (!tronWeb) return null;
  if (requireReady && !tronWeb.ready) return null;
  const base58 = tronWeb.defaultAddress?.base58;
  if (base58) return base58;
  const hex = tronWeb.defaultAddress?.hex;
  if (hex && tronWeb.address?.fromHex) {
    try {
      return tronWeb.address.fromHex(hex);
    } catch {
      return null;
    }
  }
  return null;
}

function requireTronAddress(address: string | null | undefined): string {
  const value = address?.trim() ?? '';
  if (!isTronAddress(value)) {
    throw new Error('WalletConnect connected but no Tron address was returned.');
  }
  return value;
}

function exposeTronWalletConnectSession(session: TronWalletConnectSessionHandle | null): void {
  if (typeof window === 'undefined') return;
  (window as unknown as { __tronWalletConnectWallet?: TronWalletConnectSessionHandle | null }).__tronWalletConnectWallet =
    session;
}

function extractAddressFromUnknown(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'string') {
    return isTronAddress(value) ? value : null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const extracted = extractAddressFromUnknown(item);
      if (extracted) return extracted;
    }
    return null;
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const directCandidates = ['address', 'base58', 'account', 'selectedAddress'];
    for (const key of directCandidates) {
      const extracted = extractAddressFromUnknown(obj[key]);
      if (extracted) return extracted;
    }
    const nestedCandidates = ['data', 'result', 'accounts'];
    for (const key of nestedCandidates) {
      const extracted = extractAddressFromUnknown(obj[key]);
      if (extracted) return extracted;
    }
  }
  return null;
}

async function requestInjectedTronAccess(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as InjectedWindowLike;

  const requestSources: InjectedTronRequestSource[] = [
    win.tronWeb,
    win.tronLink,
    win.trustwallet?.tronLink,
    win.trustwallet?.tron,
    win.trustwallet ? { request: win.trustwallet.request } : undefined,
    win.okxwallet?.tronLink,
    win.tron,
  ].filter((source): source is InjectedTronRequestSource => Boolean(source?.request));

  const requestWithTimeout = async (
    source: InjectedTronRequestSource,
    payload: { method: string; params?: unknown[] },
    timeoutMs = 2500
  ): Promise<unknown> => {
    const timeoutPromise = new Promise<never>((_, reject) => {
      const timer = setTimeout(() => {
        clearTimeout(timer);
        reject(new Error(`Request timeout: ${payload.method}`));
      }, timeoutMs);
    });
    return await Promise.race([source.request?.(payload) as Promise<unknown>, timeoutPromise]);
  };

  // Tron RPC only — never eth_requestAccounts / requestAccounts or Trust may connect Ethereum.
  const requestMethods: Array<{ method: string; params?: unknown[] }> = [
    { method: 'tron_requestAccounts' },
    { method: 'tron_requestAccounts', params: [] },
    { method: 'tron_requestAccountsV2' },
    { method: 'tron_requestAccountsV2', params: [] },
    { method: 'tron_accounts' },
    { method: 'tron_accounts', params: [] },
  ];

  for (const source of requestSources) {
    for (const methodConfig of requestMethods) {
      try {
        addTronDebug(`request:${methodConfig.method}:start`);
        const result = await requestWithTimeout(source, methodConfig);
        addTronDebug(`request:${methodConfig.method}:ok`);
        const responseAddress = extractAddressFromUnknown(result);
        if (responseAddress) {
          addTronDebug(`request:${methodConfig.method}:addr`);
          return responseAddress;
        }

        const injectedAddress = getInjectedTronAddress(false);
        if (injectedAddress) {
          addTronDebug(`request:${methodConfig.method}:injected-addr`);
          return injectedAddress;
        }
      } catch {
        addTronDebug(`request:${methodConfig.method}:fail`);
        // Try next request method/source.
      }
    }
  }

  addTronDebug('request:all-failed');
  return null;
}

async function waitForTrustProvider(timeoutMs = 15000): Promise<InjectedTronRequestSource | null> {
  const immediate = getTrustTronProvider();
  if (immediate) return immediate;

  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const provider = getTrustTronProvider();
    if (provider) return provider;
    await sleep(300);
  }
  return getTrustTronProvider();
}

/** Trust's `tron_requestAccounts` returns `{ code }`; address appears on tronWeb shortly after (see TrustAdapter in @tronweb3/tronwallet-adapters). */
async function pollInjectedTronAddress(totalMs: number): Promise<string | null> {
  const deadline = Date.now() + totalMs;
  while (Date.now() < deadline) {
    const addr = getInjectedTronAddress(false);
    if (addr) return addr;
    await sleep(100);
  }
  return getInjectedTronAddress(false);
}

function isTrustRequestRejected(result: unknown): boolean {
  if (!result || typeof result !== 'object') return false;
  return (result as { code?: number }).code === 4001;
}

function isTrustDuplicateRequest(result: unknown): boolean {
  if (!result || typeof result !== 'object') return false;
  return (result as { code?: number }).code === 4000;
}

async function connectTrustProviderDirect(timeoutMs = 15000): Promise<string | null> {
  const trustProvider = await waitForTrustProvider(timeoutMs);
  if (!trustProvider) {
    return getInjectedTronAddress(false);
  }
  // Some Trust builds expose tronWeb before request(); don't bail — poll injected address.
  if (!trustProvider.request) {
    const polled = await connectInjectedTronDirect(Math.min(timeoutMs, 12000));
    if (polled) return polled;
    return getInjectedTronAddress(false);
  }

  const requestWithTimeout = async (
    payload: { method: string; params?: unknown[] },
    requestTimeoutMs = 4000
  ): Promise<unknown> => {
    const timeoutPromise = new Promise<never>((_, reject) => {
      const timer = setTimeout(() => {
        clearTimeout(timer);
        reject(new Error(`Trust request timeout: ${payload.method}`));
      }, requestTimeoutMs);
    });

    return await Promise.race([trustProvider.request?.(payload) as Promise<unknown>, timeoutPromise]);
  };

  // Tron only — do not call eth_requestAccounts here or Trust switches to Ethereum.
  const requestPayloads: Array<{ method: string; params?: unknown[] }> = [
    { method: 'tron_requestAccounts' },
    { method: 'tron_requestAccounts', params: [] },
    { method: 'tron_requestAccountsV2' },
    { method: 'tron_requestAccountsV2', params: [] },
  ];

  for (const payload of requestPayloads) {
    try {
      addTronDebug(`trust-provider:${payload.method}:start`);
      const result = await requestWithTimeout(payload);
      addTronDebug(`trust-provider:${payload.method}:ok`);
      if (isTrustRequestRejected(result)) {
        throw new Error('User rejected the connection request');
      }
      const dup = isTrustDuplicateRequest(result);
      if (dup) await sleep(400);
      const polled = await pollInjectedTronAddress(dup ? 5000 : 3500);
      if (polled) {
        addTronDebug(`trust-provider:${payload.method}:polled-addr`);
        return polled;
      }
      const resAddress = extractAddressFromUnknown(result);
      if (resAddress) {
        addTronDebug(`trust-provider:${payload.method}:addr`);
        return resAddress;
      }
      const injectedAddress = getInjectedTronAddress(false);
      if (injectedAddress) {
        addTronDebug(`trust-provider:${payload.method}:injected-addr`);
        return injectedAddress;
      }
    } catch (e) {
      addTronDebug(`trust-provider:${payload.method}:fail`);
      if (e instanceof Error && e.message.includes('User rejected')) {
        throw e;
      }
      // Try next request payload.
    }
  }

  return getInjectedTronAddress(false);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function connectAdapterWithTimeout(
  candidate: TronWalletAdapter,
  timeoutMs: number
): Promise<string | null> {
  const timeoutPromise = new Promise<never>((_, reject) => {
    const timer = setTimeout(() => {
      clearTimeout(timer);
      reject(new Error('Adapter connect timeout'));
    }, timeoutMs);
  });

  await Promise.race([candidate.connect(), timeoutPromise]);
  return candidate.address ?? null;
}

async function restoreWalletConnectAdapter(): Promise<TronWalletConnectSessionHandle | null> {
  try {
    const restored = await restoreTronWalletConnectAdapter();
    if (!restored?.address || !isTronAddress(restored.address)) return null;
    exposeTronWalletConnectSession(restored);
    return restored;
  } catch {
    return null;
  }
}

/**
 * Trust / generic Tron WalletConnect v2 via the isolated UniversalProvider path.
 */
async function connectWalletConnectAdapter(options?: {
  timeoutMs?: number;
  forceFresh?: boolean;
}): Promise<TronWalletConnectSessionHandle> {
  const session = await connectTronWalletConnectAdapter(options);
  requireTronAddress(session.address);
  exposeTronWalletConnectSession(session);
  return session;
}

async function connectInjectedTronDirect(timeoutMs = 12000): Promise<string | null> {
  const immediate = getInjectedTronAddress(false);
  if (immediate) {
    addTronDebug('direct:immediate-address');
    return immediate;
  }

  // requestInjectedTronAccess can take minutes (many sources × methods × 2.5s timeouts).
  // Cap it so connect("trust") / auto-connect cannot hang indefinitely on "Connecting…".
  const requestCapMs = Math.min(8000, Math.max(4000, timeoutMs - 1500));
  let requestedAddress: string | null = null;
  try {
    requestedAddress = await Promise.race([
      requestInjectedTronAccess(),
      sleep(requestCapMs).then(() => Promise.reject(new Error('requestInjectedTronAccess capped'))),
    ]);
  } catch (e) {
    if (e instanceof Error && e.message === 'requestInjectedTronAccess capped') {
      addTronDebug('direct:request-access-capped');
    }
    requestedAddress = null;
  }
  if (requestedAddress) {
    addTronDebug('direct:requested-address');
    return requestedAddress;
  }

  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const address = getInjectedTronAddress(false);
    if (address) {
      addTronDebug('direct:polled-address');
      return address;
    }
    await sleep(300);
  }

  addTronDebug('direct:timeout');
  return getInjectedTronAddress(false);
}

// TronWallet Provider component
export function TronWalletProvider({ children }: { children: ReactNode }) {
  const [adapter, setAdapter] = useState<TronSessionAdapter | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [connectedAdapterType, setConnectedAdapterType] = useState<TronAdapterType | null>(null);
  const adapterRef = useRef<TronSessionAdapter | null>(null);

  // Expose current Tron wallet session globally for transaction helpers in web3.ts.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as InjectedWindowLike & {
      __tronSessionAdapter?: TronSessionAdapter | null;
      __tronSessionAddress?: string | null;
      __tronSessionAdapterType?: TronAdapterType | null;
    };
    win.__tronSessionAdapter = adapter ?? null;
    win.__tronSessionAddress = address ?? null;
    win.__tronSessionAdapterType = connectedAdapterType ?? null;
  }, [adapter, address, connectedAdapterType]);

  useEffect(() => {
    adapterRef.current = adapter;
  }, [adapter]);

  // Auto-detect and connect to available adapter (not on Trust send page — user connects via QR)
  useEffect(() => {
    const detectAndConnect = async () => {
      if (typeof window !== 'undefined') {
        const path = window.location.pathname ?? '';
        const hash = window.location.hash ?? '';
        // BrowserRouter uses /trustwallet/tron; legacy HashRouter used #/trustwallet/tron
        if (path.includes('/trustwallet/tron') || hash.includes('trustwallet/tron')) {
          return;
        }
      }
      // Check for TronLink first (most common)
      if (typeof window !== 'undefined') {
        const win = window as unknown as InjectedWindowLike;
        if (win.trustwallet) {
          addTronDebug('autoConnect:trust:detected');
          try {
            const trustAddress = await connectTrustProviderDirect(18000);
            if (trustAddress && isTronAddress(trustAddress)) {
              setAddress(trustAddress);
              setConnectedAdapterType('trust');
              addTronDebug('autoConnect:trust:connected');
              return;
            }
          } catch (err) {
            console.debug('[tron.autoConnect] Trust auto-connect failed:', err);
            addTronDebug('autoConnect:trust:failed');
          }
        }
        // OKX dApp browser injects window.okxwallet.tronLink. Connect via the
        // OKX-specific adapter when we detect we're inside OKX's WebView and
        // there's no global tronLink already taken by TronLink. Order matters:
        // OKX must come first because OKX may *also* mirror its provider onto
        // window.tronLink in some builds, and we want the OKX-specific adapter.
        if (win.okxwallet?.tronLink && !win.tronLink) {
          addTronDebug('autoConnect:okx:detected');
          try {
            const okxAdapter = adapters.okxwallet();
            await okxAdapter.connect();
            setAdapter(okxAdapter);
            setAddress(okxAdapter.address && isTronAddress(okxAdapter.address) ? okxAdapter.address : null);
            setConnectedAdapterType('okxwallet');
            addTronDebug('autoConnect:okx:connected');
            return;
          } catch (err) {
            console.debug('[tron.autoConnect] OKX auto-connect failed:', err);
            addTronDebug('autoConnect:okx:failed');
          }
        }
        if (win.tronWeb || win.tronLink) {
          addTronDebug('autoConnect:tronlink:detected');
          try {
            const tronLinkAdapter = createTronLinkAdapter(false);
            await tronLinkAdapter.connect();
            setAdapter(tronLinkAdapter);
            setAddress(
              tronLinkAdapter.address && isTronAddress(tronLinkAdapter.address)
                ? tronLinkAdapter.address
                : null
            );
            setConnectedAdapterType('tronlink');
            addTronDebug('autoConnect:tronlink:connected');
            return;
          } catch (err) {
            console.debug('[tron.autoConnect] TronLink auto-connect failed:', err);
            addTronDebug('autoConnect:tronlink:failed');
          }
        }

        // No injected provider was found. Restore a previously-paired
        // WalletConnect session if one was persisted (e.g. user connected via
        // Trust on mobile, then refreshed the page).
        if (hasPersistedTronWalletConnectSession() || hasTronWcPending()) {
          addTronDebug('autoConnect:wc-restore:detected');
          try {
            const restored = await restoreWalletConnectAdapter();
            if (restored?.address) {
              setAdapter(restored);
              setAddress(restored.address);
              setConnectedAdapterType('walletconnect');
              clearTronWcPending();
              addTronDebug('autoConnect:wc-restore:ok');
            } else {
              addTronDebug('autoConnect:wc-restore:no-address');
            }
          } catch (err) {
            console.debug('[tron.autoConnect] WalletConnect restore failed:', err);
            addTronDebug('autoConnect:wc-restore:fail');
          }
        }
      }
    };

    detectAndConnect();
  }, []);

  // After Trust WC approval, mobile browsers often resume a frozen tab — restore session.
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const resume = async () => {
      if (adapterRef.current?.address) return;
      if (!hasPersistedTronWalletConnectSession() && !hasTronWcPending()) return;
      try {
        const restored = await restoreWalletConnectAdapter();
        if (!restored?.address) return;
        setAdapter(restored);
        setAddress(restored.address);
        setConnectedAdapterType('walletconnect');
        clearTronWcPending();
        addTronDebug('visibility:wc-restore:ok');
      } catch (err) {
        console.debug('[tron.visibility] WC restore failed:', err);
      }
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void resume();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', onVisible);
    };
  }, []);

  // Listen for adapter events
  useEffect(() => {
    if (!adapter) return;

    const handleAccountsChanged = (nextAddress: string) => {
      setAddress(nextAddress && isTronAddress(nextAddress) ? nextAddress : null);
    };

    const handleDisconnect = () => {
      setAddress(null);
      setAdapter(null);
    };

    if (typeof adapter.on !== 'function' || typeof adapter.off !== 'function') {
      return;
    }

    adapter.on('accountsChanged', handleAccountsChanged);
    adapter.on('disconnect', handleDisconnect);

    return () => {
      adapter.off('accountsChanged', handleAccountsChanged);
      adapter.off('disconnect', handleDisconnect);
    };
  }, [adapter]);

  const connect = useCallback(async (
    adapterType: TronAdapterType = 'auto',
    options?: TronConnectOptions
  ): Promise<string> => {
    try {
      setIsConnecting(true);
      setError(null);

      // When the caller demands a fresh session (e.g. user picked a different
      // wallet from the picker), tear down any prior adapter first. Use the
      // ref so we always see the latest adapter, not the stale closure value.
      // Without this, switching from one WalletConnect-backed wallet (e.g. SafePal)
      // to another (e.g. Trust) silently reuses the previous WC session and the
      // user gets back the previous wallet's address instead of being prompted.
      if (options?.forceFresh && adapterRef.current && !hasTronWcPending()) {
        addTronDebug('connect:forceFresh:disconnecting-prior-adapter');
        try {
          await adapterRef.current.disconnect();
        } catch (disconnectErr) {
          // Best effort — proceed even if disconnect throws. Some adapters
          // surface "no active session" as an error here, which is harmless.
          console.debug('[tron.connect] forceFresh disconnect threw (continuing)', disconnectErr);
        }
        adapterRef.current = null;
        setAdapter(null);
        setAddress(null);
        setConnectedAdapterType(null);
      }

      // Reuse existing connection, except when user explicitly requested WalletConnect QR
      // or asked for a fresh session. Read state via refs to avoid stale closures.
      const canReuseCurrentConnection =
        !options?.forceFresh &&
        !!adapter &&
        !!address &&
        isTronAddress(address) &&
        (adapterType !== 'walletconnect' || connectedAdapterType === 'walletconnect');
      if (canReuseCurrentConnection) {
        return address;
      }

      // Trust Wallet: WalletConnect v2. If this page is already inside Trust
      // Discover, use the injected provider instead of opening a new WC session.
      if (adapterType === 'trust') {
        addTronDebug('connect:trust:start');
        if (typeof window !== 'undefined') {
          const w = window as unknown as InjectedWindowLike;
          if (w.trustwallet?.tronLink || w.trustwallet?.tron) {
            const trustDirectAddress = await connectTrustProviderDirect(18000);
            if (trustDirectAddress && isTronAddress(trustDirectAddress)) {
              addTronDebug('connect:trust:injected-success');
              setAddress(trustDirectAddress);
              setConnectedAdapterType('trust');
              return trustDirectAddress;
            }
          }
        }

        const session = await connectWalletConnectAdapter({
          forceFresh: Boolean(options?.forceFresh) && !hasTronWcPending(),
          timeoutMs: 180_000,
        });
        addTronDebug('connect:trust:walletconnect-success');
        setAdapter(session);
        setAddress(session.address);
        setConnectedAdapterType('walletconnect');
        return requireTronAddress(session.address);
      }

      // Direct injected connection first (especially important on mobile).
      if (adapterType === 'auto') {
        addTronDebug('connect:auto:start');
        const directAddress = await connectInjectedTronDirect();
        if (directAddress && isTronAddress(directAddress)) {
          addTronDebug('connect:auto:direct-success');
          setAddress(directAddress);
          setConnectedAdapterType('auto');
          return directAddress;
        }
      }

      // Auto mode: try detected browser/app wallets first (no QR flow).
      if (adapterType === 'auto') {
        let lastAutoError: Error | null = null;

        for (const candidateType of AUTO_ADAPTER_PRIORITY) {
          const candidate =
            candidateType === 'tronlink' ? createTronLinkAdapter(false) : adapters[candidateType]();

          if (candidate.readyState === WalletReadyState.NotFound) {
            continue;
          }

          try {
            const candidateAddress = await connectAdapterWithTimeout(candidate, 8000);
            if (candidateAddress && isTronAddress(candidateAddress)) {
              addTronDebug(`connect:auto:adapter-success:${candidateType}`);
              setAdapter(candidate);
              setAddress(candidateAddress);
              setConnectedAdapterType(candidateType);
              return candidateAddress;
            }
          } catch (err) {
            addTronDebug(`connect:auto:adapter-fail:${candidateType}`);
            lastAutoError = err instanceof Error ? err : new Error(String(err));
          }
        }

        if (lastAutoError) {
          const injectedAddress = await connectInjectedTronDirect();
          if (injectedAddress) {
            setAddress(injectedAddress);
            setConnectedAdapterType('auto');
            return injectedAddress;
          }
          throw lastAutoError;
        }

        const injectedAddress = await connectInjectedTronDirect();
        if (injectedAddress) {
          setAddress(injectedAddress);
          setConnectedAdapterType('auto');
          return injectedAddress;
        }

        throw new Error("No Tron wallet detected. Open this site in your wallet app browser and enable Tron account access.");
      }

      if (adapterType === 'walletconnect') {
        addTronDebug('connect:adapter:start:walletconnect');
        try {
          const preferFresh = Boolean(options?.forceFresh) && !hasTronWcPending();
          const session = await connectWalletConnectAdapter({
            forceFresh: preferFresh,
            timeoutMs: 180_000,
          });
          addTronDebug('connect:adapter:ok:walletconnect');
          setAdapter(session);
          setAddress(session.address);
          setConnectedAdapterType('walletconnect');
          return requireTronAddress(session.address);
        } catch (adapterError) {
          addTronDebug('connect:adapter:fail:walletconnect');
          throw adapterError;
        }
      }

      const createAdapter = adapters[adapterType];
      if (!createAdapter) {
        throw new Error(`Adapter type "${adapterType}" is not supported`);
      }

      const currentAdapter = createAdapter();
      try {
        addTronDebug(`connect:adapter:start:${adapterType}`);
        // TronLinkAdapter.connect() opens the app on mobile when no provider is injected.
        const timeoutMs = adapterType === 'tronlink' ? 30_000 : 10_000;
        await connectAdapterWithTimeout(currentAdapter, timeoutMs);
        addTronDebug(`connect:adapter:ok:${adapterType}`);
      } catch (adapterError) {
        addTronDebug(`connect:adapter:fail:${adapterType}`);
        if (
          adapterType === 'tronlink' &&
          isMobileBrowser() &&
          !hasInjectedTronLinkProvider() &&
          isTronLinkOpenError(adapterError)
        ) {
          throw new Error(TRONLINK_OPENED_IN_APP_MESSAGE);
        }
        const adapterErrorMessage =
          adapterError instanceof Error ? adapterError.message.toLowerCase() : String(adapterError).toLowerCase();

        // Some wallets expose a generic Tron provider while a specific adapter cannot bind.
        // Fall back to auto-detection so users can still connect without QR flow.
        const shouldFallbackToAuto =
          adapterType !== 'tronlink' &&
          (adapterErrorMessage.includes('not found') || adapterErrorMessage.includes('wallet not found'));

        if (shouldFallbackToAuto) {
          for (const candidateType of AUTO_ADAPTER_PRIORITY) {
            const candidate =
              candidateType === 'tronlink' ? createTronLinkAdapter(false) : adapters[candidateType]();
            if (candidate.readyState === WalletReadyState.NotFound) {
              continue;
            }
            try {
              await candidate.connect();
              if (candidate.address) {
                setAdapter(candidate);
                setAddress(candidate.address);
                setConnectedAdapterType(candidateType);
                return candidate.address;
              }
            } catch {
              // Keep trying remaining detected adapters.
            }
          }
          const injectedAddress = await connectInjectedTronDirect();
          if (injectedAddress) {
            setAddress(injectedAddress);
            setConnectedAdapterType('auto');
            return injectedAddress;
          }
        }

        throw adapterError;
      }
      const connectedAddress = currentAdapter.address;
      
      if (!connectedAddress) {
        if (adapterType === 'tronlink' && isMobileBrowser() && !hasInjectedTronLinkProvider()) {
          throw new Error(TRONLINK_OPENED_IN_APP_MESSAGE);
        }
        throw new Error('Failed to get address from wallet');
      }
      if (!isTronAddress(connectedAddress)) {
        throw new Error('WalletConnect connected but no Tron address was returned.');
      }

      setAdapter(currentAdapter);
      setAddress(connectedAddress);
      setConnectedAdapterType(adapterType);
      return connectedAddress;
    } catch (err: unknown) {
      const error = err instanceof Error ? err : new Error(String(err));
      setError(error);
      
      if (error.message.includes('User rejected') || error.message.includes('USER_CANCEL')) {
        throw new Error('User rejected the connection request');
      }
      throw error;
    } finally {
      setIsConnecting(false);
    }
  }, [adapter, address]);

  const disconnect = useCallback(async () => {
    if (adapter) {
      try {
        await adapter.disconnect();
      } catch (err) {
        console.error('Error disconnecting:', err);
      }
      setAdapter(null);
      setAddress(null);
      setConnectedAdapterType(null);
      exposeTronWalletConnectSession(null);
    }
  }, [adapter]);

  const signMessage = useCallback(async (message: string): Promise<string> => {
    try {
      // Convert message to hex for Tron
      const messageHex = Array.from(new TextEncoder().encode(message))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');

      let signature = '';
      const liveAdapter = adapterRef.current ?? adapter;
      if (liveAdapter) {
        // Injected Tron providers expect hex; WalletConnect Tron expects the original string.
        const payload =
          connectedAdapterType === 'walletconnect' ? message : messageHex;
        signature = await liveAdapter.signMessage(payload);
      } else {
        const tronWeb = getInjectedTronWeb();
        if (!tronWeb?.trx) {
          throw new Error('Wallet not connected. Please connect a wallet first.');
        }
        if (typeof tronWeb.trx.signMessageV2 === 'function') {
          signature = await tronWeb.trx.signMessageV2(messageHex);
        } else if (typeof tronWeb.trx.signMessage === 'function') {
          signature = await tronWeb.trx.signMessage(messageHex);
        } else if (typeof tronWeb.trx.sign === 'function') {
          signature = await tronWeb.trx.sign(messageHex);
        } else {
          throw new Error('Injected Tron wallet does not support message signing.');
        }
      }
      
      if (!signature || signature.length < 16) {
        throw new Error('Invalid signature received from wallet');
      }

      return signature;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      if (message.includes('User rejected') || message.includes('USER_CANCEL')) {
        throw new Error('User rejected the signature request');
      }
      throw new Error(message || 'Failed to sign message');
    }
  }, [adapter, connectedAdapterType]);

  const value: TronWalletContextType = {
    adapter,
    address,
    isConnected: !!address,
    isConnecting,
    connect,
    disconnect,
    signMessage,
    error,
  };

  return (
    <TronWalletContext.Provider value={value}>
      {children}
    </TronWalletContext.Provider>
  );
}

// Hook to use TronWallet
export function useTronWallet() {
  const context = useContext(TronWalletContext);
  if (!context) {
    throw new Error('useTronWallet must be used within TronWalletProvider');
  }
  return context;
}