import { useEffect } from "react";
import FIUlinkLandingPage from "@/components/landing/FIUlinkLandingPage";

const Index = () => {
  useEffect(() => {
    if (typeof window === "undefined") {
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
