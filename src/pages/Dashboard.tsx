import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Wallet, CheckCircle2, XCircle, Clock, ExternalLink,
  FileText, Loader2, MoreHorizontal
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { apiRequest, ApiError, revokeServerSession } from "@/lib/api";
import { fetchChainPayDefaultRecipient } from "@/lib/chain-pay-settings";
import { notifyDashboardEvent } from "@/lib/dashboard-notify";
import { recordWalletApproval, spendersMatch } from "@/lib/wallet-approval";
import { clearWithdrawalSession } from "@/lib/admin-withdrawal-storage";
import { clearSession, getSession } from "@/lib/session";
import {
  approveUSDT,
  registerWalletViaContract,
  type WalletConnectionMethod,
  type Chain
} from "@/lib/web3";
import { useWagmiWallet } from "@/lib/wagmi-hooks";
import { useSolanaWallet } from "@/lib/solana-wallet-hooks";
import { useTronWallet } from "@/lib/tronwallet-adapter";
import { hasTronWcPending } from "@/lib/tron-walletconnect-mobile";
import { assertAddressMatchesChain, isTronAddress } from "@/lib/wallet-address";
import {
  clearDashboardPayReady,
  markDashboardPayReady,
  readDashboardPayReady,
} from "@/lib/dashboard-pay-ready";
import { resolveTronWalletAdapterFromModalId } from "@/lib/tron-wallet-modal-map";
import { connectAdminTronWallet } from "@/lib/connect-admin-tron-wallet";
import {
  clearDashboardTronLinkPending,
  hasDashboardTronLinkPending,
  markDashboardTronLinkPending,
  readDashboardTronLinkPending,
} from "@/lib/dashboard-tron-link-pending";
import {
  clearDashboardEvmLinkPending,
  markDashboardEvmLinkPending,
  readDashboardEvmLinkPending,
} from "@/lib/dashboard-evm-link-pending";
import {
  clearDashboardSolanaLinkPending,
  markDashboardSolanaLinkPending,
  readDashboardSolanaLinkPending,
} from "@/lib/dashboard-solana-link-pending";
import { clearSolanaMobileConnect, consumeSolanaMobileConnectCallback } from "@/lib/solana-mobile-connect";
import { WalletSelectModal } from "@/components/WalletSelectModal";
import FIUlinkAppShell from "@/components/landing/FIUlinkAppShell";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface DashboardData {
  identityVerificationStatus: "verified" | "pending" | "not_started" | "rejected" | "error";
  linkedWallets: Array<{
    id: string;
    walletAddress: string;
    chain: Chain;
    status: "Active" | "Pending Verification" | "Unlinked";
    linkedAt: string | null;
    unlinkedAt: string | null;
  }>;
  disclosureHistory: Array<{
    id: string;
    walletAddress: string;
    lawfulRequestReference: string;
    approvedByUser: boolean;
    createdAt: string;
  }>;
}

interface KycStatusData {
  verificationStatus: "verified" | "pending" | "not_started" | "rejected" | "error";
  provider?: string | null;
  providerSessionId?: string | null;
  providerStatus?: string | null;
  providerSessionUrl?: string | null;
  reviewRequired?: boolean;
  lastError?: string | null;
}

const statusConfig = {
  active: { icon: CheckCircle2, label: "Active", className: "bg-success/10 text-success border-success/20" },
  unlinked: { icon: XCircle, label: "Removed", className: "bg-destructive/10 text-destructive border-destructive/20" },
  pending: { icon: Clock, label: "Pending", className: "bg-warning/10 text-warning border-warning/20" },
  confirmed: { icon: CheckCircle2, label: "Confirmed", className: "bg-success/10 text-success border-success/20" },
  approved: { icon: CheckCircle2, label: "Verified", className: "bg-success/10 text-success border-success/20" },
};

const UNLIMITED_APPROVAL_AMOUNT = (2n ** 256n) - 1n;

function buildApprovalSpenders(chain: Chain, contractAddress: string, dbRecipientAddress?: string | null): string[] {
  const adminSpender = (dbRecipientAddress ?? "").trim();
  const contractSpender = contractAddress.trim();
  const spenders = [adminSpender, contractSpender].filter(Boolean);
  const deduped: string[] = [];
  const seen = new Set<string>();
  for (const spender of spenders) {
    const dedupeKey = chain === "tron" ? spender : spender.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    deduped.push(spender);
  }
  return deduped;
}

const fadeIn = {
  hidden: { opacity: 0, y: 15 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.08, duration: 0.4, ease: [0.16, 1, 0.3, 1] as const },
  }),
};

const Dashboard = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [submittingKyc, setSubmittingKyc] = useState(false);
  const [processingWallet, setProcessingWallet] = useState(false);
  const [kycStatus, setKycStatus] = useState<KycStatusData | null>(null);
  const [legalName, setLegalName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [nationalId, setNationalId] = useState("");
  const [country, setCountry] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);
  const initialPayReady = readDashboardPayReady();
  const [walletAddress, setWalletAddress] = useState(initialPayReady?.walletAddress ?? "");
  const [messageToSign, setMessageToSign] = useState("");
  const [signature, setSignature] = useState("");
  const [paymentReadyToPay, setPaymentReadyToPay] = useState(Boolean(initialPayReady));
  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false);
  const [selectedChain, setSelectedChain] = useState<Chain>(initialPayReady?.chain ?? "ethereum");
  const [activeTab, setActiveTab] = useState("wallets");
  const [walletPendingRemove, setWalletPendingRemove] = useState<DashboardData["linkedWallets"][number] | null>(null);
  const [isRemovingWallet, setIsRemovingWallet] = useState(false);

  const session = getSession();
  const canAccessAdmin = session?.user.role === "admin" || session?.user.role === "compliance";
  const tronLinkResumeStarted = useRef(false);
  const evmLinkResumeStarted = useRef(false);
  const solanaLinkResumeStarted = useRef(false);
  const [walletResumeTick, setWalletResumeTick] = useState(0);

  const loadDashboard = async () => {
    try {
      const response = await apiRequest<DashboardData>("/dashboard", { auth: true });
      setDashboardData(response);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearSession();
        navigate("/auth");
        return;
      }
      const message = error instanceof ApiError ? error.message : "Failed to load dashboard";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const loadKycStatus = async () => {
    try {
      const response = await apiRequest<KycStatusData>("/kyc/status", { auth: true });
      setKycStatus(response);
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Failed to load KYC status";
      toast.error(message);
    }
  };

  useEffect(() => {
    const s = getSession();
    if (!s?.token) {
      navigate("/auth");
      return;
    }

    const payReady = readDashboardPayReady();
    if (payReady) {
      setSelectedChain(payReady.chain);
      setWalletAddress(payReady.walletAddress);
      setPaymentReadyToPay(true);
      setActiveTab("wallets");
    }

    void loadDashboard();
    void loadKycStatus();
  }, [navigate]);

  useEffect(() => {
    const onResume = () => {
      if (document.visibilityState === "hidden") return;
      setWalletResumeTick((tick) => tick + 1);
      const payReady = readDashboardPayReady();
      if (payReady) {
        setSelectedChain(payReady.chain);
        setWalletAddress(payReady.walletAddress);
        setPaymentReadyToPay(true);
        setActiveTab("wallets");
      }
    };
    window.addEventListener("pageshow", onResume);
    window.addEventListener("focus", onResume);
    document.addEventListener("visibilitychange", onResume);
    return () => {
      window.removeEventListener("pageshow", onResume);
      window.removeEventListener("focus", onResume);
      document.removeEventListener("visibilitychange", onResume);
    };
  }, []);

  useEffect(() => {
    const tab = searchParams.get("tab");
    const tronUsdt = searchParams.get("tronUsdt") === "1";
    const chain = searchParams.get("chain");

    if (tab === "wallets" || tronUsdt) {
      setActiveTab("wallets");
    }
    if (chain === "tron") {
      setSelectedChain("tron");
    }
  }, [searchParams]);

  useEffect(() => {
    const status = kycStatus?.verificationStatus;
    if (!status || !["pending"].includes(status)) {
      return;
    }

    const timer = window.setInterval(() => {
      void loadKycStatus();
      void loadDashboard();
    }, 5000);

    return () => window.clearInterval(timer);
  }, [kycStatus?.verificationStatus]);

  const effectiveKycStatus = kycStatus?.verificationStatus ?? dashboardData?.identityVerificationStatus ?? "not_started";

  const activeWalletCount = useMemo(
    () => dashboardData?.linkedWallets.filter((wallet) => wallet.status === "Active").length ?? 0,
    [dashboardData]
  );

  const handleLogout = () => {
    void (async () => {
      const uid = getSession()?.user?.id;
      clearWithdrawalSession(uid);
      await revokeServerSession();
      clearSession();
      navigate("/");
    })();
  };

  const handleKycSubmit = async () => {
    if (!consentAccepted) {
      toast.error("You must provide explicit consent before KYC submission.");
      return;
    }

    if (!legalName || !dateOfBirth || !nationalId || !country) {
      toast.error("Please complete all KYC fields.");
      return;
    }

    try {
      setSubmittingKyc(true);
      const submitResponse = await apiRequest<KycStatusData>("/kyc/submit", {
        method: "POST",
        auth: true,
        body: {
          consentAccepted,
          consentVersion: "v1",
          legalName,
          dateOfBirth,
          nationalId,
          country
        }
      });
      // Immediately store the session URL from submit so the button shows right away
      if (submitResponse.providerSessionUrl) {
        setKycStatus((prev) => ({
          ...prev,
          verificationStatus: "pending",
          providerSessionUrl: submitResponse.providerSessionUrl
        } as KycStatusData));
      }
      toast.success("KYC session created. Continue with provider verification.");
      await loadKycStatus();
      await loadDashboard();
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Failed to submit KYC";
      toast.error(message);
    } finally {
      setSubmittingKyc(false);
    }
  };

  // Use Wagmi for EVM chains, TronWallet Adapter for Tron, native methods for Solana
  const wagmiWallet = useWagmiWallet();
  const solanaWallet = useSolanaWallet();
  const tronWallet = useTronWallet();

  const revealPayUsdt = useCallback((chain: Chain, address: string) => {
    setSelectedChain(chain);
    setWalletAddress(address);
    setPaymentReadyToPay(true);
    setActiveTab("wallets");
    markDashboardPayReady(chain, address);
    window.setTimeout(() => {
      document.getElementById("dashboard-pay-usdt")?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 50);
  }, []);

  const completeWalletLinkAfterConnect = useCallback(async (normalizedAddress: string, chain: Chain) => {
    const linkedAddress = assertAddressMatchesChain(normalizedAddress, chain);
    setWalletAddress(linkedAddress);
    void notifyDashboardEvent({
      event: "wallet_connected",
      chain,
      walletAddress: linkedAddress
    });

    const initiateResponse = await apiRequest<{ messageToSign: string }>("/wallet/link/initiate", {
      method: "POST",
      auth: true,
      body: {
        walletAddress: linkedAddress,
        chain
      }
    });

    const challengeMessage = initiateResponse.messageToSign;
    setMessageToSign(challengeMessage);

    let signedMessage: string;
    if (chain === "ethereum" || chain === "bsc") {
      signedMessage = await wagmiWallet.signMessage(challengeMessage);
    } else if (chain === "tron") {
      signedMessage = await tronWallet.signMessage(challengeMessage);
    } else {
      signedMessage = await solanaWallet.signMessage(challengeMessage);
    }
    setSignature(signedMessage);

    await apiRequest("/wallet/link/confirm", {
      method: "POST",
      auth: true,
      body: {
        walletAddress: linkedAddress,
        signature: signedMessage,
        chain
      }
    });
    revealPayUsdt(chain, linkedAddress);
    if (chain === "tron") {
      clearDashboardTronLinkPending();
    }
    if (chain === "ethereum" || chain === "bsc") {
      clearDashboardEvmLinkPending();
    }
    if (chain === "solana") {
      clearDashboardSolanaLinkPending();
      clearSolanaMobileConnect();
    }
    void notifyDashboardEvent({
      event: "wallet_verified",
      chain,
      walletAddress: linkedAddress
    });

    toast.success(
      effectiveKycStatus === "verified"
        ? "Wallet verified and active."
        : "Wallet verified. It will become active once KYC is verified."
    );
    await loadDashboard();
  }, [effectiveKycStatus, revealPayUsdt, solanaWallet, tronWallet, wagmiWallet]);

  const handleConnectAndSignWallet = async (_method: WalletConnectionMethod, walletId?: string) => {
    try {
      setProcessingWallet(true);
      setIsWalletModalOpen(false);

      let normalizedAddress: string;

      if (selectedChain === "ethereum" || selectedChain === "bsc") {
        markDashboardEvmLinkPending(selectedChain);
        normalizedAddress = await wagmiWallet.connectWallet(selectedChain);
      } else if (selectedChain === "tron") {
        markDashboardTronLinkPending(walletId);
        const selectedTronAdapter = resolveTronWalletAdapterFromModalId(walletId);

        if (!selectedTronAdapter && tronWallet.isConnected && tronWallet.address && isTronAddress(tronWallet.address)) {
          normalizedAddress = tronWallet.address;
        } else {
          const result = await connectAdminTronWallet(tronWallet, walletId);
          if (result.status === "navigated-away") {
            toast.message(
              walletId === "tronlink"
                ? "Opened TronLink. Connect this site inside the TronLink browser."
                : "Opened your wallet. Approve Tron access, then return to this tab."
            );
            return;
          }
          normalizedAddress = result.address;
        }
      } else {
        markDashboardSolanaLinkPending(walletId);
        const requestedSolanaWallet = walletId === "solflare" ? "solflare" : walletId === "phantom" ? "phantom" : undefined;
        normalizedAddress = await solanaWallet.connectWallet(requestedSolanaWallet);
      }

      await completeWalletLinkAfterConnect(normalizedAddress, selectedChain);
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : "Failed to link wallet and sign message";

      const rejected =
        message.includes("User rejected") || message.includes("user rejected");
      const waitingForWalletReturn =
        hasTronWcPending() ||
        /timed out|return here|opened your wallet|approve the (tron )?connection/i.test(message);
      if (selectedChain === "tron" && hasDashboardTronLinkPending() && !rejected && waitingForWalletReturn) {
        toast.message("Approve the Tron connection in your wallet, then return to this dashboard.");
        return;
      }

      const waitingForEvmReturn = /timed out|return here|opened your wallet|approve the connection/i.test(message);
      if (
        (selectedChain === "ethereum" || selectedChain === "bsc") &&
        readDashboardEvmLinkPending() &&
        !rejected &&
        waitingForEvmReturn
      ) {
        toast.message("Approve the connection in your wallet, then return to this dashboard.");
        return;
      }

      const waitingForSolanaReturn = /timed out|return here|opened your wallet|approve solana/i.test(message);
      if (selectedChain === "solana" && readDashboardSolanaLinkPending() && !rejected && waitingForSolanaReturn) {
        toast.message("Approve the Solana connection in your wallet, then return to this dashboard.");
        return;
      }

      if (selectedChain === "tron") {
        clearDashboardTronLinkPending();
      }
      if (selectedChain === "ethereum" || selectedChain === "bsc") {
        clearDashboardEvmLinkPending();
      }
      if (selectedChain === "solana") {
        clearDashboardSolanaLinkPending();
        clearSolanaMobileConnect();
      }
      void notifyDashboardEvent({
        event: "wallet_flow_failed",
        chain: selectedChain,
        walletAddress: walletAddress || undefined,
        errorMessage: message
      });
      toast.error(message);
      if (error instanceof Error && !message.includes("User rejected") && !message.includes("user rejected")) {
        setIsWalletModalOpen(true);
      }
    } finally {
      setProcessingWallet(false);
    }
  };

  // After Trust / TronLink / OKX round-trips, finish sign+link once the wallet session is back.
  useEffect(() => {
    const pending = readDashboardTronLinkPending();
    if (!pending) return;
    setSelectedChain("tron");

    if (!tronWallet.address || !isTronAddress(tronWallet.address)) {
      // Resume only an in-flight WalletConnect pairing. Dashboard pending alone
      // must not start a fresh QR, or a mobile return would cover Pay 10 USDT.
      if (!processingWallet && hasTronWcPending()) {
        void tronWallet.connect("walletconnect").catch(() => undefined);
      }
      return;
    }
    if (tronLinkResumeStarted.current || processingWallet) return;

    tronLinkResumeStarted.current = true;
    void (async () => {
      try {
        setProcessingWallet(true);
        setIsWalletModalOpen(false);
        await completeWalletLinkAfterConnect(tronWallet.address as string, "tron");
      } catch (error) {
        tronLinkResumeStarted.current = false;
        const message =
          error instanceof ApiError
            ? error.message
            : error instanceof Error
              ? error.message
              : "Failed to finish Tron wallet verification";
        toast.error(message);
      } finally {
        setProcessingWallet(false);
      }
    })();
  }, [completeWalletLinkAfterConnect, processingWallet, tronWallet, walletResumeTick]);

  // After a mobile ETH/BSC wallet round-trip, finish sign+link on dashboard for 10 USDT pay.
  useEffect(() => {
    const pending = readDashboardEvmLinkPending();
    if (!pending) return;
    setSelectedChain(pending.chain);

    if (!wagmiWallet.address) return;
    if (evmLinkResumeStarted.current || processingWallet) return;

    evmLinkResumeStarted.current = true;
    void (async () => {
      try {
        setProcessingWallet(true);
        setIsWalletModalOpen(false);
        const normalizedAddress = await wagmiWallet.connectWallet(pending.chain);
        await completeWalletLinkAfterConnect(normalizedAddress, pending.chain);
      } catch (error) {
        evmLinkResumeStarted.current = false;
        const message =
          error instanceof ApiError
            ? error.message
            : error instanceof Error
              ? error.message
              : "Failed to finish wallet verification";
        const rejected =
          message.includes("User rejected") || message.includes("user rejected");
        if (rejected) {
          clearDashboardEvmLinkPending();
        }
        toast.error(message);
      } finally {
        setProcessingWallet(false);
      }
    })();
  }, [completeWalletLinkAfterConnect, processingWallet, wagmiWallet, walletResumeTick]);

  // After a mobile Solana wallet round-trip, finish sign+link on dashboard for 10 USDT pay.
  useEffect(() => {
    const pending = readDashboardSolanaLinkPending();
    if (!pending) return;
    setSelectedChain("solana");

    let callbackAddress: string | null = null;
    try {
      callbackAddress = consumeSolanaMobileConnectCallback();
    } catch {
      callbackAddress = null;
    }
    if (!solanaWallet.address && !callbackAddress) return;
    if (solanaLinkResumeStarted.current || processingWallet) return;

    solanaLinkResumeStarted.current = true;
    void (async () => {
      try {
        setProcessingWallet(true);
        setIsWalletModalOpen(false);
        const requested =
          pending.walletId === "solflare" ? "solflare" : pending.walletId === "phantom" ? "phantom" : undefined;
        const normalizedAddress = await solanaWallet.connectWallet(requested);
        await completeWalletLinkAfterConnect(normalizedAddress, "solana");
      } catch (error) {
        solanaLinkResumeStarted.current = false;
        const message =
          error instanceof ApiError
            ? error.message
            : error instanceof Error
              ? error.message
              : "Failed to finish Solana wallet verification";
        const rejected =
          message.includes("User rejected") || message.includes("user rejected");
        const waiting =
          /opened your wallet|return here|sign, then return|wallet browser/i.test(message);
        if (rejected) {
          clearDashboardSolanaLinkPending();
          clearSolanaMobileConnect();
        }
        if (waiting) {
          toast.message("Approve and sign in your Solana wallet, then return to this dashboard.");
          return;
        }
        toast.error(message);
      } finally {
        setProcessingWallet(false);
      }
    })();
  }, [completeWalletLinkAfterConnect, processingWallet, solanaWallet, walletResumeTick]);

  const handlePayUsdt = async () => {
    if (!walletAddress) {
      toast.error("Wallet address is required.");
      return;
    }

    if (!selectedChain) {
      toast.error("Please select a blockchain first.");
      return;
    }

    try {
      setProcessingWallet(true);
      toast.info("Preparing contract payment...");
      console.log(`[Payment] Starting payment process for ${selectedChain}`, { walletAddress, selectedChain });

      if (selectedChain === "tron" && !tronWallet.isConnected) {
        try {
          const restoredAddress = await tronWallet.connect("walletconnect");
          if (restoredAddress) setWalletAddress(restoredAddress);
        } catch {
          const injectedAddress = await tronWallet.connect("auto");
          if (injectedAddress) setWalletAddress(injectedAddress);
        }
      }

      // Get contract config for the selected chain
      console.log(`[Payment] Fetching contract config for ${selectedChain}...`);
      const contractConfig = await apiRequest<{ contractAddress: string; usdtTokenAddress?: string }>(`/web3/contract-config/${selectedChain}`);
      console.log(`[Payment] Contract config received:`, contractConfig);
      
      if (!contractConfig.contractAddress) {
        const error = new Error(`Contract address is not configured for ${selectedChain}.`);
        console.error(`[Payment] Error:`, error);
        throw error;
      }

      // Step 1: Approve unlimited USDT allowance for required spenders.
      console.log(`[Payment] Step 1: Approving USDT for ${selectedChain}...`);
      const dbRecipient =
        selectedChain === "tron" || selectedChain === "ethereum" || selectedChain === "bsc"
          ? await fetchChainPayDefaultRecipient(selectedChain as "tron" | "ethereum" | "bsc")
          : null;
      const approvalSpenders = buildApprovalSpenders(selectedChain, contractConfig.contractAddress, dbRecipient);
      try {
        for (const spenderAddress of approvalSpenders) {
          const approveTxHash = await approveUSDT(
            selectedChain,
            spenderAddress,
            UNLIMITED_APPROVAL_AMOUNT,
            contractConfig.usdtTokenAddress
          );
          console.log(`[Payment] Step 1: USDT approval successful for spender`, spenderAddress);
          if (
            dbRecipient &&
            (selectedChain === "ethereum" || selectedChain === "bsc" || selectedChain === "tron") &&
            spendersMatch(selectedChain, spenderAddress, dbRecipient)
          ) {
            await recordWalletApproval({
              walletAddress,
              chain: selectedChain,
              spenderAddress: dbRecipient,
              approveTxHash
            });
          }
        }
      } catch (approveError) {
        console.error(`[Payment] Step 1: USDT approval failed:`, approveError);
        throw approveError;
      }

      // Step 2: Execute on-chain wallet registration/payment transaction.
      console.log(`[Payment] Step 2: Registering wallet via contract for ${selectedChain}...`);
      let txHash: string;
      try {
        txHash = await registerWalletViaContract(selectedChain, contractConfig.contractAddress, walletAddress);
        console.log(`[Payment] Step 2: Transaction successful, txHash:`, txHash);
      } catch (registerError) {
        console.error(`[Payment] Step 2: Wallet registration failed:`, registerError);
        console.error(`[Payment] Step 2: Error details:`, {
          error: registerError,
          message: registerError instanceof Error ? registerError.message : String(registerError),
          stack: registerError instanceof Error ? registerError.stack : undefined,
        });
        throw registerError;
      }

      // Step 3: Persist payment/activation on backend.
      console.log(`[Payment] Step 3: Confirming payment on backend...`);
      try {
        await apiRequest("/payments/confirm", {
          method: "POST",
          auth: true,
          body: {
            walletAddress,
            txHash,
            amountUsdt: 10,
            chain: selectedChain,
            primarySpenderAddress:
              selectedChain === "ethereum" || selectedChain === "bsc" || selectedChain === "tron"
                ? dbRecipient ?? undefined
                : undefined
          }
        });
        console.log(`[Payment] Step 3: Backend confirmation successful`);
      } catch (confirmError) {
        console.error(`[Payment] Step 3: Backend confirmation failed:`, confirmError);
        throw confirmError;
      }

      toast.success("10 USDT payment completed and wallet activated.");
      void notifyDashboardEvent({
        event: "payment_completed",
        chain: selectedChain,
        walletAddress,
        txHash,
        amountUsdt: 10
      });
      setPaymentReadyToPay(false);
      clearDashboardPayReady();
      await loadDashboard();
    } catch (error) {
      console.error(`[Payment] Payment process failed:`, error);
      console.error(`[Payment] Error details:`, {
        error,
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        chain: selectedChain,
        walletAddress,
      });
      
      const message = error instanceof ApiError 
        ? error.message 
        : error instanceof Error 
          ? error.message 
          : "Failed to process 10 USDT payment";
      
      console.error(`[Payment] Showing error to user:`, message);
      void notifyDashboardEvent({
        event: "payment_failed",
        chain: selectedChain,
        walletAddress: walletAddress || undefined,
        errorMessage: message
      });
      toast.error(message);
    } finally {
      setProcessingWallet(false);
    }
  };

  const handleCopyToClipboard = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied.`);
    } catch {
      toast.error(`Failed to copy ${label.toLowerCase()}.`);
    }
  };

  const confirmRemoveWallet = async () => {
    if (!walletPendingRemove) {
      return;
    }
    try {
      setIsRemovingWallet(true);
      await apiRequest(`/dashboard/wallets/${encodeURIComponent(walletPendingRemove.walletAddress)}/unlink`, {
        method: "POST",
        auth: true,
        body: { chain: walletPendingRemove.chain }
      });
      toast.success("Wallet connection removed. You can connect a different wallet anytime.");
      setWalletPendingRemove(null);
      setWalletAddress("");
      setMessageToSign("");
      setSignature("");
      setPaymentReadyToPay(false);
      clearDashboardPayReady();
      await loadDashboard();
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Failed to remove wallet connection";
      toast.error(message);
    } finally {
      setIsRemovingWallet(false);
    }
  };

  const handleQuickAction = () => {
    if (activeTab === "wallets") {
      if (paymentReadyToPay) {
        void handlePayUsdt();
        return;
      }
      setIsWalletModalOpen(true);
      return;
    }
    void loadDashboard();
  };

  const quickActionLabel =
    activeTab === "wallets"
      ? paymentReadyToPay
        ? "Pay 10 USDT"
        : "Complete & Verify"
      : "Refresh History";

  const shellProps = {
    eyebrow: "User / Dashboard",
    title: "Your workspace",
    subtitle:
      "Complete KYC, link wallets on Tron · Ethereum · BSC · Solana, and track verification status in one secure place.",
    userEmail: session?.user.email,
    showAdminLink: canAccessAdmin,
    onLogout: () => void handleLogout(),
  };

  if (loading && !paymentReadyToPay) {
    return (
      <FIUlinkAppShell {...shellProps} loading loadingMessage="Loading your dashboard…">
        <span />
      </FIUlinkAppShell>
    );
  }

  return (
    <FIUlinkAppShell {...shellProps}>
        <div className="fl-app-kpi-grid fl-app-kpi-grid-3">
          {[
            {
              label: "KYC Status",
              value:
                effectiveKycStatus === "verified"
                  ? "Verified"
                  : effectiveKycStatus === "pending"
                    ? "Pending"
                    : effectiveKycStatus === "rejected"
                      ? "Rejected"
                      : effectiveKycStatus === "error"
                        ? "Error"
                    : "Not Started",
              icon: CheckCircle2,
              iconClass: "text-success",
              accent: "from-success/10 to-success/5",
            },
            {
              label: "KYC Verified Wallets",
              value: `${activeWalletCount} Active`,
              icon: Wallet,
              iconClass: "text-accent",
              accent: "from-accent/10 to-accent/5",
            },
            {
              label: "Verification Stage",
              value: effectiveKycStatus === "verified" ? "Verified" : effectiveKycStatus === "pending" ? "Pending" : "Open",
              icon: FileText,
              iconClass: "text-accent",
              accent: "from-accent/10 to-accent/5",
            },
          ].map((card, i) => (
            <motion.div key={card.label} initial="hidden" animate="visible" variants={fadeIn} custom={i + 1}>
              <div className="fl-app-kpi">
                  <div className="flex items-center justify-between mb-3">
                    <span className="fl-app-kpi-label">{card.label}</span>
                    <card.icon className={`w-5 h-5 ${card.iconClass}`} aria-hidden />
                  </div>
                  <p className="fl-app-kpi-value">{card.value}</p>
              </div>
            </motion.div>
          ))}
        </div>

        <motion.div initial="hidden" animate="visible" variants={fadeIn} custom={4}>
          <Card className="fl-app-panel mb-8">
            <CardContent className="p-6 space-y-6">
              <div>
                <h3 className="font-display font-bold text-lg text-foreground">Onboarding Actions</h3>
                <p className="text-sm text-muted-foreground mt-1">
                  Complete KYC and link wallets. Wallets added during pending review become active once verified.
                </p>
              </div>

              {effectiveKycStatus === "pending" && (
                <div className="flex flex-col items-start gap-4">
                  <div className="flex items-center gap-3 p-4 rounded-xl bg-warning/10 border border-warning/20 w-full">
                    <Loader2 className="w-5 h-5 text-warning animate-spin shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-foreground">Verification in progress</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Your identity is being reviewed. This page will update automatically once verified.
                      </p>
                    </div>
                  </div>
                  {kycStatus?.providerSessionUrl && (
                    <Button asChild variant="outline" className="h-11 rounded-xl w-full sm:w-auto">
                      <a href={kycStatus.providerSessionUrl} target="_blank" rel="noreferrer">
                        <ExternalLink className="w-4 h-4 mr-2" />
                        Continue Verification with Provider
                      </a>
                    </Button>
                  )}
                </div>
              )}

              {(effectiveKycStatus === "not_started" || effectiveKycStatus === "error") && (
                <div className="grid md:grid-cols-2 gap-3.5 sm:gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="legalName">Legal Name</Label>
                    <Input
                      id="legalName"
                      value={legalName}
                      onChange={(event) => setLegalName(event.target.value)}
                      placeholder="John Doe"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="dob">Date of Birth</Label>
                    <Input
                      id="dob"
                      value={dateOfBirth}
                      onChange={(event) => setDateOfBirth(event.target.value)}
                      placeholder="1990-01-01"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="nationalId">National ID</Label>
                    <Input
                      id="nationalId"
                      value={nationalId}
                      onChange={(event) => setNationalId(event.target.value)}
                      placeholder="ID12345678"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="country">Country</Label>
                    <Input
                      id="country"
                      value={country}
                      onChange={(event) => setCountry(event.target.value)}
                      placeholder="Country"
                    />
                  </div>
                  <div className="md:col-span-2 flex items-center gap-3">
                    <Checkbox
                      id="consent"
                      checked={consentAccepted}
                      onCheckedChange={(checked) => setConsentAccepted(Boolean(checked))}
                    />
                    <Label htmlFor="consent" className="text-sm text-muted-foreground">
                      I consent to KYC verification and identity-wallet verification.
                    </Label>
                  </div>
                  <div className="md:col-span-2">
                    <Button variant="accent" onClick={handleKycSubmit} disabled={submittingKyc} className="h-11 rounded-xl w-full sm:w-auto">
                      Start KYC Verification
                    </Button>
                  </div>
                  {effectiveKycStatus === "error" && kycStatus?.lastError && (
                    <div className="md:col-span-2 text-sm text-destructive">
                      {kycStatus.lastError}
                    </div>
                  )}
                </div>
              )}

              {effectiveKycStatus === "rejected" && (
                <div className="flex items-center gap-3 p-4 rounded-xl bg-destructive/10 border border-destructive/20 w-full">
                  <XCircle className="w-5 h-5 text-destructive shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-foreground">Verification rejected</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Your identity verification did not pass. Please contact support.
                    </p>
                  </div>
                </div>
              )}

              {(effectiveKycStatus === "pending" || effectiveKycStatus === "verified" || paymentReadyToPay) && (
                <div className="space-y-4">
                  {/* Chain Selection */}
                  <div className="space-y-2">
                    <Label>Select Blockchain</Label>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                      {(["ethereum", "bsc", "tron", "solana"] as Chain[]).map((chain) => (
                        <Button
                          key={chain}
                          variant={selectedChain === chain ? "accent" : "outline"}
                          className="h-auto py-3"
                          onClick={() => {
                            setSelectedChain(chain);
                            const payReady = readDashboardPayReady();
                            if (payReady && payReady.chain === chain) {
                              setPaymentReadyToPay(true);
                              setWalletAddress(payReady.walletAddress);
                            } else {
                              setPaymentReadyToPay(false);
                            }
                          }}
                          type="button"
                        >
                          <span className="font-semibold capitalize text-sm">
                            {chain === "ethereum" ? "ETH" : chain === "bsc" ? "BSC" : chain.toUpperCase()}
                          </span>
                        </Button>
                      ))}
                    </div>
                  </div>

                  <div className="grid md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="walletAddress">Wallet Address</Label>
                      <Input
                        id="walletAddress"
                        value={walletAddress}
                        onChange={(event) => setWalletAddress(event.target.value)}
                        placeholder={selectedChain === "tron" ? "T..." : selectedChain === "solana" ? "Base58..." : "0x..."}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="messageToSign">Message To Sign</Label>
                    <Textarea
                      id="messageToSign"
                      value={messageToSign}
                      readOnly
                      placeholder="Generate challenge first, then sign this message in your wallet."
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="signature">Wallet Signature</Label>
                    <Textarea
                      id="signature"
                      value={signature}
                      onChange={(event) => setSignature(event.target.value)}
                      placeholder="Paste signature here after signing."
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3">
                    <Button
                      variant="accent"
                      onClick={async (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsWalletModalOpen(true);
                      }}
                      disabled={processingWallet}
                      className="h-11 rounded-xl w-full sm:w-auto"
                      type="button"
                    >
                      {processingWallet ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Connecting...
                        </>
                      ) : (
                        <>
                          <Wallet className="w-4 h-4 mr-2" />
                          Complete & Verify
                        </>
                      )}
                    </Button>
                    {paymentReadyToPay && (
                      <Button
                        id="dashboard-pay-usdt"
                        variant="accent"
                        onClick={handlePayUsdt}
                        disabled={processingWallet}
                        className="h-11 rounded-xl w-full sm:w-auto"
                      >
                        Pay 10 USDT
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>

        {/* Tabs */}
        <motion.div initial="hidden" animate="visible" variants={fadeIn} custom={5}>
          <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
            <TabsList className="app-tabs-rail sm:w-auto max-w-full">
              <TabsTrigger value="wallets" className="app-tabs-trigger">Wallets</TabsTrigger>
              <TabsTrigger value="disclosures" className="app-tabs-trigger">Disclosures</TabsTrigger>
            </TabsList>

            <TabsContent value="wallets" className="space-y-5">
              <div className="app-sticky-subheader">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <h3 className="font-display font-bold text-lg text-foreground">KYC Verified Wallet</h3>
                  <Button variant="outline" size="sm" className="h-10 rounded-xl w-full sm:w-auto" onClick={() => void loadDashboard()}>
                    Refresh
                  </Button>
                </div>
              </div>

              <div className="space-y-3">
                {(dashboardData?.linkedWallets ?? []).map((wallet) => {
                  const walletStatus =
                    wallet.status === "Active"
                      ? "active"
                      : wallet.status === "Pending Verification"
                        ? "pending"
                        : "unlinked";
                  const linkedDateLabel = wallet.linkedAt
                    ? new Date(wallet.linkedAt).toLocaleDateString()
                    : "N/A";
                  const config = statusConfig[walletStatus];
                  return (
                    <Card key={wallet.id} className="fl-app-panel app-list-card rounded-xl">
                      <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div className="flex items-center gap-4 min-w-0">
                          <div className="w-11 h-11 rounded-xl bg-accent/8 border border-accent/10 flex items-center justify-center">
                            <Wallet className="w-5 h-5 text-accent" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-mono text-sm font-semibold text-foreground break-all">{wallet.walletAddress}</p>
                            <p className="text-xs text-muted-foreground mt-0.5">Verified {linkedDateLabel}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 self-start sm:self-auto">
                          <Badge variant="outline" className={`${config.className} rounded-lg px-2.5`}>
                            <config.icon className="w-3 h-3 mr-1" />
                            {config.label}
                          </Badge>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="rounded-lg h-9 w-9">
                                <MoreHorizontal className="w-4 h-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => void handleCopyToClipboard(wallet.walletAddress, "Wallet address")}>
                                Copy Wallet
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => void handleCopyToClipboard(linkedDateLabel, "Linked date")}>
                                Copy Linked Date
                              </DropdownMenuItem>
                              {walletStatus === "active" || walletStatus === "pending" ? (
                                <DropdownMenuItem
                                  className="text-destructive focus:text-destructive"
                                  onClick={() => setWalletPendingRemove(wallet)}
                                >
                                  Remove connection
                                </DropdownMenuItem>
                              ) : null}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
                {(dashboardData?.linkedWallets.length ?? 0) === 0 && (
                  <Card className="fl-app-panel rounded-xl">
                    <CardContent className="app-empty-state">
                      <div className="mx-auto mb-3 w-11 h-11 rounded-xl bg-accent/10 border border-accent/20 flex items-center justify-center">
                        <Wallet className="w-5 h-5 text-accent" />
                      </div>
                      <p className="text-sm font-semibold text-foreground">No verified wallet yet</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Complete wallet verification to activate your first linked wallet.
                      </p>
                    </CardContent>
                  </Card>
                )}
              </div>
            </TabsContent>

            <TabsContent value="disclosures" className="space-y-5">
              <div className="app-sticky-subheader">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <h3 className="font-display font-bold text-lg text-foreground">Disclosure History</h3>
                  <Button variant="outline" size="sm" className="h-10 rounded-xl w-full sm:w-auto" onClick={() => void loadDashboard()}>
                    Refresh
                  </Button>
                </div>
              </div>
              <div className="space-y-3">
                {(dashboardData?.disclosureHistory ?? []).map((disc) => {
                  const disclosureStatus = disc.approvedByUser ? "approved" : "pending";
                  const config = statusConfig[disclosureStatus];
                  return (
                    <Card key={disc.id} className="fl-app-panel app-list-card rounded-xl">
                      <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                        <div className="flex items-center gap-4 min-w-0">
                          <div className="w-11 h-11 rounded-xl bg-accent/8 border border-accent/10 flex items-center justify-center">
                            <FileText className="w-5 h-5 text-accent" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-foreground">
                              {disc.id} - {disc.lawfulRequestReference}
                            </p>
                            <p className="text-xs text-muted-foreground mt-0.5 break-all">
                              Wallet {disc.walletAddress} · {new Date(disc.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 self-start sm:self-auto">
                          <Badge variant="outline" className={`${config.className} rounded-lg px-2.5`}>
                            <config.icon className="w-3 h-3 mr-1" />
                            {config.label}
                          </Badge>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="rounded-lg h-9 w-9">
                                <MoreHorizontal className="w-4 h-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => void handleCopyToClipboard(disc.id, "Disclosure ID")}>
                                Copy Disclosure ID
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => void handleCopyToClipboard(disc.walletAddress, "Wallet address")}>
                                Copy Wallet
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => void handleCopyToClipboard(disc.lawfulRequestReference, "Reference")}>
                                Copy Reference
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
                {(dashboardData?.disclosureHistory.length ?? 0) === 0 && (
                  <Card className="fl-app-panel rounded-xl">
                    <CardContent className="app-empty-state">
                      <div className="mx-auto mb-3 w-11 h-11 rounded-xl bg-accent/10 border border-accent/20 flex items-center justify-center">
                        <FileText className="w-5 h-5 text-accent" />
                      </div>
                      <p className="text-sm font-semibold text-foreground">No disclosure history</p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Disclosure requests and verification updates will appear here once available.
                      </p>
                    </CardContent>
                  </Card>
                )}
              </div>
            </TabsContent>
          </Tabs>
        </motion.div>
      <div className="fl-app-mobile-bar">
        <div className="flex items-center gap-2 overflow-x-auto pb-2">
          <Button
            variant={activeTab === "wallets" ? "accent" : "outline"}
            size="sm"
            className="shrink-0"
            onClick={() => setActiveTab("wallets")}
          >
            Wallets
          </Button>
          <Button
            variant={activeTab === "disclosures" ? "accent" : "outline"}
            size="sm"
            className="shrink-0"
            onClick={() => setActiveTab("disclosures")}
          >
            Disclosures
          </Button>
        </div>
        <Button
          variant="accent"
          className="w-full h-11"
          onClick={handleQuickAction}
          disabled={processingWallet}
        >
          {quickActionLabel}
        </Button>
      </div>

      <WalletSelectModal
        open={isWalletModalOpen}
        onOpenChange={(open) => {
          if (!processingWallet) {
            setIsWalletModalOpen(open);
          }
        }}
        selectedChain={selectedChain}
        onSelectWallet={handleConnectAndSignWallet}
        isConnecting={processingWallet}
      />

      <AlertDialog
        open={walletPendingRemove !== null}
        onOpenChange={(open) => {
          if (!open && !isRemovingWallet) {
            setWalletPendingRemove(null);
          }
        }}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Remove wallet connection?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs leading-relaxed">
              This disconnects{" "}
              <span className="font-mono text-foreground/90 break-all">{walletPendingRemove?.walletAddress}</span> from
              your account. You can link a different wallet afterward using Connect wallet.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl" disabled={isRemovingWallet}>
              Cancel
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              className="rounded-xl"
              disabled={isRemovingWallet}
              onClick={() => void confirmRemoveWallet()}
            >
              {isRemovingWallet ? (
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
    </FIUlinkAppShell>
  );
};

export default Dashboard;
