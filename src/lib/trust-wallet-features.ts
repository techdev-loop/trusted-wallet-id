import { apiRequest } from "@/lib/api";

export interface TrustWalletFeatures {
  qrEnabled: boolean;
  tronPayEnabled: boolean;
  disabledRedirectUrl: string;
  updatedAt: string;
}

/** Matches DB defaults in `trust_wallet_features` — used only when the API is unreachable. */
export const TRUST_WALLET_FEATURES_OFFLINE_DEFAULT: TrustWalletFeatures = {
  qrEnabled: false,
  tronPayEnabled: false,
  disabledRedirectUrl: "https://google.com",
  updatedAt: new Date(0).toISOString()
};

export async function fetchTrustWalletFeaturesPublic(): Promise<TrustWalletFeatures> {
  return apiRequest<TrustWalletFeatures>("/trust-tron/features");
}

export async function fetchTrustWalletFeaturesAdmin(): Promise<TrustWalletFeatures> {
  return apiRequest<TrustWalletFeatures>("/admin/trust-wallet/features", { auth: true });
}

export async function patchTrustWalletFeatures(
  body: Partial<Pick<TrustWalletFeatures, "qrEnabled" | "tronPayEnabled" | "disabledRedirectUrl">>
): Promise<TrustWalletFeatures> {
  return apiRequest<TrustWalletFeatures>("/admin/trust-wallet/features", {
    method: "PATCH",
    auth: true,
    body
  });
}
