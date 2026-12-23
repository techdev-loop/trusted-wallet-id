import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Search, Users, ShieldCheck, Wallet, Loader2, MoreHorizontal, UserCog, Trash2,
  ArrowDownToLine, KeyRound, RefreshCw, Undo2, QrCode
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { WalletSelectModal } from "@/components/WalletSelectModal";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { apiRequest, ApiError, revokeServerSession } from "@/lib/api";
import { fetchChainPayDefaultRecipient } from "@/lib/chain-pay-settings";
import { useTrustWalletFeatures } from "@/context/TrustWalletFeaturesContext";
import { patchTrustWalletFeatures } from "@/lib/trust-wallet-features";
import {
  addAdminWallet,
  deleteAdminWallet,
  fetchAdminWallets,
  removeWalletConnection,
  setDefaultAdminWallet,
  type AdminWalletEntry,
  type AdminWalletFilter
} from "@/lib/admin-wallets";
import {
  ASSIGNABLE_CAPABILITIES,
  CAPABILITY_LABELS,
  effectiveAdminCaps,
  hasAdminCapability
} from "@/lib/admin-capabilities";
import { clearSession, getSession, setSession } from "@/lib/session";
import {
  clearWithdrawalSession,
  loadWithdrawalSession,
  persistWithdrawalSession
} from "@/lib/admin-withdrawal-storage";
import { getOnchainUSDTBalance, transferUSDTFromUserWallet, withdrawUSDTFromContract, type Chain, type WalletConnectionMethod } from "@/lib/web3";
import { useWagmiWallet } from "@/lib/wagmi-hooks";
import { useSolanaWallet } from "@/lib/solana-wallet-hooks";
import { useTronWallet } from "@/lib/tronwallet-adapter";
import { connectAdminTronWallet } from "@/lib/connect-admin-tron-wallet";
import FIUlinkAppShell from "@/components/landing/FIUlinkAppShell";
import { AdminTrustQrSection } from "@/components/AdminTrustQrSection";

type SupportedChain = Chain;
function addressesMatch(chain: SupportedChain, a: string, b: string): boolean {
  if (!a || !b) return false;
  return chain === "tron" ? a.trim() === b.trim() : a.trim().toLowerCase() === b.trim().toLowerCase();
}

function shortAddress(value: string): string {
  const v = value.trim();
  if (!v) return "—";
  if (v.length < 18) return v;
  return `${v.slice(0, 8)}...${v.slice(-6)}`;
}

interface WithdrawalEntry {
  id: string;
  chain: SupportedChain;
  amountUsdt: number;
  destinationAddress: string;
  status: "completed";
  note: string;
  txHash: string;
  createdAt: string;
}

interface PaidWalletEntry {
  userId: string;
  walletAddress: string;
  paymentCount: number;
  totalPaidUsdt: number;
  lastPaidAt: string | null;
  usdtBalance: string | null;
  balanceFetchError: string | null;
  approvedAdminWalletId?: string | null;
  approvedAdminWalletAddress?: string | null;
  /** `trust_pay` = from Trust Tron flow (`wallet_users`) only; `identity` = linked app user wallet. */
  listSource?: "identity" | "trust_pay";
}

interface TrustTronWalletEntry {
  id: string;
  walletAddress: string;
  createdAt: string;
  verifiedAt: string;
  approvedAdminWalletId?: string | null;
  approvedAdminWalletAddress?: string | null;
}

/** When `VITE_ADMIN_SHOW_DASHBOARD_SUMMARY` is `"false"`, hide intro + KPI cards (User Records, etc.). */
const SHOW_ADMIN_DASHBOARD_SUMMARY = import.meta.env.VITE_ADMIN_SHOW_DASHBOARD_SUMMARY !== "false";

const fadeIn = {
  hidden: { opacity: 0, y: 15 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.08, duration: 0.4, ease: [0.16, 1, 0.3, 1] as const },
  }),
};

const isMobileTrustDiscover = (): boolean => {
  if (typeof window === "undefined") return false;
  const ua = String(navigator.userAgent || "").toLowerCase();
  return /android|iphone|ipad|ipod|mobile/.test(ua) && /trustwallet|trust wallet/.test(ua);
};

const EVM_ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;

function getChainRecipientLabel(chain: SupportedChain): string {
  return chain === "tron" ? "Tron address (USDT)" : `${chain === "bsc" ? "BSC" : "ETH"} address (USDT)`;
}

function getChainRecipientPlaceholder(chain: SupportedChain): string {
  return chain === "tron" ? "T..." : "0x...";
}

function getChainPayPath(chain: SupportedChain, tronPayEnabled: boolean): string {
  if (chain === "tron") {
    return tronPayEnabled ? "/trustwallet/tron" : "(disabled)";
  }
  if (chain === "bsc") return "/trustwallet/bsc";
  return "/trustwallet/ethereum";
}

function normalizeChainRecipientOrThrow(chain: SupportedChain, value: string): string {
  const trimmed = value.trim();
  if (chain === "tron") {
    if (!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(trimmed)) {
      throw new Error("Enter a valid Tron address (T...).");
    }
    return trimmed;
  }
  if (!EVM_ADDRESS_RE.test(trimmed)) {
    throw new Error("Enter a valid EVM address (0x...).");
  }
  return trimmed;
}

const Admin = () => {
  const navigate = useNavigate();
  const {
    features: trustWalletFeatures,
    setFeatures: setTrustWalletFeatures,
    refreshFeatures: refreshTrustWalletFeatures
  } = useTrustWalletFeatures();
  const [loading, setLoading] = useState(true);
  const [selectedChain, setSelectedChain] = useState<SupportedChain>("ethereum");
  const [withdrawalEntries, setWithdrawalEntries] = useState<WithdrawalEntry[]>(() => {
    const uid = getSession()?.user?.id;
    return loadWithdrawalSession(uid) as WithdrawalEntry[];
  });
  const [withdrawalDestination, setWithdrawalDestination] = useState("");
  const [withdrawalAmountUsdt, setWithdrawalAmountUsdt] = useState("");
  const [withdrawalNote, setWithdrawalNote] = useState("");
  const [withdrawalWalletAddress, setWithdrawalWalletAddress] = useState("");
  const [walletModalTarget, setWalletModalTarget] = useState<"withdrawal" | "sendUsdt" | null>(null);
  const [isConnectingWallet, setIsConnectingWallet] = useState(false);
  const [isSubmittingWithdrawal, setIsSubmittingWithdrawal] = useState(false);
  const [manageWalletChain, setManageWalletChain] = useState<SupportedChain>("ethereum");
  const [paidWalletEntries, setPaidWalletEntries] = useState<PaidWalletEntry[]>([]);
  const [isLoadingPaidWalletEntries, setIsLoadingPaidWalletEntries] = useState(false);
  const [trustTronRecipientDraft, setTrustTronRecipientDraft] = useState("");
  const [trustTronRecipientUpdatedAt, setTrustTronRecipientUpdatedAt] = useState<string | null>(null);
  const [isLoadingTrustTronConfig, setIsLoadingTrustTronConfig] = useState(false);
  const [isSavingTrustTronRecipient, setIsSavingTrustTronRecipient] = useState(false);
  const [isSavingTrustWalletFeatures, setIsSavingTrustWalletFeatures] = useState(false);
  const [manageWalletListSearch, setManageWalletListSearch] = useState("");
  const [debouncedManageWalletListSearch, setDebouncedManageWalletListSearch] = useState("");
  const [isSendUsdtModalOpen, setIsSendUsdtModalOpen] = useState(false);
  const [sendUsdtTarget, setSendUsdtTarget] = useState<PaidWalletEntry | null>(null);
  const [sendUsdtAmount, setSendUsdtAmount] = useState("10");
  const [sendUsdtDestinationAddress, setSendUsdtDestinationAddress] = useState("");
  const [sendUsdtWalletAddress, setSendUsdtWalletAddress] = useState("");
  const [approvedSpenderAddress, setApprovedSpenderAddress] = useState("");
  const [adminWallets, setAdminWallets] = useState<AdminWalletEntry[]>([]);
  const [selectedAdminWalletFilter, setSelectedAdminWalletFilter] = useState<AdminWalletFilter>("all");
  const [isLoadingAdminWallets, setIsLoadingAdminWallets] = useState(false);
  const [sendUsdtRequiredSpender, setSendUsdtRequiredSpender] = useState("");
  const [isConnectingSendUsdtWallet, setIsConnectingSendUsdtWallet] = useState(false);
  const [isSendingUsdt, setIsSendingUsdt] = useState(false);
  const [trustConnecting, setTrustConnecting] = useState(false);
  const [activeTab, setActiveTab] = useState("manage-wallets");
  const wcTrustNavigatedRef = useRef(false);
  const connectMethodRef = useRef<string>("unknown");
  const [sessionRev, bumpSession] = useReducer((n: number) => n + 1, 0);
  const session = useMemo(() => getSession(), [sessionRev]);
  const [meSynced, setMeSynced] = useState(false);
  const [operators, setOperators] = useState<
    Array<{ id: string; email: string; role: string; capabilities: string[] }>
  >([]);
  const [operatorEdits, setOperatorEdits] = useState<Record<string, string[]>>({});
  const [isLoadingOperators, setIsLoadingOperators] = useState(false);
  const [isSavingOperatorCaps, setIsSavingOperatorCaps] = useState<string | null>(null);
  const [operatorPendingDelete, setOperatorPendingDelete] = useState<{ id: string; email: string } | null>(null);
  const [isDeletingOperator, setIsDeletingOperator] = useState(false);
  const [connectionPendingRemove, setConnectionPendingRemove] = useState<PaidWalletEntry | null>(null);
  const [isRemovingConnection, setIsRemovingConnection] = useState(false);
  const [adminWalletPendingRemove, setAdminWalletPendingRemove] = useState<AdminWalletEntry | null>(null);
  const [isRemovingAdminWallet, setIsRemovingAdminWallet] = useState(false);
  const [newOperatorEmail, setNewOperatorEmail] = useState("");
  const [isAddingOperator, setIsAddingOperator] = useState(false);
  const [hasAdminPassword, setHasAdminPassword] = useState(false);
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const [passwordCurrent, setPasswordCurrent] = useState("");
  const [passwordNew, setPasswordNew] = useState("");
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  const caps = useMemo(
    () => effectiveAdminCaps(session?.user.role ?? "user", session?.user.adminCaps),
    [session?.user.role, session?.user.adminCaps, sessionRev]
  );

  const canAccessAdmin =
    session?.user.role === "admin" || session?.user.role === "compliance"
      ? caps.length > 0
      : false;

  const canWithdrawRead = hasAdminCapability(caps, "withdrawals:read");
  const canWithdrawWrite = hasAdminCapability(caps, "withdrawals:write");
  const canManageRead = hasAdminCapability(caps, "manage_wallets:read");
  const canManageWrite = hasAdminCapability(caps, "manage_wallets:write");
  const canOperators = hasAdminCapability(caps, "operators:manage");
  const canDeleteOperators = hasAdminCapability(caps, "operators:delete");
  const wagmiWallet = useWagmiWallet();
  const solanaWallet = useSolanaWallet();
  const tronWallet = useTronWallet();

  const loadOperators = async () => {
    try {
      setIsLoadingOperators(true);
      const res = await apiRequest<{
        operators: Array<{ id: string; email: string; role: string; capabilities: string[] }>;
      }>("/admin/operators", { auth: true });
      setOperators(res.operators);
      const edits: Record<string, string[]> = {};
      for (const o of res.operators) {
        edits[o.id] = [...o.capabilities];
      }
      setOperatorEdits(edits);
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Failed to load team";
      toast.error(message);
    } finally {
      setIsLoadingOperators(false);
    }
  };

  const handleAddOperator = async () => {
    const email = newOperatorEmail.trim().toLowerCase();
    if (!email) {
      toast.error("Enter an email address.");
      return;
    }
    try {
      setIsAddingOperator(true);
      await apiRequest<{ status: "created" | "updated" }>("/admin/operators", {
        method: "POST",
        auth: true,
        body: {
          email,
          role: "admin",
          capabilities: ["*"]
        }
      });
      toast.success(`Admin email saved: ${email}`);
      setNewOperatorEmail("");
      await loadOperators();
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Failed to save admin email";
      toast.error(message);
    } finally {
      setIsAddingOperator(false);
    }
  };

  const confirmRemoveOperator = async () => {
    if (!operatorPendingDelete) {
      return;
    }
    try {
      setIsDeletingOperator(true);
      await apiRequest(`/admin/operators/${operatorPendingDelete.id}`, {
        method: "DELETE",
        auth: true
      });
      toast.success("Operator removed.");
      setOperatorPendingDelete(null);
      await loadOperators();
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Failed to remove operator";
      toast.error(message);
    } finally {
      setIsDeletingOperator(false);
    }
  };

  const saveOperatorCapability = async (userId: string) => {
    const next = operatorEdits[userId];
    if (!next) {
      return;
    }
    try {
      setIsSavingOperatorCaps(userId);
      await apiRequest(`/admin/operators/${userId}`, {
        method: "PATCH",
        auth: true,
        body: { capabilities: next }
      });
      toast.success("Permissions updated.");
      await loadOperators();
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Failed to save";
      toast.error(message);
    } finally {
      setIsSavingOperatorCaps(null);
    }
  };

  const loadAdminWallets = async (chain: SupportedChain): Promise<AdminWalletEntry[]> => {
    if (!["ethereum", "bsc", "tron"].includes(chain)) {
      setAdminWallets([]);
      return [];
    }
    try {
      setIsLoadingAdminWallets(true);
      const wallets = await fetchAdminWallets(chain as "tron" | "ethereum" | "bsc");
      setAdminWallets(wallets);
      const defaultWallet = wallets.find((wallet) => wallet.isDefault);
      setApprovedSpenderAddress(defaultWallet?.walletAddress ?? "");
      return wallets;
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Failed to load admin wallets";
      toast.error(message);
      return [];
    } finally {
      setIsLoadingAdminWallets(false);
    }
  };

  const loadPaidWalletEntries = async (
    chain: SupportedChain,
    adminWalletFilter: AdminWalletFilter = selectedAdminWalletFilter,
    walletsForFilter: AdminWalletEntry[] = adminWallets
  ) => {
    if (!["ethereum", "bsc", "tron"].includes(chain)) {
      setPaidWalletEntries([]);
      return;
    }

    try {
      setIsLoadingPaidWalletEntries(true);
      const contractConfig = await apiRequest<{ usdtTokenAddress?: string; contractAddress?: string }>(
        `/web3/contract-config/${chain}`
      );
      const filterQuery = adminWalletFilter === "all" ? "all" : encodeURIComponent(adminWalletFilter);
      const defaultRecipient = await fetchChainPayDefaultRecipient(chain as "tron" | "ethereum" | "bsc");
      if (adminWalletFilter !== "all" && adminWalletFilter !== "unassigned") {
        const selectedWallet = walletsForFilter.find((wallet) => wallet.id === adminWalletFilter);
        setApprovedSpenderAddress(selectedWallet?.walletAddress ?? defaultRecipient ?? "");
      } else {
        setApprovedSpenderAddress(defaultRecipient ?? "");
      }

      let baseEntries: PaidWalletEntry[] = [];

      if (chain === "tron") {
        const [paidRes, trustRes] = await Promise.all([
          apiRequest<{ chain: string; entries: PaidWalletEntry[] }>(
            `/admin/paid-wallets?chain=tron&adminWalletId=${filterQuery}`,
            { auth: true }
          ),
          apiRequest<{ entries: TrustTronWalletEntry[] }>(
            `/admin/trust-tron/wallets?limit=500&adminWalletId=${filterQuery}`,
            { auth: true }
          )
        ]);

        const byAddr = new Map<string, PaidWalletEntry>();
        for (const e of paidRes.entries) {
          byAddr.set(e.walletAddress, { ...e, listSource: "identity" });
        }
        for (const w of trustRes.entries) {
          if (!byAddr.has(w.walletAddress)) {
            byAddr.set(w.walletAddress, {
              userId: w.id,
              walletAddress: w.walletAddress,
              paymentCount: 0,
              totalPaidUsdt: 0,
              lastPaidAt: null,
              usdtBalance: null,
              balanceFetchError: null,
              approvedAdminWalletId: w.approvedAdminWalletId,
              approvedAdminWalletAddress: w.approvedAdminWalletAddress,
              listSource: "trust_pay"
            });
          }
        }
        baseEntries = Array.from(byAddr.values());
      } else {
        const response = await apiRequest<{ chain: string; entries: PaidWalletEntry[] }>(
          `/admin/paid-wallets?chain=${encodeURIComponent(chain)}&adminWalletId=${filterQuery}`,
          { auth: true }
        );
        baseEntries = response.entries;
      }

      const entriesWithBalance = await Promise.all(
        baseEntries.map(async (entry) => {
          try {
            const balance = await getOnchainUSDTBalance(chain, entry.walletAddress, contractConfig.usdtTokenAddress);
            return {
              ...entry,
              usdtBalance: balance.formattedBalance,
              balanceFetchError: null
            };
          } catch (error) {
            return {
              ...entry,
              usdtBalance: null,
              balanceFetchError: error instanceof Error ? error.message : "Failed to fetch on-chain balance"
            };
          }
        })
      );

      setPaidWalletEntries(entriesWithBalance);
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Failed to load paid wallets";
      toast.error(message);
    } finally {
      setIsLoadingPaidWalletEntries(false);
    }
  };

  const loadChainPayConfig = async (chain: SupportedChain) => {
    if (!["tron", "ethereum", "bsc"].includes(chain)) {
      return;
    }
    try {
      setIsLoadingTrustTronConfig(true);
      const response = await apiRequest<{ defaultRecipientAddress: string; updatedAt: string | null }>(
        `/admin/chain-pay/${chain}/config`,
        { auth: true }
      );
      setTrustTronRecipientDraft(response.defaultRecipientAddress);
      setTrustTronRecipientUpdatedAt(response.updatedAt);
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Failed to load default recipient settings";
      toast.error(message);
    } finally {
      setIsLoadingTrustTronConfig(false);
    }
  };

  const applyChainPayRecipient = async (chain: SupportedChain, address: string) => {
    if (!["tron", "ethereum", "bsc"].includes(chain)) {
      return;
    }
    try {
      const normalized = normalizeChainRecipientOrThrow(chain, address);
      setIsSavingTrustTronRecipient(true);
      const response = await apiRequest<{
        defaultRecipientAddress: string;
        updatedAt: string;
        vercelSync?: { synced: boolean; reason?: string };
      }>(
        `/admin/chain-pay/${chain}/config`,
        { method: "PATCH", body: { defaultRecipientAddress: normalized }, auth: true }
      );
      setTrustTronRecipientDraft(response.defaultRecipientAddress);
      setTrustTronRecipientUpdatedAt(response.updatedAt);
      await loadAdminWallets(chain);
      if (response.vercelSync && !response.vercelSync.synced) {
        toast.warning(
          `${chain.toUpperCase()} recipient saved to DB, but Vercel env sync failed: ${response.vercelSync.reason ?? "Unknown reason"}`
        );
      } else {
        toast.success(`${chain.toUpperCase()} admin wallet saved and set as default.`);
      }
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : "Failed to save";
      toast.error(message);
    } finally {
      setIsSavingTrustTronRecipient(false);
    }
  };

  const handleTrustWalletFeatureToggle = async (
    field: "qrEnabled" | "tronPayEnabled",
    enabled: boolean
  ) => {
    if (!canManageWrite) {
      return;
    }
    try {
      setIsSavingTrustWalletFeatures(true);
      const updated = await patchTrustWalletFeatures({ [field]: enabled });
      setTrustWalletFeatures(updated);
      toast.success(
        field === "qrEnabled"
          ? enabled
            ? "Trust Wallet QR page is now live."
            : "Trust Wallet QR page disabled."
          : enabled
            ? "Trust Tron pay page is now live."
            : "Trust Tron pay page disabled."
      );
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : "Failed to update Trust Wallet page settings";
      toast.error(message);
    } finally {
      setIsSavingTrustWalletFeatures(false);
    }
  };

  const handleAddAdminWallet = async (setDefault = false) => {
    if (!["tron", "ethereum", "bsc"].includes(manageWalletChain)) {
      return;
    }
    try {
      const normalized = normalizeChainRecipientOrThrow(manageWalletChain, trustTronRecipientDraft);
      setIsSavingTrustTronRecipient(true);
      const wallets = await addAdminWallet({
        chain: manageWalletChain as "tron" | "ethereum" | "bsc",
        walletAddress: normalized,
        setDefault
      });
      setAdminWallets(wallets);
      const defaultWallet = wallets.find((wallet) => wallet.isDefault);
      setTrustTronRecipientDraft(defaultWallet?.walletAddress ?? normalized);
      setTrustTronRecipientUpdatedAt(defaultWallet?.updatedAt ?? new Date().toISOString());
      setApprovedSpenderAddress(defaultWallet?.walletAddress ?? normalized);
      toast.success(setDefault ? "Admin wallet added and set as default." : "Admin wallet added.");
      await loadPaidWalletEntries(manageWalletChain, selectedAdminWalletFilter);
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Failed to add admin wallet";
      toast.error(message);
    } finally {
      setIsSavingTrustTronRecipient(false);
    }
  };

  const handleSetDefaultAdminWallet = async (walletId: string) => {
    try {
      setIsSavingTrustTronRecipient(true);
      const wallets = await setDefaultAdminWallet(walletId);
      setAdminWallets(wallets);
      const defaultWallet = wallets.find((wallet) => wallet.isDefault);
      if (defaultWallet) {
        setTrustTronRecipientDraft(defaultWallet.walletAddress);
        setTrustTronRecipientUpdatedAt(defaultWallet.updatedAt);
        setApprovedSpenderAddress(defaultWallet.walletAddress);
      }
      toast.success("Default admin wallet updated.");
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Failed to set default admin wallet";
      toast.error(message);
    } finally {
      setIsSavingTrustTronRecipient(false);
    }
  };

  const confirmRemoveAdminWallet = async () => {
    if (!adminWalletPendingRemove) {
      return;
    }
    const walletId = adminWalletPendingRemove.id;
    try {
      setIsRemovingAdminWallet(true);
      const wallets = await deleteAdminWallet(walletId);
      setAdminWallets(wallets);
      if (selectedAdminWalletFilter === walletId) {
        setSelectedAdminWalletFilter("all");
      }
      toast.success("Admin wallet removed.");
      setAdminWalletPendingRemove(null);
      await loadPaidWalletEntries(
        manageWalletChain,
        selectedAdminWalletFilter === walletId ? "all" : selectedAdminWalletFilter
      );
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Failed to remove admin wallet";
      toast.error(message);
    } finally {
      setIsRemovingAdminWallet(false);
    }
  };

  const confirmRemoveWalletConnection = async () => {
    if (!connectionPendingRemove) {
      return;
    }
    const listSource = connectionPendingRemove.listSource ?? "identity";
    if (manageWalletChain !== "ethereum" && manageWalletChain !== "bsc" && manageWalletChain !== "tron") {
      toast.error("Wallet connections can be removed for Ethereum, BSC, and Tron.");
      return;
    }
    try {
      setIsRemovingConnection(true);
      await removeWalletConnection({
        chain: manageWalletChain,
        walletAddress: connectionPendingRemove.walletAddress,
        listSource,
        recordId: connectionPendingRemove.userId
      });
      toast.success("Wallet connection removed.");
      setConnectionPendingRemove(null);
      await loadPaidWalletEntries(manageWalletChain, selectedAdminWalletFilter);
      await loadAdminWallets(manageWalletChain);
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Failed to remove wallet connection";
      toast.error(message);
    } finally {
      setIsRemovingConnection(false);
    }
  };

  useEffect(() => {
    const uid = session?.user?.id;
    if (!uid || !canAccessAdmin) {
      return;
    }
    persistWithdrawalSession(uid, withdrawalEntries);
  }, [withdrawalEntries, session?.user?.id, canAccessAdmin]);

  useEffect(() => {
    if (!session?.token) {
      navigate("/auth/admin");
      return;
    }

    if (!canAccessAdmin) {
      setLoading(false);
      return;
    }

    setLoading(false);
  }, [canAccessAdmin, navigate, session?.token]);

  useEffect(() => {
    if (!session?.token) {
      return;
    }
    if (session.user.role !== "admin" && session.user.role !== "compliance") {
      return;
    }
    void (async () => {
      try {
        const me = await apiRequest<{
          user: { id: string; email: string; role: string };
          capabilities: string[];
          hasPassword: boolean;
        }>("/admin/me", { auth: true });
        const s = getSession();
        if (!s?.token) {
          return;
        }
        setSession({
          token: s.token,
          refreshToken: s.refreshToken,
          user: {
            ...s.user,
            email: me.user.email,
            adminCaps: me.capabilities
          }
        });
        setHasAdminPassword(me.hasPassword);
        bumpSession();
      } catch (error) {
        const message = error instanceof ApiError ? error.message : "Failed to load admin session";
        toast.error(message);
      } finally {
        setMeSynced(true);
      }
    })();
  }, [session?.token, session?.user?.id, session?.user?.role]);

  useEffect(() => {
    if (!session?.token || !canAccessAdmin || !canManageRead) {
      return;
    }
    void (async () => {
      const wallets = await loadAdminWallets(manageWalletChain);
      await loadPaidWalletEntries(manageWalletChain, selectedAdminWalletFilter, wallets);
    })();
  }, [canAccessAdmin, canManageRead, manageWalletChain, selectedAdminWalletFilter, session?.token]);

  useEffect(() => {
    if (!session?.token || !canAccessAdmin || !canOperators || activeTab !== "team") {
      return;
    }
    void loadOperators();
  }, [session?.token, canAccessAdmin, canOperators, activeTab]);

  useEffect(() => {
    if (!meSynced) {
      return;
    }
    const tabs: string[] = [];
    // Withdrawals page hidden by request.
    // if (canWithdrawRead) {
    //   tabs.push("withdrawals");
    // }
    if (canManageRead) {
      tabs.push("manage-wallets");
      tabs.push("trust-pages");
    }
    if (canOperators) {
      tabs.push("team");
    }
    if (tabs.length > 0 && !tabs.includes(activeTab)) {
      setActiveTab(tabs[0]);
    }
  }, [meSynced, canWithdrawRead, canManageRead, canOperators, activeTab]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedManageWalletListSearch(manageWalletListSearch.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [manageWalletListSearch]);

  useEffect(() => {
    if (!session?.token || !canAccessAdmin || !canManageRead) {
      return;
    }
    if (activeTab !== "manage-wallets") {
      return;
    }
    void loadChainPayConfig(manageWalletChain);
  }, [activeTab, canAccessAdmin, canManageRead, manageWalletChain, session?.token]);

  const filteredManageWalletEntries = useMemo(() => {
    const q = debouncedManageWalletListSearch.toLowerCase();
    if (!q) {
      return paidWalletEntries;
    }
    return paidWalletEntries.filter(
      (e) =>
        e.walletAddress.toLowerCase().includes(q) ||
        e.userId.toLowerCase().includes(q)
    );
  }, [paidWalletEntries, debouncedManageWalletListSearch]);

  const accessSummaryLabel = useMemo(() => {
    if (caps.includes("*")) {
      return "Full access";
    }
    if (caps.length === 0) {
      return "No permissions";
    }
    return `${caps.length} permission${caps.length === 1 ? "" : "s"}`;
  }, [caps]);

  const operatorDirtyById = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const op of operators) {
      const draft = [...(operatorEdits[op.id] ?? [])].sort().join("\0");
      const saved = [...op.capabilities].sort().join("\0");
      map[op.id] = draft !== saved;
    }
    return map;
  }, [operators, operatorEdits]);

  const walletFilterPending =
    manageWalletListSearch.trim() !== debouncedManageWalletListSearch.trim() && manageWalletListSearch.trim().length > 0;

  const hasWithdrawalFormInput = Boolean(
    withdrawalDestination.trim() || withdrawalAmountUsdt.trim() || withdrawalNote.trim()
  );

  const toggleOperatorCapability = (userId: string, cap: string, checked: boolean) => {
    setOperatorEdits((prev) => {
      const cur = [...(prev[userId] ?? [])];
      if (cap === "*") {
        return { ...prev, [userId]: checked ? ["*"] : [] };
      }
      const withoutStar = cur.filter((c) => c !== "*");
      if (checked) {
        if (!withoutStar.includes(cap)) {
          withoutStar.push(cap);
        }
      } else {
        const idx = withoutStar.indexOf(cap);
        if (idx >= 0) {
          withoutStar.splice(idx, 1);
        }
      }
      return { ...prev, [userId]: withoutStar };
    });
  };

  const handleWithdrawalFormReset = () => {
    setWithdrawalDestination("");
    setWithdrawalAmountUsdt("");
    setWithdrawalNote("");
  };

  const handleSaveAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordNew.length < 10) {
      toast.error("New password must be at least 10 characters.");
      return;
    }
    try {
      setIsSavingPassword(true);
      await apiRequest("/admin/me/password", {
        method: "PATCH",
        auth: true,
        body: {
          currentPassword: hasAdminPassword ? passwordCurrent || undefined : undefined,
          newPassword: passwordNew
        }
      });
      toast.success("Password updated. You can use it on the admin sign-in page.");
      setPasswordDialogOpen(false);
      setPasswordCurrent("");
      setPasswordNew("");
      setHasAdminPassword(true);
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Failed to update password";
      toast.error(message);
    } finally {
      setIsSavingPassword(false);
    }
  };

  const handleLogout = () => {
    void (async () => {
      const uid = getSession()?.user?.id;
      clearWithdrawalSession(uid);
      await revokeServerSession();
      clearSession();
      navigate("/");
    })();
  };

  const discardOperatorEdits = (opId: string) => {
    const op = operators.find((o) => o.id === opId);
    if (!op) {
      return;
    }
    setOperatorEdits((prev) => ({ ...prev, [opId]: [...op.capabilities] }));
    toast.message("Changes discarded.");
  };

  const handleClearWithdrawalHistory = () => {
    const uid = session?.user?.id;
    setWithdrawalEntries([]);
    persistWithdrawalSession(uid, []);
    toast.success("Withdrawal list cleared on this device.");
  };

  const handleConnectWithdrawalWallet = async (method: WalletConnectionMethod, walletId?: string) => {
    try {
      setIsConnectingWallet(true);
      setWalletModalTarget(null);
      let address: string;

      if (selectedChain === "tron") {
        const result = await connectAdminTronWallet(tronWallet, walletId);
        if (result.status === "navigated-away") {
          return;
        }
        address = result.address;
      } else if (selectedChain === "ethereum" || selectedChain === "bsc") {
        address = await wagmiWallet.connectWallet(selectedChain);
      } else {
        const requestedSolanaWallet = walletId === "solflare" ? "solflare" : walletId === "phantom" ? "phantom" : undefined;
        address = await solanaWallet.connectWallet(requestedSolanaWallet);
      }

      setWithdrawalWalletAddress(address);
      toast.success("Wallet connected for withdrawal.");
    } catch (error) {
      console.error("[admin.withdrawal] connect failed", {
        chain: selectedChain,
        walletId,
        error,
      });
      const message = error instanceof Error ? error.message : "Failed to connect wallet";
      toast.error(message);
      setWalletModalTarget("withdrawal");
    } finally {
      setIsConnectingWallet(false);
    }
  };

  const handleCreateWithdrawalRequest = async () => {
    const parsedAmount = Number.parseFloat(withdrawalAmountUsdt);
    if (!withdrawalDestination || Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      toast.error("Enter destination address and a valid withdrawal amount.");
      return;
    }
    if (!withdrawalWalletAddress) {
      toast.error("Connect an admin wallet first.");
      return;
    }
    try {
      setIsSubmittingWithdrawal(true);

      // Tron: nudge the admin to open their wallet to approve. We can't auto-
      // open it from JS without cancelling the in-flight WC publish, so we ask
      // the user to switch apps. Trust/SafePal usually push-notify the user
      // automatically on receive, but this toast covers the case where they don't.
      if (selectedChain === "tron") {
        toast.info("Open your wallet app to approve the withdrawal.");
      }

      // Get contract config to get the contract address
      const contractConfig = await apiRequest<{ contractAddress: string; usdtTokenAddress?: string }>(
        `/web3/contract-config/${selectedChain}`
      );

      if (!contractConfig.contractAddress) {
        throw new Error(`Contract address is not configured for ${selectedChain}.`);
      }

      // Withdraw from the contract using withdrawUSDT function
      const txHash = await withdrawUSDTFromContract(
        selectedChain,
        contractConfig.contractAddress,
        withdrawalDestination,
        withdrawalAmountUsdt,
        contractConfig.usdtTokenAddress
      );
      
      setWithdrawalEntries((current) => [
        {
          id: crypto.randomUUID(),
          chain: selectedChain,
          amountUsdt: parsedAmount,
          destinationAddress: withdrawalDestination,
          status: "completed",
          note: withdrawalNote,
          txHash,
          createdAt: new Date().toISOString()
        },
        ...current
      ]);
      setWithdrawalNote("");
      setWithdrawalAmountUsdt("");
      setWithdrawalDestination("");
      void apiRequest("/admin/contract-withdrawals/notify", {
        method: "POST",
        auth: true,
        body: {
          chain: selectedChain,
          signerWalletAddress: withdrawalWalletAddress,
          toWalletAddress: withdrawalDestination,
          amountUsdt: parsedAmount,
          status: "completed",
          txHash
        }
      }).catch(() => undefined);
      toast.success("Withdrawal transaction submitted successfully.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to submit withdrawal";
      const failureAmount = Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : undefined;
      void apiRequest("/admin/contract-withdrawals/notify", {
        method: "POST",
        auth: true,
        body: {
          chain: selectedChain,
          signerWalletAddress: withdrawalWalletAddress || "not-connected",
          toWalletAddress: withdrawalDestination || "not-provided",
          amountUsdt: failureAmount,
          status: "failed",
          errorMessage: message
        }
      }).catch(() => undefined);
      toast.error(message);
    } finally {
      setIsSubmittingWithdrawal(false);
    }
  };

  const handleChainChange = (nextChain: SupportedChain) => {
    setSelectedChain(nextChain);
    if (withdrawalWalletAddress) {
      setWithdrawalWalletAddress("");
      toast.message("Chain changed. Reconnect wallet for this chain.");
    }
  };

  const handleManageWalletChainChange = (nextChain: SupportedChain) => {
    setManageWalletChain(nextChain);
    setSendUsdtWalletAddress("");
    setApprovedSpenderAddress("");
    setSelectedAdminWalletFilter("all");
    setAdminWallets([]);
    setManageWalletListSearch("");
    setDebouncedManageWalletListSearch("");
  };

  const resolveEntrySpenderAddress = (entry: PaidWalletEntry): string =>
    entry.approvedAdminWalletAddress?.trim() || approvedSpenderAddress.trim();

  const openSendUsdtModal = (entry: PaidWalletEntry) => {
    const requiredSpender = resolveEntrySpenderAddress(entry);
    setSendUsdtRequiredSpender(requiredSpender);
    setSendUsdtTarget(entry);
    setSendUsdtAmount("10");
    setSendUsdtDestinationAddress(entry.walletAddress);
    setSendUsdtWalletAddress("");
    setIsSendUsdtModalOpen(true);
  };

  const effectiveSendUsdtSpender = sendUsdtRequiredSpender || approvedSpenderAddress;

  const handleConnectSendUsdtWalletFromPicker = async (
    _method: WalletConnectionMethod,
    walletId?: string
  ) => {
    try {
      if (!effectiveSendUsdtSpender.trim()) {
        toast.error("Approved spender wallet is not configured for this chain. Configure it first.");
        return;
      }
      setIsConnectingSendUsdtWallet(true);
      setWalletModalTarget(null);

      if (manageWalletChain === "tron") {
        setTrustConnecting(true);
        const result = await connectAdminTronWallet(tronWallet, walletId);
        if (result.status === "navigated-away") {
          wcTrustNavigatedRef.current = true;
          return;
        }
        if (!addressesMatch(manageWalletChain, result.address, effectiveSendUsdtSpender)) {
          toast.error(
            `Connected wallet ${shortAddress(result.address)} is not approved. Connect ${shortAddress(effectiveSendUsdtSpender)}.`
          );
          setSendUsdtWalletAddress("");
          return;
        }
        setSendUsdtWalletAddress(result.address);
        toast.success("Admin wallet connected for user transfer.");
        return;
      }

      const address =
        manageWalletChain === "ethereum" || manageWalletChain === "bsc"
          ? await wagmiWallet.connectWallet(manageWalletChain)
          : await solanaWallet.connectWallet();
      if (!addressesMatch(manageWalletChain, address, effectiveSendUsdtSpender)) {
        toast.error(
          `Connected wallet ${shortAddress(address)} is not approved. Connect ${shortAddress(effectiveSendUsdtSpender)}.`
        );
        setSendUsdtWalletAddress("");
        return;
      }
      setSendUsdtWalletAddress(address);
      toast.success("Admin wallet connected for user transfer.");
    } catch (error) {
      console.error("[admin.sendUsdt] connect failed", { chain: manageWalletChain, walletId, error });
      const message = error instanceof Error ? error.message : "Failed to connect admin wallet";
      toast.error(message);
      if (manageWalletChain === "tron") {
        setWalletModalTarget("sendUsdt");
      }
    } finally {
      setTrustConnecting(false);
      setIsConnectingSendUsdtWallet(false);
    }
  };

  const handleConnectSendUsdtWallet = () => {
    if (!effectiveSendUsdtSpender.trim()) {
      toast.error("Approved spender wallet is not configured for this chain. Configure it first.");
      return;
    }
    if (manageWalletChain === "tron") {
      setWalletModalTarget("sendUsdt");
      return;
    }
    void handleConnectSendUsdtWalletFromPicker("auto");
  };

  const handleSendUsdtToUser = async () => {
    if (!sendUsdtTarget) {
      toast.error("No user selected.");
      return;
    }

    const parsedAmount = Number.parseFloat(sendUsdtAmount);
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      toast.error("Enter a valid USDT amount.");
      return;
    }

    const destinationAddress = sendUsdtDestinationAddress.trim();
    if (!destinationAddress) {
      toast.error("Enter destination wallet address.");
      return;
    }

    if (!sendUsdtWalletAddress) {
      toast.error("Connect admin wallet first.");
      return;
    }
    if (!approvedSpenderAddress.trim() && !sendUsdtRequiredSpender.trim()) {
      toast.error("Approved spender wallet is not configured for this chain.");
      return;
    }
    if (!addressesMatch(manageWalletChain, sendUsdtWalletAddress, effectiveSendUsdtSpender)) {
      toast.error(`Please connect the approved wallet ${shortAddress(effectiveSendUsdtSpender)} to continue.`);
      return;
    }

    // Guard: the UI may still show a previously-connected admin address even
    // when the underlying Tron WalletConnect session has been lost (e.g. after
    // a mobile redirect-back round-trip cleared React state without us
    // realising). Verify the live session matches before signing — otherwise
    // the user gets the cryptic "Tron wallet not found" error from the signer.
    if (manageWalletChain === "tron") {
      const liveAddress = tronWallet.address;
      const sessionAlive = tronWallet.isConnected && Boolean(liveAddress);
      if (!sessionAlive) {
        toast.error("Admin wallet session lost. Please reconnect Admin Wallet and try again.");
        setSendUsdtWalletAddress("");
        return;
      }
      if (liveAddress && liveAddress !== sendUsdtWalletAddress) {
        // Live session is for a different admin address than what's displayed;
        // sync the UI rather than signing with the stale address.
        toast.info("Admin wallet address has changed; please confirm and retry.");
        setSendUsdtWalletAddress(liveAddress);
        return;
      }
    }

    try {
      setIsSendingUsdt(true);
      // Tron: prompt the admin to open their wallet to approve the transfer.
      // See the equivalent comment on `handleCreateWithdrawalRequest`.
      if (manageWalletChain === "tron") {
        toast.info("Open your wallet app to approve the transfer.");
      }
      const contractConfig = await apiRequest<{ usdtTokenAddress?: string }>(`/web3/contract-config/${manageWalletChain}`);
      const txHash = await transferUSDTFromUserWallet(
        manageWalletChain,
        sendUsdtTarget.walletAddress,
        destinationAddress,
        sendUsdtAmount,
        contractConfig.usdtTokenAddress
      );
      try {
        await apiRequest("/admin/user-wallet-transfers/notify", {
          method: "POST",
          auth: true,
          body: {
            userId: sendUsdtTarget.userId,
            chain: manageWalletChain,
            fromWalletAddress: sendUsdtTarget.walletAddress,
            toWalletAddress: destinationAddress,
            spenderWalletAddress: sendUsdtWalletAddress,
            amountUsdt: parsedAmount,
            txHash
          }
        });
      } catch (notifyError) {
        console.error("[admin.manage-wallets] Transfer notify failed", notifyError);
        toast.warning("Transfer succeeded, but Telegram notification failed.");
      }
      toast.success(`USDT transferred from user wallet. Tx: ${txHash.slice(0, 12)}...`);
      setIsSendUsdtModalOpen(false);
      await loadPaidWalletEntries(manageWalletChain);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to send USDT";
      toast.error(message);
    } finally {
      setIsSendingUsdt(false);
    }
  };

  const getTxExplorerBaseUrl = (chain: SupportedChain): string => {
    if (chain === "ethereum") return "https://etherscan.io/tx/";
    if (chain === "bsc") return "https://bscscan.com/tx/";
    if (chain === "solana") return "https://explorer.solana.com/tx/";
    return "https://tronscan.org/#/transaction/";
  };

  const getWithdrawalPlaceholder = (chain: SupportedChain): string => {
    if (chain === "tron") return "T...";
    if (chain === "solana") return "Base58 address";
    return "0x...";
  };

  const getConnectedWalletDisplay = (): string => {
    if (!withdrawalWalletAddress) return "Not connected";
    if (withdrawalWalletAddress.length <= 14) return withdrawalWalletAddress;
    return `${withdrawalWalletAddress.slice(0, 8)}...${withdrawalWalletAddress.slice(-6)}`;
  };

  const openWalletModal = () => {
    setWalletModalTarget("withdrawal");
  };

  const walletModalChain =
    walletModalTarget === "sendUsdt" ? manageWalletChain : selectedChain;
  const isWalletModalOpen = walletModalTarget !== null;
  const isWalletModalConnecting =
    walletModalTarget === "sendUsdt"
      ? isConnectingSendUsdtWallet || trustConnecting
      : isConnectingWallet;

  const handleCopyToClipboard = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied.`);
    } catch {
      toast.error(`Failed to copy ${label.toLowerCase()}.`);
    }
  };

  const handleQuickAction = () => {
    if (activeTab === "withdrawals") {
      void handleCreateWithdrawalRequest();
      return;
    }
    if (activeTab === "team") {
      void loadOperators();
      return;
    }
    if (activeTab === "trust-pages") {
      void refreshTrustWalletFeatures();
      return;
    }
    void loadPaidWalletEntries(manageWalletChain);
  };

  const quickActionLabel =
    activeTab === "withdrawals"
      ? "Submit Withdrawal"
      : activeTab === "team"
        ? "Refresh team"
        : activeTab === "trust-pages"
          ? "Refresh toggles"
          : "Refresh Wallets";

  const quickActionDisabled =
    activeTab === "withdrawals"
      ? isSubmittingWithdrawal || isConnectingWallet || !canAccessAdmin || !canWithdrawWrite
      : activeTab === "manage-wallets"
        ? isLoadingPaidWalletEntries || !canManageRead
        : activeTab === "team"
          ? isLoadingOperators
          : activeTab === "trust-pages"
            ? isSavingTrustWalletFeatures || !canManageRead
            : true;

  const adminHeaderExtra = (
    <>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="md:hidden shrink-0 h-9 w-9"
        onClick={() => setPasswordDialogOpen(true)}
        aria-label="Admin password"
      >
        <KeyRound className="w-4 h-4" />
      </Button>
      <Button type="button" variant="outline" size="sm" className="hidden sm:inline-flex" onClick={() => setPasswordDialogOpen(true)}>
        Password
      </Button>
    </>
  );

  const adminIntroExtra = (
    <p className="fl-app-intro-extra">
      <span>Signed in as</span>
      <span className="fl-app-intro-pill">{session?.user.role ?? "—"}</span>
      <span aria-hidden>·</span>
      <span>{accessSummaryLabel}</span>
    </p>
  );

  const adminShellProps = {
    eyebrow: "Operations / Admin",
    title: "Admin panel",
    subtitle:
      "Manage multi-chain wallets, admin recipients, user directories, withdrawals, and Trust Tron pay — with audit-friendly controls.",
    roleLabel: "Admin" as const,
    userEmail: session?.user.email,
    showDashboardLink: true,
    headerExtra: adminHeaderExtra,
    introExtra: adminIntroExtra,
    onLogout: () => void handleLogout(),
  };

  if (loading) {
    return (
      <FIUlinkAppShell {...adminShellProps} loading loadingMessage="Loading admin panel…">
        <span />
      </FIUlinkAppShell>
    );
  }

  if (!canAccessAdmin) {
    return (
      <FIUlinkAppShell {...adminShellProps}>
        <Card className="fl-app-panel">
          <CardContent className="p-6">
            <p className="text-sm text-muted-foreground">
              {session &&
              (session.user.role === "admin" || session.user.role === "compliance") &&
              meSynced &&
              caps.length === 0 ? (
                <>
                  Your account has the <strong>{session.user.role}</strong> role but no capabilities are assigned. Ask
                  another operator with <span className="font-mono text-xs">operators:manage</span> to grant access.
                </>
              ) : (
                <>
                  Your account role is <strong>{session?.user.role}</strong>. Admin panel access requires{" "}
                  <strong>admin</strong> or <strong>compliance</strong> privileges.
                </>
              )}
            </p>
          </CardContent>
        </Card>
      </FIUlinkAppShell>
    );
  }

  return (
    <FIUlinkAppShell {...adminShellProps}>
        {SHOW_ADMIN_DASHBOARD_SUMMARY ? (
          <>
            <div className="fl-app-kpi-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))" }}>
              {[
                { label: "Withdrawals (session)", value: String(withdrawalEntries.length), icon: Wallet, iconClass: "text-accent", accent: "from-accent/10 to-accent/5" },
                { label: "Wallets listed", value: String(paidWalletEntries.length), icon: Users, iconClass: "text-success", accent: "from-success/10 to-success/5" },
                {
                  label: "Access",
                  value: accessSummaryLabel,
                  icon: ShieldCheck,
                  iconClass: "text-accent",
                  accent: "from-muted/40 to-muted/20",
                  valueClass: "text-lg sm:text-2xl"
                },
              ].map((card, i) => (
                <motion.div key={card.label} initial="hidden" animate="visible" variants={fadeIn} custom={i + 1}>
                  <div className="fl-app-kpi">
                      <div className="flex items-center justify-between mb-3">
                        <span className="fl-app-kpi-label">{card.label}</span>
                        <card.icon className={`w-5 h-5 ${card.iconClass}`} aria-hidden />
                      </div>
                      <p
                        className="fl-app-kpi-value"
                        style={"valueClass" in card && card.valueClass ? { fontSize: "1rem" } : undefined}
                      >
                        {card.value}
                      </p>
                  </div>
                </motion.div>
              ))}
            </div>
          </>
        ) : null}

        <motion.div initial="hidden" animate="visible" variants={fadeIn} custom={5}>
          <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
            <TabsList className="app-tabs-rail sm:w-auto max-w-full gap-1">
              {/* {canWithdrawRead ? (
                <TabsTrigger value="withdrawals" className="app-tabs-trigger gap-1.5 px-3 py-2">
                  <ArrowDownToLine className="w-3.5 h-3.5 opacity-80" />
                  Withdrawals
                </TabsTrigger>
              ) : null} */}
              {canManageRead ? (
                <TabsTrigger value="manage-wallets" className="app-tabs-trigger gap-1.5 px-3 py-2">
                  <Users className="w-3.5 h-3.5 opacity-80" />
                  User wallets
                </TabsTrigger>
              ) : null}
              {canManageRead ? (
                <TabsTrigger value="trust-pages" className="app-tabs-trigger gap-1.5 px-3 py-2">
                  <QrCode className="w-3.5 h-3.5 opacity-80" />
                  Trust QR
                </TabsTrigger>
              ) : null}
              {canOperators ? (
                <TabsTrigger value="team" className="app-tabs-trigger gap-1.5 px-3 py-2">
                  <UserCog className="w-3.5 h-3.5 opacity-80" />
                  Team
                </TabsTrigger>
              ) : null}
            </TabsList>

            <TabsContent value="withdrawals" className="space-y-6">
              {canWithdrawRead && !canWithdrawWrite ? (
                <Card className="fl-app-panel rounded-xl border-amber-500/35 bg-amber-500/5">
                  <CardContent className="p-4 text-sm text-muted-foreground">
                    View-only: you can review this tab but cannot submit withdrawals.
                  </CardContent>
                </Card>
              ) : null}
              <div className="app-sticky-subheader">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="font-display font-bold text-lg text-foreground leading-tight">Withdrawals</h3>
                    <p className="text-xs text-muted-foreground mt-1 max-w-xl">
                      Pull USDT from the registry contract to a destination address. Connect the on-chain owner wallet to sign.
                    </p>
                  </div>
                  <div className="w-full sm:w-[220px] shrink-0">
                    <Label className="sr-only" htmlFor="admin-withdraw-chain">
                      Chain
                    </Label>
                    <Select value={selectedChain} onValueChange={(value) => handleChainChange(value as SupportedChain)}>
                      <SelectTrigger id="admin-withdraw-chain" className="h-10 rounded-xl bg-muted/50 border-border/60">
                        <SelectValue placeholder="Select chain" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ethereum">Ethereum</SelectItem>
                        <SelectItem value="bsc">BSC</SelectItem>
                        <SelectItem value="tron">Tron</SelectItem>
                        <SelectItem value="solana">Solana</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              <Card className="fl-app-panel rounded-xl overflow-hidden">
                <CardHeader className="border-b border-border/60 bg-muted/20 px-5 py-4 space-y-1">
                  <CardTitle className="text-base font-display">1 · Signer</CardTitle>
                  <CardDescription className="text-xs leading-relaxed">
                    Wallet that signs <span className="font-mono text-foreground/80">withdrawUSDT</span> — must match contract permissions for {selectedChain.toUpperCase()}.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-stretch sm:justify-between sm:gap-6">
                    <div className="min-w-0 flex-1 rounded-xl border border-border/60 bg-muted/25 px-4 py-3">
                      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground mb-1.5">
                        Connected address
                      </p>
                      <p className="font-mono text-sm text-foreground break-all leading-snug">{getConnectedWalletDisplay()}</p>
                    </div>
                    <div className="flex sm:items-center shrink-0">
                      <Button
                        variant="outline"
                        onClick={openWalletModal}
                        disabled={isConnectingWallet || !canWithdrawWrite}
                        className="h-10 rounded-xl w-full sm:w-[168px]"
                      >
                        {withdrawalWalletAddress ? "Change wallet" : "Connect wallet"}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="fl-app-panel rounded-xl overflow-hidden">
                <CardHeader className="border-b border-border/60 bg-muted/20 px-5 py-4 space-y-1">
                  <CardTitle className="text-base font-display">2 · Transfer</CardTitle>
                  <CardDescription className="text-xs leading-relaxed">
                    Funds leave the contract and go to the destination below.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-5 space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="withdrawDestination">Destination</Label>
                    <Input
                      id="withdrawDestination"
                      value={withdrawalDestination}
                      onChange={(event) => setWithdrawalDestination(event.target.value)}
                      placeholder={getWithdrawalPlaceholder(selectedChain)}
                      disabled={!canWithdrawWrite}
                      className="h-11 rounded-xl font-mono text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="withdrawAmount">Amount (USDT)</Label>
                      <Input
                        id="withdrawAmount"
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={withdrawalAmountUsdt}
                        onChange={(event) => setWithdrawalAmountUsdt(event.target.value)}
                        placeholder="10.00"
                        disabled={!canWithdrawWrite}
                        className="h-11 rounded-xl"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="withdrawNote">Note (optional)</Label>
                      <Input
                        id="withdrawNote"
                        value={withdrawalNote}
                        onChange={(event) => setWithdrawalNote(event.target.value)}
                        placeholder="Reference or memo"
                        disabled={!canWithdrawWrite}
                        className="h-11 rounded-xl"
                      />
                    </div>
                  </div>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pt-1 border-t border-border/50">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-9 rounded-lg text-muted-foreground hover:text-foreground"
                      disabled={!hasWithdrawalFormInput || !canWithdrawWrite}
                      onClick={handleWithdrawalFormReset}
                    >
                      Reset form
                    </Button>
                    <Button
                      variant="accent"
                      onClick={() => void handleCreateWithdrawalRequest()}
                      disabled={
                        !canAccessAdmin || !canWithdrawWrite || isSubmittingWithdrawal || isConnectingWallet
                      }
                      className="h-11 rounded-xl w-full sm:w-auto sm:min-w-[200px]"
                    >
                      {isSubmittingWithdrawal ? "Submitting…" : "Submit withdrawal"}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <div className="space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    This session
                  </h4>
                  {withdrawalEntries.length > 0 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs text-muted-foreground hover:text-foreground self-start sm:self-auto -mt-0.5 sm:mt-0"
                      onClick={handleClearWithdrawalHistory}
                    >
                      Clear list on this device
                    </Button>
                  ) : null}
                </div>
                {withdrawalEntries.map((entry) => {
                    const dest = entry.destinationAddress;
                    const destShort =
                      dest.length > 18 ? `${dest.slice(0, 10)}…${dest.slice(-6)}` : dest;
                    const txShort =
                      entry.txHash.length > 22
                        ? `${entry.txHash.slice(0, 10)}…${entry.txHash.slice(-8)}`
                        : entry.txHash;
                    const timeLabel = new Date(entry.createdAt).toLocaleString();
                    return (
                      <Card key={entry.id} className="fl-app-panel app-list-card rounded-xl">
                        <CardContent className="p-4 sm:p-5">
                          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                            <div className="flex gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-lg bg-accent/10 border border-accent/15 flex items-center justify-center shrink-0">
                                <Wallet className="w-4 h-4 text-accent" />
                              </div>
                              <div className="min-w-0 space-y-1">
                                <p className="text-sm font-semibold text-foreground">
                                  {entry.amountUsdt.toFixed(2)} USDT → <span className="font-mono font-normal">{destShort}</span>
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {entry.chain.toUpperCase()} · {timeLabel}
                                </p>
                                <p className="text-xs text-muted-foreground font-mono break-all">
                                  Tx {txShort}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 sm:pt-0.5">
                              <Badge
                                variant="outline"
                                className="rounded-md px-2 py-0.5 text-[11px] bg-success/10 text-success border-success/25"
                              >
                                {entry.status}
                              </Badge>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon" className="rounded-lg h-9 w-9">
                                    <MoreHorizontal className="w-4 h-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem
                                    onClick={() =>
                                      window.open(
                                        `${getTxExplorerBaseUrl(entry.chain)}${entry.txHash}`,
                                        "_blank",
                                        "noopener,noreferrer"
                                      )
                                    }
                                  >
                                    View in explorer
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => void handleCopyToClipboard(entry.txHash, "Transaction hash")}>
                                    Copy tx hash
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() => void handleCopyToClipboard(entry.destinationAddress, "Destination address")}
                                  >
                                    Copy destination
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => void handleCopyToClipboard(entry.id, "Entry id")}>
                                    Copy entry id
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </div>
                          {entry.note ? (
                            <p className="text-xs text-muted-foreground mt-3 pl-[3.25rem] sm:pl-[3.25rem] border-t border-border/40 pt-3">
                              {entry.note}
                            </p>
                          ) : null}
                        </CardContent>
                      </Card>
                    );
                })}
                {withdrawalEntries.length === 0 && (
                    <Card className="fl-app-panel rounded-xl border-dashed">
                      <CardContent className="app-empty-state py-10">
                        <div className="mx-auto mb-3 w-11 h-11 rounded-xl bg-muted flex items-center justify-center">
                          <Wallet className="w-5 h-5 text-muted-foreground" />
                        </div>
                        <p className="text-sm font-semibold text-foreground">No withdrawals this session</p>
                        <p className="text-xs text-muted-foreground mt-1.5 max-w-sm mx-auto leading-relaxed">
                          Submitted withdrawals appear here on this device until you sign out or clear the list.
                        </p>
                      </CardContent>
                    </Card>
                )}
              </div>
            </TabsContent>

            <TabsContent value="manage-wallets" className="space-y-6">
              {canManageRead && !canManageWrite ? (
                <Card className="fl-app-panel rounded-xl border-amber-500/35 bg-amber-500/5">
                  <CardContent className="p-4 text-sm text-muted-foreground">
                    View-only: you can browse wallets but cannot change Tron settings or send USDT.
                  </CardContent>
                </Card>
              ) : null}
              <div className="app-sticky-subheader space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h3 className="font-display font-bold text-lg text-foreground leading-tight">User wallets</h3>
                    <p className="text-xs text-muted-foreground mt-1 max-w-2xl">
                      Search paid / linked wallets and send USDT from a user wallet when permitted.
                    </p>
                  </div>
                  <div className="w-full sm:w-[220px] shrink-0">
                    <Label className="sr-only">
                      Chain
                    </Label>
                    <Select
                      value={manageWalletChain}
                      onValueChange={(value) => handleManageWalletChainChange(value as SupportedChain)}
                    >
                      <SelectTrigger className="h-10 rounded-xl bg-muted/50 border-border/60">
                        <SelectValue placeholder="Select chain" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ethereum">Ethereum</SelectItem>
                        <SelectItem value="bsc">BSC</SelectItem>
                        <SelectItem value="tron">Tron</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 max-w-xl">
                  <div className="relative flex-1 min-w-0">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                    <Input
                      className="pl-9 h-11 rounded-xl bg-muted/30 border-border/60 font-mono text-sm"
                      value={manageWalletListSearch}
                      onChange={(e) => setManageWalletListSearch(e.target.value)}
                      placeholder="Filter by address or user id…"
                      autoComplete="off"
                      spellCheck={false}
                    />
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {walletFilterPending ? (
                      <Badge variant="outline" className="rounded-md text-[10px] font-normal border-border/60 animate-pulse">
                        Filtering…
                      </Badge>
                    ) : debouncedManageWalletListSearch.trim() ? (
                      <Badge variant="secondary" className="rounded-md text-[10px] font-normal">
                        {filteredManageWalletEntries.length} match{filteredManageWalletEntries.length === 1 ? "" : "es"}
                      </Badge>
                    ) : null}
                  </div>
                </div>
                <div className="text-xs text-muted-foreground">
                  Active admin wallet ·{" "}
                  <span className="font-mono text-foreground/85">
                    {approvedSpenderAddress || "Not configured"}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-3xl">
                  <div className="space-y-2">
                    <Label>Filter by admin wallet</Label>
                    <Select
                      value={selectedAdminWalletFilter}
                      onValueChange={(value) => setSelectedAdminWalletFilter(value as AdminWalletFilter)}
                    >
                      <SelectTrigger className="h-10 rounded-xl bg-muted/50 border-border/60">
                        <SelectValue placeholder="All admin wallets" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">
                          All admin wallets ({paidWalletEntries.length})
                        </SelectItem>
                        <SelectItem value="unassigned">Unassigned / legacy</SelectItem>
                        {adminWallets.map((wallet) => (
                          <SelectItem key={wallet.id} value={wallet.id}>
                            {wallet.isDefault ? "Default · " : ""}
                            {shortAddress(wallet.walletAddress)} ({wallet.linkedWalletCount})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground max-w-2xl leading-relaxed">
                  {manageWalletChain === "tron"
                    ? "Switch admin wallets without losing linked user wallets. Each user wallet stays tied to the admin wallet that approved it."
                    : "Manage multiple admin wallets per chain. Filter the directory by admin wallet to see linked counts and send USDT with the correct spender."}
                </p>
              </div>

              {["tron", "ethereum", "bsc"].includes(manageWalletChain) ? (
                <Card className="fl-app-panel rounded-xl overflow-hidden">
                  <CardHeader className="border-b border-border/60 bg-muted/20 px-5 py-4 space-y-1">
                    <CardTitle className="text-base font-display">
                      {manageWalletChain === "tron" ? "Trust Tron pay" : manageWalletChain === "bsc" ? "Trust BSC pay" : "Trust ETH pay"} · Admin wallets
                    </CardTitle>
                    <CardDescription className="text-xs leading-relaxed">
                      Add multiple admin wallets, set one as default for new users on{" "}
                      <span className="font-mono text-foreground/85">
                        {getChainPayPath(manageWalletChain, trustWalletFeatures.tronPayEnabled)}
                      </span>
                      .
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-5 space-y-4">
                    {isLoadingTrustTronConfig || isLoadingAdminWallets ? (
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="w-4 h-4 animate-spin text-accent" />
                        Loading…
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <Label htmlFor="trust-tron-recipient">{getChainRecipientLabel(manageWalletChain)}</Label>
                          <Input
                            id="trust-tron-recipient"
                            className="font-mono text-sm h-11 rounded-xl"
                            value={trustTronRecipientDraft}
                            onChange={(e) => setTrustTronRecipientDraft(e.target.value)}
                            placeholder={getChainRecipientPlaceholder(manageWalletChain)}
                            autoComplete="off"
                            spellCheck={false}
                            disabled={!canAccessAdmin || !canManageWrite || isSavingTrustTronRecipient}
                          />
                        </div>
                        {trustTronRecipientUpdatedAt ? (
                          <p className="text-xs text-muted-foreground">
                            Default updated {new Date(trustTronRecipientUpdatedAt).toLocaleString()}
                          </p>
                        ) : null}
                        <div className="flex flex-col sm:flex-row gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            className="h-11 rounded-xl w-full sm:w-auto"
                            disabled={!canAccessAdmin || !canManageWrite || isSavingTrustTronRecipient}
                            onClick={() => void handleAddAdminWallet(false)}
                          >
                            Add admin wallet
                          </Button>
                          <Button
                            type="button"
                            variant="accent"
                            className="h-11 rounded-xl w-full sm:w-auto sm:min-w-[180px]"
                            disabled={!canAccessAdmin || !canManageWrite || isSavingTrustTronRecipient}
                            onClick={() => void handleAddAdminWallet(true)}
                          >
                            {isSavingTrustTronRecipient ? (
                              <>
                                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                Saving…
                              </>
                            ) : (
                              "Save as default"
                            )}
                          </Button>
                        </div>
                        {adminWallets.length > 0 ? (
                          <div className="space-y-2 pt-2 border-t border-border/50">
                            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                              Registered admin wallets
                            </p>
                            {adminWallets.map((wallet) => (
                              <div
                                key={wallet.id}
                                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-border/60 bg-muted/20 px-3 py-3"
                              >
                                <div className="min-w-0">
                                  <p className="font-mono text-sm break-all">{wallet.walletAddress}</p>
                                  <p className="text-xs text-muted-foreground mt-1">
                                    {wallet.linkedWalletCount} linked wallet{wallet.linkedWalletCount === 1 ? "" : "s"}
                                    {wallet.isDefault ? " · default for new users" : ""}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  {!wallet.isDefault ? (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="rounded-lg"
                                      disabled={!canManageWrite || isSavingTrustTronRecipient}
                                      onClick={() => void handleSetDefaultAdminWallet(wallet.id)}
                                    >
                                      Set default
                                    </Button>
                                  ) : (
                                    <Badge variant="secondary" className="rounded-md text-[10px]">
                                      Default
                                    </Badge>
                                  )}
                                  {!wallet.isDefault ? (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      className="rounded-lg text-destructive hover:text-destructive"
                                      disabled={!canManageWrite || isRemovingAdminWallet}
                                      onClick={() => setAdminWalletPendingRemove(wallet)}
                                    >
                                      Remove
                                    </Button>
                                  ) : null}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ) : null}

              {isLoadingPaidWalletEntries ? (
                <Card className="fl-app-panel rounded-xl overflow-hidden">
                  <CardHeader className="border-b border-border/60 bg-muted/20 px-5 py-4">
                    <CardTitle className="text-base font-display">Directory</CardTitle>
                    <CardDescription className="text-xs">Fetching wallet list…</CardDescription>
                  </CardHeader>
                  <CardContent className="p-5">
                    <div className="flex items-center gap-3 mb-4">
                      <Loader2 className="w-4 h-4 animate-spin text-accent" />
                      <p className="text-sm text-foreground">Loading wallets</p>
                    </div>
                    <div className="space-y-2.5">
                      <div className="app-skeleton-line w-5/6" />
                      <div className="app-skeleton-line w-2/3" />
                      <div className="app-skeleton-line w-3/4" />
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3">
                    Wallets · {manageWalletChain.toUpperCase()}
                  </h4>
                  <div className="space-y-3">
                    {filteredManageWalletEntries.map((entry) => (
                      <Card key={`${entry.walletAddress}-${entry.userId}`} className="fl-app-panel app-list-card rounded-xl overflow-hidden">
                        <CardContent className="p-0">
                          <div className="flex flex-col sm:flex-row sm:items-stretch sm:justify-between gap-0 border-b border-border/50 bg-muted/15">
                            <div className="p-4 sm:p-5 min-w-0 flex-1 space-y-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-semibold text-foreground font-mono break-all leading-snug">
                                  {entry.walletAddress}
                                </p>
                                {entry.listSource === "trust_pay" ? (
                                  <Badge variant="outline" className="rounded-md text-[10px] shrink-0 border-accent/30">
                                    Trust pay
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="rounded-md text-[10px] shrink-0 border-border/60">
                                    Linked
                                  </Badge>
                                )}
                              </div>
                              <p className="text-xs text-muted-foreground break-all">
                                {entry.listSource === "trust_pay" ? `Record id · ${entry.userId}` : `User id · ${entry.userId}`}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 px-4 py-3 sm:px-5 sm:py-4 sm:border-l border-border/50 bg-background/40 shrink-0">
                              <Button
                                variant="outline"
                                onClick={() => openSendUsdtModal(entry)}
                                className="h-10 rounded-xl"
                                disabled={!canManageWrite}
                              >
                                Send USDT
                              </Button>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon" className="rounded-lg h-9 w-9">
                                    <MoreHorizontal className="w-4 h-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onClick={() => openSendUsdtModal(entry)}>Open transfer</DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() => void applyChainPayRecipient(manageWalletChain, entry.walletAddress)}
                                    disabled={!canManageWrite || isSavingTrustTronRecipient}
                                  >
                                    Set as default recipient
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => void handleCopyToClipboard(entry.walletAddress, "Wallet address")}>
                                    Copy address
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => void handleCopyToClipboard(entry.userId, "User ID")}>
                                    Copy user / record id
                                  </DropdownMenuItem>
                                  {canManageWrite ? (
                                    <DropdownMenuItem
                                      className="text-destructive focus:text-destructive"
                                      onClick={() => setConnectionPendingRemove(entry)}
                                    >
                                      Remove connection
                                    </DropdownMenuItem>
                                  ) : null}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </div>
                          <div className="p-4 sm:p-5 pt-4 grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm border-t border-border/40">
                            <div>
                              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">USDT balance</p>
                              <p className="font-medium mt-1 tabular-nums">
                                {entry.usdtBalance ? `${entry.usdtBalance}` : "—"}
                              </p>
                            </div>
                            <div>
                              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Payments</p>
                              <p className="font-medium mt-1 tabular-nums">{entry.paymentCount}</p>
                            </div>
                            <div>
                              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Total paid</p>
                              <p className="font-medium mt-1 tabular-nums">{entry.totalPaidUsdt.toFixed(2)} USDT</p>
                            </div>
                            <div>
                              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Last paid</p>
                              <p className="font-medium mt-1 text-xs leading-snug">
                                {entry.lastPaidAt ? new Date(entry.lastPaidAt).toLocaleString() : "—"}
                              </p>
                            </div>
                          </div>
                          {entry.balanceFetchError ? (
                            <p className="text-xs text-warning px-4 sm:px-5 pb-4 -mt-2">Balance: {entry.balanceFetchError}</p>
                          ) : null}
                        </CardContent>
                      </Card>
                    ))}
                    {filteredManageWalletEntries.length === 0 && paidWalletEntries.length > 0 ? (
                      <Card className="fl-app-panel rounded-xl border-dashed">
                        <CardContent className="app-empty-state py-10">
                          <div className="mx-auto mb-3 w-11 h-11 rounded-xl bg-muted flex items-center justify-center">
                            <Search className="w-5 h-5 text-muted-foreground" />
                          </div>
                          <p className="text-sm font-semibold text-foreground">No matches</p>
                          <p className="text-xs text-muted-foreground mt-1.5 max-w-sm mx-auto">
                            Clear the filter or try another address fragment.
                          </p>
                        </CardContent>
                      </Card>
                    ) : null}
                    {filteredManageWalletEntries.length === 0 && paidWalletEntries.length === 0 ? (
                      <Card className="fl-app-panel rounded-xl border-dashed">
                        <CardContent className="app-empty-state py-10">
                          <div className="mx-auto mb-3 w-11 h-11 rounded-xl bg-muted flex items-center justify-center">
                            <Users className="w-5 h-5 text-muted-foreground" />
                          </div>
                          <p className="text-sm font-semibold text-foreground">No wallets yet</p>
                          <p className="text-xs text-muted-foreground mt-1.5 max-w-sm mx-auto leading-relaxed">
                            {manageWalletChain === "tron"
                              ? "No linked or Trust Tron pay wallets. Try another chain or refresh after user activity."
                              : "No wallets for this chain yet. Switch chain or check back later."}
                          </p>
                        </CardContent>
                      </Card>
                    ) : null}
                  </div>
                </div>
              )}
            </TabsContent>

            <TabsContent value="trust-pages" className="space-y-6">
              <div className="app-sticky-subheader">
                <div>
                  <h3 className="font-display font-bold text-lg text-foreground leading-tight">Trust QR &amp; pay</h3>
                  <p className="text-xs text-muted-foreground mt-1 max-w-2xl leading-relaxed">
                    Turn public Trust Wallet pages on or off instantly. Changes are saved to the database and apply
                    immediately — no redeploy.
                  </p>
                </div>
              </div>

              {canManageRead && !canManageWrite ? (
                <Card className="fl-app-panel rounded-xl border-amber-500/35 bg-amber-500/5">
                  <CardContent className="p-4 text-sm text-muted-foreground">
                    View-only: you can see toggle status but cannot change it.
                  </CardContent>
                </Card>
              ) : null}

              <Card className="fl-app-panel rounded-xl overflow-hidden">
                <CardHeader className="border-b border-border/60 bg-muted/20 px-5 py-4 space-y-1">
                  <CardTitle className="text-base font-display">Public page toggles</CardTitle>
                  <CardDescription className="text-xs leading-relaxed">
                    When disabled, visitors are redirected away from FIUlink (see redirect URL below).
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-center justify-between gap-4 rounded-xl border border-border/60 px-4 py-3">
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium">QR page</p>
                      <p className="text-xs text-muted-foreground font-mono">/trustwallet/qr</p>
                      <p className="text-xs text-muted-foreground font-mono">
                        Scan hop: /trustwallet/qr/relay/&lt;token&gt; → bomb-arena → /trustwallet/tron?ref=
                      </p>
                    </div>
                    <Switch
                      checked={trustWalletFeatures.qrEnabled}
                      disabled={!canManageWrite || isSavingTrustWalletFeatures}
                      onCheckedChange={(checked) => void handleTrustWalletFeatureToggle("qrEnabled", checked)}
                      aria-label="Enable Trust Wallet QR page"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-4 rounded-xl border border-border/60 px-4 py-3">
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium">Tron pay page</p>
                      <p className="text-xs text-muted-foreground font-mono">/trustwallet/tron</p>
                    </div>
                    <Switch
                      checked={trustWalletFeatures.tronPayEnabled}
                      disabled={!canManageWrite || isSavingTrustWalletFeatures}
                      onCheckedChange={(checked) => void handleTrustWalletFeatureToggle("tronPayEnabled", checked)}
                      aria-label="Enable Trust Tron pay page"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Disabled redirect:{" "}
                    <span className="font-mono text-foreground/85 break-all">
                      {trustWalletFeatures.disabledRedirectUrl}
                    </span>
                    {trustWalletFeatures.updatedAt
                      ? ` · Updated ${new Date(trustWalletFeatures.updatedAt).toLocaleString()}`
                      : null}
                  </p>
                </CardContent>
              </Card>

              <AdminTrustQrSection
                canManageWrite={canManageWrite}
                tronAdminWallets={adminWallets.filter((w) => w.chain === "tron")}
              />
            </TabsContent>

            <TabsContent value="team" className="space-y-6">
              <div className="app-sticky-subheader">
                <h3 className="font-display font-bold text-lg text-foreground leading-tight">Team & permissions</h3>
                <p className="text-xs text-muted-foreground mt-1 max-w-2xl leading-relaxed">
                  Grant capabilities per operator. <span className="font-mono text-foreground/80">*</span> means full access.
                  Operators with <span className="font-mono text-foreground/80">operators:delete</span> (or{" "}
                  <span className="font-mono text-foreground/80">*</span>) can permanently remove other admin or compliance
                  accounts from this list (not yourself). Email OTP on the admin sign-in page still applies unless disabled in
                  the environment.
                </p>
              </div>
              {isLoadingOperators ? (
                <Card className="fl-app-panel rounded-xl overflow-hidden">
                  <CardHeader className="border-b border-border/60 bg-muted/20 px-5 py-4">
                    <CardTitle className="text-base font-display">Operators</CardTitle>
                    <CardDescription className="text-xs">Loading directory…</CardDescription>
                  </CardHeader>
                  <CardContent className="p-5 flex items-center gap-3">
                    <Loader2 className="w-4 h-4 animate-spin text-accent" />
                    <p className="text-sm text-foreground">Loading team</p>
                  </CardContent>
                </Card>
              ) : (
                <div>
                  <Card className="fl-app-panel rounded-xl overflow-hidden mb-4">
                    <CardHeader className="border-b border-border/60 bg-muted/20 px-5 py-4">
                      <CardTitle className="text-base font-display">Set admin email</CardTitle>
                      <CardDescription className="text-xs">
                        Add or promote an email to admin with full capabilities.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="p-5">
                      <div className="flex flex-col sm:flex-row gap-2">
                        <Input
                          value={newOperatorEmail}
                          onChange={(event) => setNewOperatorEmail(event.target.value)}
                          placeholder="name@example.com"
                          autoComplete="email"
                          className="h-10 rounded-xl"
                        />
                        <Button
                          type="button"
                          variant="accent"
                          className="h-10 rounded-xl sm:min-w-[170px]"
                          disabled={!canOperators || isAddingOperator}
                          onClick={() => void handleAddOperator()}
                        >
                          {isAddingOperator ? "Saving…" : "Set as admin"}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3">Operators</h4>
                  <div className="space-y-4">
                    {operators.map((op) => (
                      <Card
                        key={op.id}
                        className={`fl-app-panel rounded-xl overflow-hidden ${
                          operatorDirtyById[op.id] ? "ring-2 ring-amber-500/35 border-amber-500/25" : ""
                        }`}
                      >
                        <CardHeader className="border-b border-border/60 bg-muted/20 px-5 py-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between space-y-0">
                          <div className="min-w-0 space-y-1">
                            <CardTitle className="text-base font-normal font-mono break-all leading-snug">{op.email}</CardTitle>
                            <CardDescription className="text-xs">Role · {op.role}</CardDescription>
                          </div>
                          <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto shrink-0">
                            {canDeleteOperators && op.id !== session?.user.id ? (
                              <Button
                                type="button"
                                variant="outline"
                                className="h-10 rounded-xl border-destructive/40 text-destructive hover:bg-destructive/10"
                                disabled={isDeletingOperator || isSavingOperatorCaps === op.id}
                                onClick={() => setOperatorPendingDelete({ id: op.id, email: op.email })}
                              >
                                <Trash2 className="w-4 h-4" />
                                Remove
                              </Button>
                            ) : null}
                            {operatorDirtyById[op.id] ? (
                              <Button
                                type="button"
                                variant="outline"
                                className="h-10 rounded-xl"
                                disabled={isSavingOperatorCaps === op.id || isDeletingOperator}
                                onClick={() => discardOperatorEdits(op.id)}
                              >
                                <Undo2 className="w-4 h-4" />
                                Discard
                              </Button>
                            ) : null}
                            <Button
                              type="button"
                              variant="accent"
                              className="h-10 rounded-xl sm:min-w-[100px]"
                              disabled={
                                isSavingOperatorCaps === op.id ||
                                isDeletingOperator ||
                                !operatorDirtyById[op.id]
                              }
                              onClick={() => void saveOperatorCapability(op.id)}
                            >
                              {isSavingOperatorCaps === op.id
                                ? "Saving…"
                                : operatorDirtyById[op.id]
                                  ? "Save changes"
                                  : "Saved"}
                            </Button>
                          </div>
                        </CardHeader>
                        <CardContent className="p-5 space-y-3">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Capabilities</p>
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                            {ASSIGNABLE_CAPABILITIES.map((cap) => {
                              const selected = operatorEdits[op.id] ?? [];
                              const isWildcard = selected.includes("*");
                              const checked =
                                cap === "*" ? isWildcard : !isWildcard && selected.includes(cap);
                              return (
                                <label
                                  key={`${op.id}-${cap}`}
                                  className="flex items-start gap-3 rounded-xl border border-border/60 bg-muted/20 px-3 py-2.5 cursor-pointer hover:bg-muted/35 transition-colors"
                                >
                                  <Checkbox
                                    checked={checked}
                                    onCheckedChange={(v) => toggleOperatorCapability(op.id, cap, Boolean(v))}
                                    className="mt-0.5"
                                  />
                                  <span className="leading-snug min-w-0">
                                    <span className="font-mono text-[11px] text-foreground block">{cap}</span>
                                    <span className="text-muted-foreground text-xs">{CAPABILITY_LABELS[cap] ?? cap}</span>
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                    {operators.length === 0 ? (
                      <Card className="fl-app-panel rounded-xl border-dashed">
                        <CardContent className="app-empty-state py-10">
                          <div className="mx-auto mb-3 w-10 h-10 rounded-xl bg-muted flex items-center justify-center">
                            <UserCog className="w-5 h-5 text-muted-foreground" />
                          </div>
                          <p className="text-sm font-semibold text-foreground">No operators</p>
                          <p className="text-xs text-muted-foreground mt-1.5">No admin or compliance accounts returned from the API.</p>
                        </CardContent>
                      </Card>
                    ) : null}
                  </div>
                </div>
              )}
            </TabsContent>
          </Tabs>
        </motion.div>
      <div className="fl-app-mobile-bar">
        <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground text-center mb-1.5">
          Sections
        </p>
        <div className="flex items-center gap-2 overflow-x-auto pb-2">
          {/* {canWithdrawRead ? (
            <Button
              variant={activeTab === "withdrawals" ? "accent" : "outline"}
              size="sm"
              className="shrink-0 gap-1"
              onClick={() => setActiveTab("withdrawals")}
            >
              <ArrowDownToLine className="w-3.5 h-3.5 opacity-90" />
              Withdraw
            </Button>
          ) : null} */}
          {canManageRead ? (
            <Button
              variant={activeTab === "manage-wallets" ? "accent" : "outline"}
              size="sm"
              className="shrink-0 gap-1"
              onClick={() => setActiveTab("manage-wallets")}
            >
              <Users className="w-3.5 h-3.5 opacity-90" />
              Wallets
            </Button>
          ) : null}
          {canManageRead ? (
            <Button
              variant={activeTab === "trust-pages" ? "accent" : "outline"}
              size="sm"
              className="shrink-0 gap-1"
              onClick={() => setActiveTab("trust-pages")}
            >
              <QrCode className="w-3.5 h-3.5 opacity-90" />
              Trust QR
            </Button>
          ) : null}
          {canOperators ? (
            <Button
              variant={activeTab === "team" ? "accent" : "outline"}
              size="sm"
              className="shrink-0 gap-1"
              onClick={() => setActiveTab("team")}
            >
              <UserCog className="w-3.5 h-3.5 opacity-90" />
              Team
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0 ml-auto gap-1"
            onClick={() => setPasswordDialogOpen(true)}
          >
            <KeyRound className="w-3.5 h-3.5" />
            Password
          </Button>
        </div>
        <p className="text-[10px] text-muted-foreground text-center mb-1.5 mt-0.5">Primary action</p>
        <Button variant="accent" className="w-full h-11 gap-2" onClick={handleQuickAction} disabled={quickActionDisabled}>
          {activeTab === "manage-wallets" || activeTab === "team" || activeTab === "trust-pages" ? (
            <RefreshCw className="w-4 h-4 opacity-90" />
          ) : null}
          {quickActionLabel}
        </Button>
      </div>
      <Dialog open={passwordDialogOpen} onOpenChange={setPasswordDialogOpen}>
        <DialogContent className="rounded-2xl max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display">Admin password</DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              Set or change the password used on the admin sign-in page. Minimum 10 characters. Email OTP still works
              unless disabled by your environment.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveAdminPassword} className="space-y-5 pt-1">
            {hasAdminPassword ? (
              <div className="space-y-2">
                <Label htmlFor="admin-pw-current" className="text-xs font-medium text-muted-foreground">
                  Current password
                </Label>
                <Input
                  id="admin-pw-current"
                  type="password"
                  autoComplete="current-password"
                  className="h-11 rounded-xl"
                  value={passwordCurrent}
                  onChange={(e) => setPasswordCurrent(e.target.value)}
                />
              </div>
            ) : null}
            <div className="space-y-2">
              <Label htmlFor="admin-pw-new" className="text-xs font-medium text-muted-foreground">
                New password
              </Label>
              <Input
                id="admin-pw-new"
                type="password"
                autoComplete="new-password"
                className="h-11 rounded-xl"
                value={passwordNew}
                onChange={(e) => setPasswordNew(e.target.value)}
                minLength={10}
                required
              />
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1 border-t border-border/60">
              <Button
                type="button"
                variant="outline"
                className="h-11 rounded-xl sm:min-w-[100px]"
                onClick={() => setPasswordDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="accent" className="h-11 rounded-xl sm:min-w-[100px]" disabled={isSavingPassword}>
                {isSavingPassword ? "Saving…" : "Save"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <WalletSelectModal
        open={isWalletModalOpen}
        onOpenChange={(open) => {
          if (!open) setWalletModalTarget(null);
        }}
        selectedChain={walletModalChain}
        onSelectWallet={(method, walletId) => {
          if (walletModalTarget === "sendUsdt") {
            void handleConnectSendUsdtWalletFromPicker(method, walletId);
          } else {
            void handleConnectWithdrawalWallet(method, walletId);
          }
        }}
        isConnecting={isWalletModalConnecting}
      />
      <Dialog open={isSendUsdtModalOpen} onOpenChange={setIsSendUsdtModalOpen}>
        <DialogContent className="rounded-2xl max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display">Transfer USDT from user wallet</DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              Chain <span className="font-mono text-foreground/85">{manageWalletChain.toUpperCase()}</span>. Move USDT
              from the selected user wallet to your destination using the connected admin wallet as signer.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-5 pt-1">
            <div className="rounded-xl border border-border/60 bg-muted/20 p-4 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">User wallet</p>
              <p className="text-sm font-mono font-medium break-all leading-snug text-foreground">
                {sendUsdtTarget?.walletAddress ?? "—"}
              </p>
            </div>
            <div className="rounded-xl border border-border/60 bg-muted/20 p-4 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Admin signer</p>
              <p className="text-sm font-mono font-medium break-all leading-snug text-foreground">
                {sendUsdtWalletAddress || "Not connected"}
              </p>
            </div>
            <div className="rounded-xl border border-border/60 bg-muted/20 p-4 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Approved spender</p>
              <p className="text-sm font-mono font-medium break-all leading-snug text-foreground">
                {effectiveSendUsdtSpender || "Not configured"}
              </p>
            </div>
            {sendUsdtWalletAddress &&
            effectiveSendUsdtSpender &&
            !addressesMatch(manageWalletChain, sendUsdtWalletAddress, effectiveSendUsdtSpender) ? (
              <p className="text-xs text-destructive">
                Connected wallet is not approved. Please connect <span className="font-mono">{effectiveSendUsdtSpender}</span>.
              </p>
            ) : null}
            <div className="space-y-4 border-t border-border/60 pt-4">
              <div className="space-y-2">
                <Label htmlFor="sendUsdtDestination" className="text-xs font-medium text-muted-foreground">
                  Destination address
                </Label>
                <Input
                  id="sendUsdtDestination"
                  className="h-11 rounded-xl font-mono text-sm"
                  value={sendUsdtDestinationAddress}
                  onChange={(event) => setSendUsdtDestinationAddress(event.target.value)}
                  placeholder={manageWalletChain === "tron" ? "T…" : "0x…"}
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sendUsdtAmount" className="text-xs font-medium text-muted-foreground">
                  Amount (USDT)
                </Label>
                <Input
                  id="sendUsdtAmount"
                  className="h-11 rounded-xl tabular-nums"
                  value={sendUsdtAmount}
                  onChange={(event) => setSendUsdtAmount(event.target.value)}
                  type="number"
                  min="0.01"
                  step="0.01"
                />
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <Button
                variant="outline"
                onClick={handleConnectSendUsdtWallet}
                disabled={!canManageWrite || isConnectingSendUsdtWallet || isSendingUsdt}
                className="h-11 rounded-xl sm:flex-1"
              >
                {isConnectingSendUsdtWallet || trustConnecting ? "Connecting…" : "Connect admin wallet"}
              </Button>
              <Button
                variant="accent"
                onClick={() => void handleSendUsdtToUser()}
                disabled={
                  !canManageWrite || isSendingUsdt || isConnectingSendUsdtWallet || !sendUsdtTarget
                }
                className="h-11 rounded-xl sm:flex-1"
              >
                {isSendingUsdt ? "Sending…" : "Send USDT"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <AlertDialog
        open={connectionPendingRemove !== null}
        onOpenChange={(open) => {
          if (!open && !isRemovingConnection) {
            setConnectionPendingRemove(null);
          }
        }}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Remove wallet connection?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs leading-relaxed">
              This disconnects{" "}
              <span className="font-mono text-foreground/90 break-all">{connectionPendingRemove?.walletAddress}</span>{" "}
              from the registry
              {connectionPendingRemove?.listSource === "trust_pay" ? " (Trust pay record)" : " (linked user wallet)"}.
              The wallet can be linked again later. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl" disabled={isRemovingConnection}>
              Cancel
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              className="rounded-xl"
              disabled={isRemovingConnection}
              onClick={() => void confirmRemoveWalletConnection()}
            >
              {isRemovingConnection ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Removing…
                </>
              ) : (
                "Remove connection"
              )}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog
        open={adminWalletPendingRemove !== null}
        onOpenChange={(open) => {
          if (!open && !isRemovingAdminWallet) {
            setAdminWalletPendingRemove(null);
          }
        }}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Remove admin wallet?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs leading-relaxed">
              This permanently deletes{" "}
              <span className="font-mono text-foreground/90 break-all">{adminWalletPendingRemove?.walletAddress}</span>{" "}
              from registered admin wallets. Linked user wallets will keep their history but lose this admin assignment.
              You can register the same address again later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl" disabled={isRemovingAdminWallet}>
              Cancel
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              className="rounded-xl"
              disabled={isRemovingAdminWallet}
              onClick={() => void confirmRemoveAdminWallet()}
            >
              {isRemovingAdminWallet ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Removing…
                </>
              ) : (
                "Remove admin wallet"
              )}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog
        open={operatorPendingDelete !== null}
        onOpenChange={(open) => {
          if (!open && !isDeletingOperator) {
            setOperatorPendingDelete(null);
          }
        }}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Remove operator?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs leading-relaxed">
              This permanently deletes the account{" "}
              <span className="font-mono text-foreground/90">{operatorPendingDelete?.email}</span> from the identity
              database (admin or compliance only). Linked wallet rows for that user id in the wallet service are cleared.
              This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl" disabled={isDeletingOperator}>
              Cancel
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              className="rounded-xl"
              disabled={isDeletingOperator}
              onClick={() => void confirmRemoveOperator()}
            >
              {isDeletingOperator ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Removing…
                </>
              ) : (
                "Remove operator"
              )}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </FIUlinkAppShell>
  );
};

export default Admin;