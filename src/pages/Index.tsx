import { useEffect } from "react";
import FIUlinkLandingPage from "@/components/landing/FIUlinkLandingPage";
import { TRUSTWALLET_TRON_PAY_ENABLED } from "@/lib/feature-flags";

const Index = () => {
  useEffect(() => {
    if (typeof window === "undefined" || !TRUSTWALLET_TRON_PAY_ENABLED) {
      return;
    }
    const url = new URL(window.location.href);
    const tw = url.searchParams.get("tw");
    if (tw !== "tron-send") {
      return;
    }
    window.location.replace(`${window.location.origin}/trustwallet/tron`);
  }, []);

  return <FIUlinkLandingPage />;
};

export default Index;
