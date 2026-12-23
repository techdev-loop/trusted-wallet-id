/**
 * Shared Tron WalletConnect pairing URI bus.
 *
 * @tronweb3/walletconnect-tron calls createAppKit when connect() is invoked
 * without `onUri`. That second AppKit conflicts with an already-mounted EVM
 * Reown AppKit and throws "Cannot read properties of undefined (reading 'chains')".
 *
 * When EVM AppKit is already mounted, pass `onUri` and publish the URI here so
 * the pairing overlay can show a QR. Otherwise WalletConnectAdapter.connect()
 * opens the WalletConnect window.
 */

export const TRON_WC_DISPLAY_URI_EVENT = "fiulink:tron-wc-display-uri";
export const TRON_WC_CLEAR_URI_EVENT = "fiulink:tron-wc-clear-uri";

export function normalizeWalletConnectPairingUri(uri: unknown): string | null {
  if (uri == null) return null;
  const s = (typeof uri === "string" ? uri : String(uri)).trim();
  if (s.length < 12) return null;
  if (!s.toLowerCase().startsWith("wc:")) return null;
  return s;
}

export function publishTronWalletConnectUri(uri: unknown): string | null {
  const normalized = normalizeWalletConnectPairingUri(uri);
  if (!normalized || typeof window === "undefined") return normalized;
  window.dispatchEvent(
    new CustomEvent(TRON_WC_DISPLAY_URI_EVENT, { detail: { uri: normalized } })
  );
  return normalized;
}

export function clearTronWalletConnectUri(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(TRON_WC_CLEAR_URI_EVENT));
}
