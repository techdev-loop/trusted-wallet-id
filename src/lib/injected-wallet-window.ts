export interface InjectedPublicKey {
  toBase58?: () => string;
  toString?: () => string;
}

export interface InjectedSolanaProvider {
  isPhantom?: boolean;
  isConnected?: boolean;
  publicKey?: InjectedPublicKey | string | null;
  connect?: () => Promise<{ publicKey: { toString: () => string } }>;
  signMessage?: (
    message: Uint8Array,
    display?: string
  ) => Promise<{ signature: Uint8Array }>;
  signTransaction?: <T>(tx: T) => Promise<T>;
  signAllTransactions?: <T>(txs: T[]) => Promise<T[]>;
}

export interface InjectedTronWeb {
  ready?: boolean;
  defaultAddress?: { base58?: string; hex?: string };
  request?: (payload: { method: string; params?: unknown }) => Promise<unknown>;
  transactionBuilder?: {
    triggerSmartContract: (
      contractAddress: string,
      functionSelector: string,
      options: Record<string, unknown>,
      parameters: Array<{ type: string; value: string }>,
      issuerAddress: string
    ) => Promise<{ result?: { result?: boolean }; transaction?: unknown }>;
  };
  trx?: {
    sign: (tx: unknown) => Promise<unknown>;
    broadcast: (tx: unknown) => Promise<{ result?: boolean; txid?: string; message?: string }>;
    signMessageV2?: (messageHex: string) => Promise<unknown>;
    signMessage?: (messageHex: string) => Promise<unknown>;
  };
}

export interface InjectedTronProvider {
  tronWeb?: InjectedTronWeb;
  request?: (payload: { method: string; params?: unknown }) => Promise<unknown>;
}

export interface InjectedWalletWindow {
  Buffer?: unknown;
  process?: unknown;
  phantom?: { solana?: InjectedSolanaProvider };
  solflare?: InjectedSolanaProvider;
  solana?: InjectedSolanaProvider;
  tronWeb?: InjectedTronWeb;
  tronLink?: InjectedTronProvider;
  trustwallet?: {
    tronLink?: InjectedTronProvider;
    tron?: InjectedTronProvider;
    request?: (payload: { method: string; params?: unknown }) => Promise<unknown>;
  };
  okxwallet?: { tronLink?: InjectedTronProvider };
  bitkeep?: { tronWeb?: InjectedTronWeb };
  safepal?: unknown;
  ethereum?: {
    isTrust?: boolean;
    isSafePal?: boolean;
    providers?: Array<{ isSafePal?: boolean }>;
  };
  __tronSessionAdapter?: { signTransaction?: (tx: unknown) => Promise<unknown> } | null;
  __tronSessionAddress?: string | null;
  __tronSessionAdapterType?: string | null;
  __tronWalletConnectWallet?: { signMessage: (message: string) => Promise<string> };
  __tronWalletConnectOnUri?: (uri: unknown) => void;
}

export function getInjectedWalletWindow(): InjectedWalletWindow | null {
  if (typeof window === "undefined") return null;
  return window as unknown as InjectedWalletWindow;
}
