import { useEffect } from "react";
import { TRUST_WALLET_FEATURES_OFFLINE_DEFAULT } from "@/lib/trust-wallet-features";

/** Sends the browser to an external URL (used when Trust Wallet pages are disabled). */
export function ExternalRedirect({
  url = TRUST_WALLET_FEATURES_OFFLINE_DEFAULT.disabledRedirectUrl
}: {
  url?: string;
}) {
  useEffect(() => {
    window.location.replace(url);
  }, [url]);

  return null;
}
