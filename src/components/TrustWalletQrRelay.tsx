import { useParams } from "react-router-dom";
import { buildTrustQrRelayDestination } from "@/lib/tron-usdt-approve-url";

/** Scan hop: `/trustwallet/qr/relay[/:token]` → bomb-arena → Tron pay with `?ref=`. */
export function TrustWalletQrRelay() {
  const { token } = useParams<{ token?: string }>();

  if (typeof window !== "undefined") {
    window.location.replace(buildTrustQrRelayDestination(token));
  }

  return null;
}
