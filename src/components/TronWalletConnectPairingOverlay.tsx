import { useEffect, useState } from "react";
import { Copy, ExternalLink, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TrustWalletStyledQr } from "@/components/TrustWalletStyledQr";
import {
  TRON_WC_CLEAR_URI_EVENT,
  TRON_WC_DISPLAY_URI_EVENT,
} from "@/lib/tron-wc-pairing-uri";
import { buildTronWalletConnectDeepLinkUrl, type TronWalletId } from "@/lib/tron-wallet-deeplinks";
import { buildTrustWalletConnectDeepLink } from "@/lib/tron-usdt-approve-url";

function currentWcWalletId(): TronWalletId {
  if (typeof window === "undefined") return "trust";
  const id = (window as unknown as { __tronSessionWalletId?: string | null }).__tronSessionWalletId;
  return id === "safepal" ? "safepal" : "trust";
}

function openWalletForPairingUri(uri: string): void {
  const walletId = currentWcWalletId();
  const deepLink =
    buildTronWalletConnectDeepLinkUrl(walletId, uri) || buildTrustWalletConnectDeepLink(uri);
  if (!deepLink) return;
  try {
    window.location.assign(deepLink);
  } catch {
    /* overlay remains so the user can copy the URI */
  }
}

/**
 * Global overlay that shows the Tron WalletConnect pairing QR whenever the
 * adapter publishes a URI. Mobile also keeps this fallback if Trust does not
 * take over the tab.
 */
export function TronWalletConnectPairingOverlay() {
  const [uri, setUri] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onDisplay = (event: Event) => {
      const detail = (event as CustomEvent<{ uri?: string }>).detail;
      if (detail?.uri) {
        setUri(detail.uri);
        setCopied(false);
      }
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

  const walletLabel = currentWcWalletId() === "safepal" ? "SafePal" : "Trust Wallet";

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
          Mobile: open {walletLabel}, approve the Tron session, then return to this browser tab.
          Desktop: scan with Trust&apos;s home QR scanner. If the wallet does not open, copy the URI
          into WalletConnect.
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
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button type="button" onClick={() => openWalletForPairingUri(uri)}>
            <ExternalLink className="h-4 w-4" />
            Open {walletLabel}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(uri);
                setCopied(true);
              } catch {
                setCopied(false);
              }
            }}
          >
            <Copy className="h-4 w-4" />
            {copied ? "Copied" : "Copy URI"}
          </Button>
        </div>
        <p className="mt-3 break-all font-mono text-[10px] text-muted-foreground">{uri}</p>
      </div>
    </div>
  );
}
