import { useEffect, useRef, useState } from "react";
import { Copy, ExternalLink, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TrustWalletStyledQr } from "@/components/TrustWalletStyledQr";
import {
  TRON_WC_CLEAR_URI_EVENT,
  TRON_WC_DISPLAY_URI_EVENT,
} from "@/lib/tron-wc-pairing-uri";
import {
  buildTronWalletConnectDeepLinkUrl,
  isMobileBrowser,
  type TronWalletId,
} from "@/lib/tron-wallet-deeplinks";
import { buildTrustWalletConnectDeepLink } from "@/lib/tron-usdt-approve-url";

function currentWcWalletId(): TronWalletId {
  if (typeof window === "undefined") return "trust";
  const id = (window as unknown as { __tronSessionWalletId?: string | null }).__tronSessionWalletId;
  return id === "safepal" ? "safepal" : "trust";
}

function pairingDeepLink(uri: string): string | null {
  const walletId = currentWcWalletId();
  return buildTronWalletConnectDeepLinkUrl(walletId, uri) || buildTrustWalletConnectDeepLink(uri) || null;
}

/**
 * Global overlay that shows the Tron WalletConnect pairing QR whenever the
 * adapter publishes a URI. The dApp tab stays put; Trust/SafePal scan the QR
 * or the user can copy the `wc:` URI.
 */
export function TronWalletConnectPairingOverlay() {
  const [uri, setUri] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const autoOpenedUri = useRef<string | null>(null);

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

  useEffect(() => {
    if (!uri || !isMobileBrowser()) return;
    const deepLink = pairingDeepLink(uri);
    if (!deepLink || autoOpenedUri.current === uri) return;
    autoOpenedUri.current = uri;
    window.location.href = deepLink;
  }, [uri]);

  if (!uri) return null;

  const walletLabel = currentWcWalletId() === "safepal" ? "SafePal" : "Trust Wallet";
  const deepLink = pairingDeepLink(uri);
  const showNativeOpen = Boolean(deepLink) && isMobileBrowser();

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
          Scan this WalletConnect QR with {walletLabel}, approve the Tron session, then return to
          this browser tab. You can also copy the URI into WalletConnect.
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
        <div className={`mt-4 grid gap-2 ${showNativeOpen ? "grid-cols-2" : "grid-cols-1"}`}>
          {showNativeOpen && deepLink ? (
            <Button type="button" asChild>
              <a href={deepLink}>
                <ExternalLink className="h-4 w-4" />
                Open {walletLabel} app
              </a>
            </Button>
          ) : null}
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
