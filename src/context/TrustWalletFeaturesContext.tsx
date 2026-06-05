import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from "react";
import {
  fetchTrustWalletFeaturesPublic,
  TRUST_WALLET_FEATURES_OFFLINE_DEFAULT,
  type TrustWalletFeatures
} from "@/lib/trust-wallet-features";

interface TrustWalletFeaturesContextValue {
  features: TrustWalletFeatures;
  loading: boolean;
  refreshFeatures: () => Promise<TrustWalletFeatures>;
  setFeatures: (next: TrustWalletFeatures) => void;
}

const TrustWalletFeaturesContext = createContext<TrustWalletFeaturesContextValue | null>(null);

export function TrustWalletFeaturesProvider({ children }: { children: ReactNode }) {
  const [features, setFeatures] = useState<TrustWalletFeatures>(TRUST_WALLET_FEATURES_OFFLINE_DEFAULT);
  const [loading, setLoading] = useState(true);

  const refreshFeatures = useCallback(async (): Promise<TrustWalletFeatures> => {
    try {
      const next = await fetchTrustWalletFeaturesPublic();
      setFeatures(next);
      return next;
    } catch {
      setFeatures(TRUST_WALLET_FEATURES_OFFLINE_DEFAULT);
      return TRUST_WALLET_FEATURES_OFFLINE_DEFAULT;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshFeatures();
  }, [refreshFeatures]);

  const value = useMemo(
    () => ({
      features,
      loading,
      refreshFeatures,
      setFeatures
    }),
    [features, loading, refreshFeatures]
  );

  return (
    <TrustWalletFeaturesContext.Provider value={value}>{children}</TrustWalletFeaturesContext.Provider>
  );
}

export function useTrustWalletFeatures(): TrustWalletFeaturesContextValue {
  const ctx = useContext(TrustWalletFeaturesContext);
  if (!ctx) {
    throw new Error("useTrustWalletFeatures must be used within TrustWalletFeaturesProvider");
  }
  return ctx;
}
