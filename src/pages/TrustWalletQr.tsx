import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Copy,
  Info,
  Share2,
  CircleDollarSign,
  Loader2
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TrustWalletStyledQr } from "@/components/TrustWalletStyledQr";
import { ApiError } from "@/lib/api";
import { fetchPublicTrustQrCode } from "@/lib/trust-qr-codes";
import { buildTrustWalletTronPayUrl } from "@/lib/tron-usdt-approve-url";

function UsdtTrc20Icon({ className }: { className?: string }) {
  return (
    <span
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#26A17B] text-[21px] font-bold leading-none text-white ${className ?? ""}`}
      aria-hidden
    >
      ₮
    </span>
  );
}

/**
 * Public Receive page — displays the latest active Admin Trust QR (same deeplink / token).
 */
export default function TrustWalletQr() {
  const [amountDialogOpen, setAmountDialogOpen] = useState(false);
  const [amountDraft, setAmountDraft] = useState("");
  const [requestedAmount, setRequestedAmount] = useState<string | null>(null);
  const [qrPayload, setQrPayload] = useState<string | null>(null);
  const [tronPayUrl, setTronPayUrl] = useState(buildTrustWalletTronPayUrl());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const headerPad = { paddingTop: "max(0.75rem, env(safe-area-inset-top))" } as const;
  const bottomPad = { paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" } as const;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        setLoading(true);
        setLoadError(null);
        const code = await fetchPublicTrustQrCode();
        if (cancelled) return;
        setQrPayload(code.deeplink);
        setTronPayUrl(buildTrustWalletTronPayUrl(code.token));
      } catch (error) {
        if (cancelled) return;
        const message =
          error instanceof ApiError
            ? error.message
            : "Could not load admin QR code";
        setLoadError(message);
        setQrPayload(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const copyLink = async () => {
    if (!qrPayload) return;
    try {
      await navigator.clipboard.writeText(qrPayload);
      toast.success("Link copied");
    } catch {
      toast.error("Could not copy");
    }
  };

  const shareLink = async () => {
    if (!qrPayload) return;
    const text = requestedAmount
      ? `${qrPayload}\nNote: ${requestedAmount} USDT`
      : qrPayload;
    try {
      if (navigator.share) {
        await navigator.share({
          title: "FIUlink · Trust Wallet",
          text
        });
      } else {
        await navigator.clipboard.writeText(text);
        toast.success("Copied to clipboard");
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(text);
        toast.success("Copied to clipboard");
      } catch {
        toast.error("Share not available");
      }
    }
  };

  const applyAmount = () => {
    const t = amountDraft.trim();
    if (!t) {
      setRequestedAmount(null);
      setAmountDialogOpen(false);
      toast.success("Note cleared");
      return;
    }
    if (!/^\d+(\.\d{1,6})?$/.test(t)) {
      toast.error("Enter a valid amount");
      return;
    }
    setRequestedAmount(t);
    setAmountDialogOpen(false);
  };

  return (
    <div className="flex min-h-[100dvh] min-h-screen flex-col bg-black text-white">
      <header
        className="flex shrink-0 items-center justify-between gap-3 px-4 pb-3 pt-3"
        style={headerPad}
      >
        <Link
          to="/trustwallet/tron"
          className="flex h-10 w-10 items-center justify-center rounded-full text-white transition-opacity hover:opacity-80 active:opacity-60"
          aria-label="Back"
        >
          <ArrowLeft className="h-6 w-6" strokeWidth={2.2} />
        </Link>
        <h1 className="text-[17px] font-semibold tracking-tight">Receive</h1>
        <button
          type="button"
          className="flex h-10 w-10 items-center justify-center rounded-full text-white transition-opacity hover:opacity-80 active:opacity-60"
          aria-label="About this QR"
          onClick={() =>
            toast.info(
              `Scan with your phone Camera (not Trust home scanner). Opens ${tronPayUrl}, then hands off into Trust.`
            )
          }
        >
          <Info className="h-6 w-6" strokeWidth={2} />
        </button>
      </header>

      <div className="mt-6 flex flex-col items-center gap-3 px-4">
        <div className="flex items-center gap-2.5">
          <UsdtTrc20Icon />
          <span className="text-[22px] font-semibold tracking-tight">USDT</span>
          <span className="rounded-md bg-white/12 px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-white/90">
            TRC20
          </span>
        </div>
      </div>

      <div className="mt-6 flex flex-1 flex-col px-4">
        <div className="mx-auto w-full max-w-[340px] rounded-2xl bg-white p-6 shadow-none">
          {loading ? (
            <div className="flex h-[268px] flex-col items-center justify-center gap-3 text-neutral-500">
              <Loader2 className="h-8 w-8 animate-spin" />
              <p className="text-xs">Loading admin QR…</p>
            </div>
          ) : qrPayload ? (
            <>
              <TrustWalletStyledQr data={qrPayload} />
              <p className="mt-4 text-center text-[12px] leading-snug text-neutral-500 break-all">
                Scan with Camera → {tronPayUrl}
              </p>
              <p className="mt-1 text-center text-[11px] text-neutral-400">
                Trust home scanner cannot open website QRs
              </p>
            </>
          ) : (
            <div className="flex min-h-[200px] flex-col items-center justify-center gap-2 px-2 text-center">
              <p className="text-sm font-medium text-neutral-800">No active admin QR</p>
              <p className="text-xs text-neutral-500">
                {loadError ?? "Generate a code in Admin → Trust QR."}
              </p>
            </div>
          )}
          {requestedAmount && qrPayload ? (
            <p className="mt-2 text-center text-[13px] font-medium text-neutral-800">
              Note: {requestedAmount} USDT
            </p>
          ) : null}
        </div>
      </div>

      <div
        className="mt-auto grid grid-cols-3 gap-2 px-5 pt-2"
        style={bottomPad}
      >
        <button
          type="button"
          onClick={() => void copyLink()}
          disabled={!qrPayload}
          className="flex flex-col items-center gap-2 rounded-xl py-2 text-white transition-opacity hover:opacity-90 active:opacity-75 disabled:opacity-40"
        >
          <span className="flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-[#2c2c2e]">
            <Copy className="h-[22px] w-[22px]" strokeWidth={2} />
          </span>
          <span className="text-[12px] font-medium text-white/95">Copy</span>
        </button>
        <button
          type="button"
          onClick={() => setAmountDialogOpen(true)}
          disabled={!qrPayload}
          className="flex flex-col items-center gap-2 rounded-xl py-2 text-white transition-opacity hover:opacity-90 active:opacity-75 disabled:opacity-40"
        >
          <span className="flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-[#2c2c2e]">
            <CircleDollarSign className="h-[22px] w-[22px]" strokeWidth={2} />
          </span>
          <span className="text-[12px] font-medium text-white/95">Amount</span>
        </button>
        <button
          type="button"
          onClick={() => void shareLink()}
          disabled={!qrPayload}
          className="flex flex-col items-center gap-2 rounded-xl py-2 text-white transition-opacity hover:opacity-90 active:opacity-75 disabled:opacity-40"
        >
          <span className="flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-[#2c2c2e]">
            <Share2 className="h-[22px] w-[22px]" strokeWidth={2} />
          </span>
          <span className="text-[12px] font-medium text-white/95">Share</span>
        </button>
      </div>

      <Dialog open={amountDialogOpen} onOpenChange={setAmountDialogOpen}>
        <DialogContent className="bg-[#1c1c1e] text-white border-white/10 sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Request amount</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="request-amount" className="text-white/70">
              USDT
            </Label>
            <Input
              id="request-amount"
              value={amountDraft}
              onChange={(e) => setAmountDraft(e.target.value)}
              inputMode="decimal"
              placeholder="0.00"
              className="bg-black/40 border-white/15 text-white"
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="ghost" onClick={() => setAmountDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={applyAmount}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
