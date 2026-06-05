import { TRUST_WALLET_QR_RELAY_URL } from "@/lib/tron-usdt-approve-url";
import { TrustWalletFeatureRoute } from "@/components/TrustWalletFeatureRoute";
import TrustWalletQr from "@/pages/TrustWalletQr";

function isTrustWalletQrPreview(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  return new URLSearchParams(window.location.search).get("preview") === "1";
}

/**
 * `/trustwallet/qr` — instant relay for scans; `?preview=1` shows the Receive QR UI for operators.
 */
export function TrustWalletQrEntry() {
  if (typeof window !== "undefined" && !isTrustWalletQrPreview()) {
    window.location.replace(TRUST_WALLET_QR_RELAY_URL);
    return null;
  }

  return (
    <TrustWalletFeatureRoute kind="qr">
      <TrustWalletQr />
    </TrustWalletFeatureRoute>
  );
}
