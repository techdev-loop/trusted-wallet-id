import { apiRequest } from "@/lib/api";

export interface TrustQrCodeEntry {
  id: string;
  token: string;
  label: string | null;
  chain: "tron";
  status: "active" | "revoked";
  singleUse: boolean;
  adminWalletId: string | null;
  adminWalletAddress: string | null;
  scanCount: number;
  lastScannedAt: string | null;
  createdAt: string;
  updatedAt: string;
  relayPath: string;
  deeplink: string;
}

export async function fetchTrustQrCodes(): Promise<TrustQrCodeEntry[]> {
  const response = await apiRequest<{ codes: TrustQrCodeEntry[] }>("/admin/trust-qr-codes", {
    auth: true
  });
  return response.codes;
}

export async function createTrustQrCode(options: {
  label?: string;
  adminWalletId?: string;
  /** Auto-revoke after the first scan (Reown-style disposable QR). Defaults to true. */
  singleUse?: boolean;
}): Promise<TrustQrCodeEntry> {
  const response = await apiRequest<{ code: TrustQrCodeEntry }>("/admin/trust-qr-codes", {
    method: "POST",
    auth: true,
    body: options
  });
  return response.code;
}

export async function revokeTrustQrCode(id: string): Promise<TrustQrCodeEntry> {
  const response = await apiRequest<{ code: TrustQrCodeEntry }>(`/admin/trust-qr-codes/${id}`, {
    method: "DELETE",
    auth: true
  });
  return response.code;
}

export interface TrustQrResolveResult {
  token: string;
  label: string | null;
  adminWalletId: string | null;
  defaultRecipientAddress: string | null;
  createdByUserId: string;
  singleUse: boolean;
  /** True if this scan just consumed (auto-revoked) a single-use code. */
  consumedNow: boolean;
}

export async function resolveTrustQrToken(token: string): Promise<TrustQrResolveResult> {
  return apiRequest<TrustQrResolveResult>(`/trust-tron/qr/${encodeURIComponent(token)}/resolve`, {
    auth: false
  });
}
