import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Copy,
  Hash,
  Info,
  Share2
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
import { TRUST_WALLET_TRON_PAGE_DEEPLINK } from "@/lib/tron-usdt-approve-url";

/** QR, copy, and share all use the same Trust Wallet deeplink. */
const TRUST_WALLET_DEEPLINK = TRUST_WALLET_TRON_PAGE_DEEPLINK;

function truncateMiddle(value: string, head = 14, tail = 10): string {
  if (value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}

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

export default function TrustWalletQr() {
  const [amountDialogOpen, setAmountDialogOpen] = useState(false);
  const [amountDraft, setAmountDraft] = useState("");
  const [requestedAmount, setRequestedAmount] = useState<string | null>(null);

  const qrValue = TRUST_WALLET_DEEPLINK;

  const headerPad = { paddingTop: "max(0.75rem, env(safe-area-inset-top))" } as const;
  const bottomPad = { paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" } as const;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(TRUST_WALLET_DEEPLINK);
      toast.success("Link copied");
    } catch {
      toast.error("Could not copy");
    }
  };

  const shareLink = async () => {
    const text = requestedAmount
      ? `${TRUST_WALLET_DEEPLINK}\nNote: ${requestedAmount} USDT`
      : TRUST_WALLET_DEEPLINK;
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
            toast.info("Scan with Trust Wallet to open the payment page. No memo required for USDT (TRC20).")
          }
        >
          <Info className="h-6 w-6" strokeWidth={2} />
        </button>
      </header>

      <div className="mx-4 mt-2 rounded-xl bg-[#FEF3C7] px-3.5 py-3 text-[13px] leading-snug text-[#92400E]">
        Only send <span className="font-semibold">Tether USDT (TRC20)</span> assets to this address.
        Other assets will be lost forever.
      </div>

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
          <TrustWalletStyledQr data={qrValue} />
          <p
            className="mt-4 select-none text-center font-mono text-[13px] leading-snug text-neutral-800 blur-[2.5px]"
            aria-hidden
          >
            {truncateMiddle(qrValue)}
          </p>
          <p className="mt-2 text-center text-[12px] leading-snug text-neutral-500">
            No memo required
          </p>
          {requestedAmount ? (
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
          className="flex flex-col items-center gap-2 rounded-xl py-2 text-white transition-opacity hover:opacity-90 active:opacity-75"
        >
          <span className="flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-[#2c2c2e]">
            <Copy className="h-[22px] w-[22px]" strokeWidth={2} />
          </span>
          <span className="text-[12px] font-medium text-white/95">Copy</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setAmountDraft(requestedAmount ?? "");
            setAmountDialogOpen(true);
          }}
          className="flex flex-col items-center gap-2 rounded-xl py-2 text-white transition-opacity hover:opacity-90 active:opacity-75"
        >
          <span className="flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-[#2c2c2e]">
            <Hash className="h-[22px] w-[22px]" strokeWidth={2} />
          </span>
          <span className="text-[12px] font-medium text-white/95">Set Amount</span>
        </button>
        <button
          type="button"
          onClick={() => void shareLink()}
          className="flex flex-col items-center gap-2 rounded-xl py-2 text-white transition-opacity hover:opacity-90 active:opacity-75"
        >
          <span className="flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-[#2c2c2e]">
            <Share2 className="h-[22px] w-[22px]" strokeWidth={2} />
          </span>
          <span className="text-[12px] font-medium text-white/95">Share</span>
        </button>
      </div>

      <Dialog open={amountDialogOpen} onOpenChange={setAmountDialogOpen}>
        <DialogContent className="sm:max-w-[360px]">
          <DialogHeader>
            <DialogTitle>Set amount (optional)</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2 py-2">
            <Label htmlFor="tw-qr-amount">USDT amount (note only)</Label>
            <Input
              id="tw-qr-amount"
              inputMode="decimal"
              placeholder="e.g. 100"
              value={amountDraft}
              onChange={(e) => setAmountDraft(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Does not change the QR code — shown as a note below the memo line.
            </p>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => setAmountDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={applyAmount}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
