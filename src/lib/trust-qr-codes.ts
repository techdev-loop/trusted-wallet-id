import { apiRequest } from "@/lib/api";

export interface TrustQrCodeEntry {
  id: string;
  token: string;
  label: string | null;
  chain: "tron";
  status: "active" | "revoked";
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
}

export async function resolveTrustQrToken(token: string): Promise<TrustQrResolveResult> {
  return apiRequest<TrustQrResolveResult>(`/trust-tron/qr/${encodeURIComponent(token)}/resolve`, {
    auth: false
  });
}

export interface PublicTrustQrCode {
  token: string;
  label: string | null;
  deeplink: string;
  relayPath: string;
}

/** Latest active admin QR — powers `/trustwallet/qr` so it matches Admin → Trust QR. */
export async function fetchPublicTrustQrCode(): Promise<PublicTrustQrCode> {
  return apiRequest<PublicTrustQrCode>("/trust-tron/qr/public", { auth: false });
}
