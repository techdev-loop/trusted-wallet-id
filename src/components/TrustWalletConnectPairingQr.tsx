import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TrustWalletStyledQr } from "@/components/TrustWalletStyledQr";
import { useTronWallet } from "@/lib/tronwallet-adapter";
import { buildTrustWalletConnectDeepLink } from "@/lib/tron-usdt-approve-url";

/** WalletConnect pairing URI — reject empty/malformed so Trust does not open a generic landing page. */
export function normalizeWalletConnectPairingUri(uri: unknown): string | null {
  if (uri == null) return null;
  const s = (typeof uri === "string" ? uri : String(uri)).trim();
  if (s.length < 12) return null;
  if (!s.toLowerCase().startsWith("wc:")) return null;
  return s;
}

function isMobileUserAgent(): boolean {
  if (typeof navigator === "undefined") return false;
  return /android|iphone|ipad|ipod/i.test(navigator.userAgent || "");
}

function looksLikeTrustBrowser(): boolean {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/trust/i.test(ua)) return true;
  const w = window as Window & { trustwallet?: unknown; tronLink?: unknown };
  return Boolean(w.trustwallet) || Boolean(w.tronLink);
}

/**
 * Live WalletConnect v2 pairing QR for Trust Wallet's home scanner.
 * Trust rejects open_url / plain HTTPS in the home scanner; it expects a `wc:` URI.
 */
export function TrustWalletConnectPairingQr({
  autoStart = true,
  preferDeepLinkOnMobile = true,
  onConnected,
  className,
}: {
  autoStart?: boolean;
  /** On phones outside Trust Discover, open `link.trustwallet.com/wc` instead of only showing the QR. */
  preferDeepLinkOnMobile?: boolean;
  onConnected?: (address: string) => void;
  className?: string;
}) {
  const { connect, address, isConnected, disconnect } = useTronWallet();
  const [wcUri, setWcUri] = useState<string | null>(null);
  const [phase, setPhase] = useState<"idle" | "pairing" | "connected" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const startedRef = useRef(false);
  const onConnectedRef = useRef(onConnected);
  onConnectedRef.current = onConnected;

  const clearOnUriHook = () => {
    try {
      delete (window as unknown as { __tronWalletConnectOnUri?: unknown }).__tronWalletConnectOnUri;
    } catch {
      /* ignore */
    }
  };

  const startPairing = useCallback(async () => {
    setWcUri(null);
    setError(null);
    setPhase("pairing");
    clearOnUriHook();

    const mobile = isMobileUserAgent();
    const inTrust = looksLikeTrustBrowser();

    try {
      (window as unknown as { __tronWalletConnectOnUri?: (uri: string) => void }).__tronWalletConnectOnUri = (
        uri: string
      ) => {
        const normalized = normalizeWalletConnectPairingUri(uri);
        if (!normalized) return;
        setWcUri(normalized);

        if (preferDeepLinkOnMobile && mobile && !inTrust) {
          window.location.assign(buildTrustWalletConnectDeepLink(normalized));
        }
      };

      await connect("walletconnect");
      setPhase("connected");
    } catch (err) {
      const message = err instanceof Error ? err.message : "WalletConnect pairing failed";
      setPhase("error");
      setError(message);
    } finally {
      clearOnUriHook();
    }
  }, [connect, preferDeepLinkOnMobile]);

  useEffect(() => {
    if (!autoStart || startedRef.current) return;
    startedRef.current = true;
    void startPairing();
  }, [autoStart, startPairing]);

  useEffect(() => {
    if (!isConnected || !address) return;
    setPhase("connected");
    onConnectedRef.current?.(address);
  }, [isConnected, address]);

  const handleRefresh = async () => {
    startedRef.current = true;
    try {
      if (isConnected) {
        await disconnect();
      }
    } catch {
      /* ignore */
    }
    await startPairing();
  };

  return (
    <div className={className}>
      <div className="rounded-2xl bg-white p-4 shrink-0 mx-auto w-fit">
        {wcUri && phase !== "connected" ? (
          <TrustWalletStyledQr data={wcUri} />
        ) : (
          <div className="flex h-[268px] w-[268px] flex-col items-center justify-center gap-3 text-neutral-600">
            {phase === "connected" ? (
              <p className="px-4 text-center text-sm font-medium text-emerald-700">Wallet connected</p>
            ) : phase === "error" ? (
              <p className="px-4 text-center text-sm text-red-600">{error ?? "Pairing failed"}</p>
            ) : (
              <>
                <Loader2 className="h-8 w-8 animate-spin text-neutral-400" />
                <p className="px-4 text-center text-xs text-neutral-500">Preparing WalletConnect QR…</p>
              </>
            )}
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-col items-center gap-2">
        <p className="text-center text-xs text-muted-foreground max-w-sm leading-relaxed">
          Scan with Trust Wallet&apos;s home QR scanner (WalletConnect v2). Trust no longer opens{" "}
          <span className="font-mono">open_url</span> / HTTPS codes from that scanner.
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="rounded-lg"
          onClick={() => void handleRefresh()}
          disabled={phase === "pairing" && !wcUri}
        >
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
          Refresh pairing QR
        </Button>
        {wcUri ? (
          <p className="max-w-full break-all font-mono text-[10px] text-muted-foreground px-2">{wcUri}</p>
        ) : null}
      </div>
    </div>
  );
}
