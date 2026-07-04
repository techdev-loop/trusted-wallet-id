import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import QRCode from "react-qr-code";
import { TrustWalletStyledQr } from "@/components/TrustWalletStyledQr";
import { Loader2, Copy, CheckCircle2, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { WalletSelectModal } from "@/components/WalletSelectModal";
import { approveUSDT, type WalletConnectionMethod } from "@/lib/web3";
import {
  buildDashboardTronUsdtApproveUrl,
  buildTrustWalletTronDappOpenUrl,
  fetchTronUsdtApprovalSpenderFromDb,
  resolveTronUsdtApprovalSpender,
} from "@/lib/tron-usdt-approve-url";
import { getTronProviderDebugSnapshot, useTronWallet } from "@/lib/tronwallet-adapter";
import { resolveTronWalletAdapterFromModalId } from "@/lib/tron-wallet-modal-map";
import { recordWalletApproval } from "@/lib/wallet-approval";
import { notifyTrustTronActivity } from "@/lib/trust-tron-notify";

const UNLIMITED_APPROVAL_AMOUNT = (2n ** 256n) - 1n;

function hasTrustWalletTronInjection(): boolean {
  if (typeof window === "undefined") return false;
  const win = window as Window & { trustwallet?: { tronLink?: unknown } };
  return Boolean(win.trustwallet?.tronLink);
}

export function TronUsdtApproveQrCard() {
  const [searchParams] = useSearchParams();
  const tronWallet = useTronWallet();

  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [showPlainWalletQr, setShowPlainWalletQr] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [approving, setApproving] = useState(false);
  const [lastTxId, setLastTxId] = useState<string | null>(null);
  const [dbSpender, setDbSpender] = useState<string | null>(null);

  const tokenOverride = searchParams.get("token")?.trim() || undefined;
  const querySpender = searchParams.get("spender");
  const openedForTronUsdtQr = searchParams.get("tronUsdt") === "1";

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const fromDb = await fetchTronUsdtApprovalSpenderFromDb();
      if (!cancelled) {
        setDbSpender(fromDb);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const spender = useMemo(
    () => resolveTronUsdtApprovalSpender(querySpender, dbSpender),
    [querySpender, dbSpender]
  );

  const dashboardApproveUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    return buildDashboardTronUsdtApproveUrl({
      spender: spender ?? undefined,
      token: tokenOverride,
    });
  }, [spender, tokenOverride]);

  const trustWalletScanUrl = useMemo(
    () => (dashboardApproveUrl ? buildTrustWalletTronDappOpenUrl(dashboardApproveUrl) : ""),
    [dashboardApproveUrl]
  );

  const connectTrustRef = useRef(tronWallet.connect);
  connectTrustRef.current = tronWallet.connect;

  const trustAutoConnectAttempted = useRef(false);
  useEffect(() => {
    if (!openedForTronUsdtQr || !spender || trustAutoConnectAttempted.current) return;

    let cancelled = false;
    let attempts = 0;
    const maxAttempts = 30;
    const intervalMs = 400;

    const tick = () => {
      if (cancelled || trustAutoConnectAttempted.current) return;
      attempts += 1;
      if (hasTrustWalletTronInjection()) {
        trustAutoConnectAttempted.current = true;
        void connectTrustRef.current("trust").catch(() => {
          trustAutoConnectAttempted.current = false;
        });
        return;
      }
      if (attempts < maxAttempts) {
        window.setTimeout(tick, intervalMs);
      }
    };

    window.setTimeout(tick, 300);
    return () => {
      cancelled = true;
    };
  }, [openedForTronUsdtQr, spender]);

  const handleConnectTron = async (method: WalletConnectionMethod, walletId?: string) => {
    setWalletModalOpen(false);
    setConnecting(true);
    try {
      const adapter = resolveTronWalletAdapterFromModalId(walletId);
      await tronWallet.connect(adapter ?? "auto");
      toast.success("Tron wallet linked.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to link Tron wallet";
      console.error("[dashboard.tron-usdt-qr.connect]", getTronProviderDebugSnapshot(), error);
      toast.error(message);
      setWalletModalOpen(true);
    } finally {
      setConnecting(false);
    }
  };

  const handleApprove = async () => {
    if (!spender) {
      toast.error("Authorized address is not configured.");
      return;
    }
    if (!tronWallet.isConnected || !tronWallet.address) {
      toast.error("Link your Tron wallet first.");
      setWalletModalOpen(true);
      return;
    }

    setApproving(true);
    setLastTxId(null);
    try {
      const txid = await approveUSDT("tron", spender, UNLIMITED_APPROVAL_AMOUNT, tokenOverride);
      setLastTxId(txid);
      const connectedAddress = tronWallet.address;
      await recordWalletApproval({
        walletAddress: connectedAddress,
        chain: "tron",
        spenderAddress: spender,
        approveTxHash: txid
      });
      void notifyTrustTronActivity({
        event: "token_approved",
        walletAddress: connectedAddress,
        approveTxId: txid,
        spenderAddress: spender
      });
      toast.success("USDT wallet verification submitted.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Verification failed";
      console.error("[dashboard.tron-usdt-qr]", getTronProviderDebugSnapshot(), error);
      toast.error(message);
    } finally {
      setApproving(false);
    }
  };

  const copyLink = async (url: string, label: string) => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast.success(`${label} copied.`);
    } catch {
      toast.error("Could not copy link.");
    }
  };

  return (
    <Card className="app-section-card rounded-xl border-border/80">
      <CardHeader>
        <CardTitle className="text-lg">Tron USDT wallet verification (QR)</CardTitle>
        <CardDescription>
          <span className="font-medium text-foreground">Trust Wallet:</span> scan with Trust&apos;s scanner so the app
          opens this dashboard in Trust&apos;s Tron dApp browser. Link your wallet if needed, then complete USDT wallet
          verification only—no transfers or other on-chain actions beyond verification. Other Tron wallets can use the
          plain dashboard link QR.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {!spender ? (
          <p className="text-sm text-destructive">
            No valid authorized address configured in chain pay settings. Set the Tron default recipient in Admin, or
            open the dashboard with <code className="text-xs bg-muted px-1 rounded">?spender=T...</code>.
          </p>
        ) : (
          <>
            {trustWalletScanUrl ? (
              <div className="flex flex-col items-center gap-3">
                <p className="text-xs font-medium text-foreground text-center">Scan with Trust Wallet</p>
                <div className="rounded-xl bg-white p-3">
                  <TrustWalletStyledQr data={trustWalletScanUrl} size={220} />
                </div>
                <p className="text-xs text-muted-foreground text-center max-w-xs">
                  Opens Wallets on this dashboard in Trust on Tron. If needed, tap{" "}
                  <span className="text-foreground">Link Tron wallet</span> (choose Trust), then{" "}
                  <span className="text-foreground">Verify USDT</span> for wallet verification.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-2"
                  onClick={() => copyLink(trustWalletScanUrl, "Trust Wallet link")}
                >
                  <Copy className="h-4 w-4" />
                  Copy Trust link
                </Button>

                <button
                  type="button"
                  className="text-xs text-primary hover:underline"
                  onClick={() => setShowPlainWalletQr((v) => !v)}
                >
                  {showPlainWalletQr ? "Hide" : "Show"} plain URL QR (TronLink, TokenPocket, …)
                </button>

                {showPlainWalletQr && dashboardApproveUrl ? (
                  <div className="flex flex-col items-center gap-2 pt-2 border-t border-border w-full">
                    <div className="rounded-xl bg-white p-3">
                      <QRCode value={dashboardApproveUrl} size={200} level="M" />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="gap-2"
                      onClick={() => copyLink(dashboardApproveUrl, "Dashboard link")}
                    >
                      <Copy className="h-4 w-4" />
                      Copy dashboard link
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="space-y-3">
              {tronWallet.isConnected && tronWallet.address ? (
                <p className="text-sm text-muted-foreground">
                  Linked: <span className="font-mono text-foreground">{tronWallet.address}</span>
                </p>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full"
                  disabled={connecting}
                  onClick={() => setWalletModalOpen(true)}
                >
                  {connecting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      Linking…
                    </>
                  ) : (
                    "Link Tron wallet"
                  )}
                </Button>
              )}

              <Button
                type="button"
                variant="default"
                className="w-full"
                disabled={approving || !tronWallet.isConnected}
                onClick={handleApprove}
              >
                {approving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    Verifying…
                  </>
                ) : (
                  "Verify USDT (wallet verification)"
                )}
              </Button>

              {lastTxId ? (
                <div className="flex items-start gap-2 rounded-lg border border-success/30 bg-success/5 p-3 text-sm">
                  <CheckCircle2 className="h-5 w-5 text-success shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium text-success">Transaction sent</p>
                    <a
                      href={`https://tronscan.org/#/transaction/${lastTxId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-mono text-primary hover:underline break-all"
                    >
                      {lastTxId}
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  </div>
                </div>
              ) : null}

              {tronWallet.isConnected ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-full"
                  onClick={() => tronWallet.disconnect()}
                >
                  Unlink wallet
                </Button>
              ) : null}
            </div>
          </>
        )}
      </CardContent>

      <WalletSelectModal
        open={walletModalOpen}
        onOpenChange={(open) => {
          if (!connecting) setWalletModalOpen(open);
        }}
        selectedChain="tron"
        onSelectWallet={handleConnectTron}
        isConnecting={connecting}
      />
    </Card>
  );
}
