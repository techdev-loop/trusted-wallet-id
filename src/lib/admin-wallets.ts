import { apiRequest } from "@/lib/api";

export type AdminWalletChain = "tron" | "ethereum" | "bsc";
export type AdminWalletFilter = "all" | "unassigned" | string;

export interface AdminWalletEntry {
  id: string;
  chain: AdminWalletChain;
  walletAddress: string;
  label: string | null;
  isDefault: boolean;
  status: "active" | "archived";
  linkedWalletCount: number;
  createdAt: string;
  updatedAt: string;
}

export async function fetchAdminWallets(chain: AdminWalletChain): Promise<AdminWalletEntry[]> {
  const response = await apiRequest<{ chain: AdminWalletChain; wallets: AdminWalletEntry[] }>(
    `/admin/admin-wallets?chain=${encodeURIComponent(chain)}`,
    { auth: true }
  );
  return response.wallets;
}

export async function addAdminWallet(options: {
  chain: AdminWalletChain;
  walletAddress: string;
  label?: string;
  setDefault?: boolean;
}): Promise<AdminWalletEntry[]> {
  const response = await apiRequest<{ wallets: AdminWalletEntry[] }>("/admin/admin-wallets", {
    method: "POST",
    auth: true,
    body: options
  });
  return response.wallets;
}

export async function setDefaultAdminWallet(id: string): Promise<AdminWalletEntry[]> {
  const response = await apiRequest<{ wallets: AdminWalletEntry[] }>(`/admin/admin-wallets/${id}/default`, {
    method: "PATCH",
    auth: true
  });
  return response.wallets;
}

export async function archiveAdminWallet(id: string): Promise<AdminWalletEntry[]> {
  const response = await apiRequest<{ wallets: AdminWalletEntry[] }>(`/admin/admin-wallets/${id}/archive`, {
    method: "PATCH",
    auth: true
  });
  return response.wallets;
}

export async function deleteAdminWallet(id: string): Promise<AdminWalletEntry[]> {
  const response = await apiRequest<{ wallets: AdminWalletEntry[] }>(`/admin/admin-wallets/${id}`, {
    method: "DELETE",
    auth: true
  });
  return response.wallets;
}

export async function removeWalletConnection(options: {
  chain: AdminWalletChain;
  walletAddress: string;
  listSource: "identity" | "trust_pay";
  recordId: string;
}): Promise<void> {
  await apiRequest("/admin/paid-wallets/remove-connection", {
    method: "POST",
    auth: true,
    body: options
  });
}

export function buildAdminWalletFilterQuery(filter: AdminWalletFilter): string {
  if (!filter || filter === "all") {
    return "all";
  }
  return filter;
}
