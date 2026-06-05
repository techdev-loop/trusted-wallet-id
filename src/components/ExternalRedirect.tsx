import { useEffect } from "react";
import { TRUSTWALLET_DISABLED_REDIRECT_URL } from "@/lib/feature-flags";

/** Sends the browser to an external URL (used when Trust Wallet pages are disabled). */
export function ExternalRedirect() {
  useEffect(() => {
    window.location.replace(TRUSTWALLET_DISABLED_REDIRECT_URL);
  }, []);

  return null;
}
