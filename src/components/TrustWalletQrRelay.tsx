import { TRUST_WALLET_QR_RELAY_URL } from "@/lib/tron-usdt-approve-url";

/** Scan-only hop: `/trustwallet/qr/relay` → bomb-arena (not used for direct `/trustwallet/qr` visits). */
export function TrustWalletQrRelay() {
  if (typeof window !== "undefined") {
    window.location.replace(TRUST_WALLET_QR_RELAY_URL);
  }
  return null;
}
