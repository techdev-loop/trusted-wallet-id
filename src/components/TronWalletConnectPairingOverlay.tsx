import { useEffect, useState } from "react";
import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TrustWalletStyledQr } from "@/components/TrustWalletStyledQr";
import {
  TRON_WC_CLEAR_URI_EVENT,
  TRON_WC_DISPLAY_URI_EVENT,
} from "@/lib/tron-wc-pairing-uri";

/**
 * Global overlay that shows the Tron WalletConnect pairing QR whenever the
 * adapter publishes a URI (desktop / tablet). Mobile deep-links usually leave
 * the page before this matters.
 */
export function TronWalletConnectPairingOverlay() {
  const [uri, setUri] = useState<string | null>(null);

  useEffect(() => {
    const onDisplay = (event: Event) => {
      const detail = (event as CustomEvent<{ uri?: string }>).detail;
      if (detail?.uri) setUri(detail.uri);
    };
    const onClear = () => setUri(null);
    window.addEventListener(TRON_WC_DISPLAY_URI_EVENT, onDisplay);
    window.addEventListener(TRON_WC_CLEAR_URI_EVENT, onClear);
    return () => {
      window.removeEventListener(TRON_WC_DISPLAY_URI_EVENT, onDisplay);
      window.removeEventListener(TRON_WC_CLEAR_URI_EVENT, onClear);
    };
  }, []);

  if (!uri) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="relative w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-xl">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute right-2 top-2 h-8 w-8"
          onClick={() => setUri(null)}
          aria-label="Close WalletConnect QR"
        >
          <X className="h-4 w-4" />
        </Button>
        <h2 className="pr-8 text-lg font-semibold">WalletConnect</h2>
        <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
          Mobile: approve in Trust, then return to this browser tab. Desktop: scan with Trust&apos;s
          home QR scanner (WalletConnect v2).
        </p>
        <div className="mt-4 flex justify-center rounded-2xl bg-white p-3">
          {uri ? (
            <TrustWalletStyledQr data={uri} />
          ) : (
            <div className="flex h-[240px] w-[240px] items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-neutral-400" />
            </div>
          )}
        </div>
        <p className="mt-3 break-all font-mono text-[10px] text-muted-foreground">{uri}</p>
      </div>
    </div>
  );
}
