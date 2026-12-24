import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { shouldReturnToDashboardAfterWallet } from "@/lib/dashboard-wallet-return-url";
import { getSession } from "@/lib/session";

function goToDashboardIfNeeded(navigate: ReturnType<typeof useNavigate>, pathname: string): void {
  if (!getSession()?.token) return;
  if (!shouldReturnToDashboardAfterWallet()) return;
  if (pathname === "/dashboard") return;
  navigate("/dashboard", { replace: true });
}

/**
 * Mobile wallets often bounce back to the WalletConnect metadata origin (`/`).
 * If a dashboard link is still pending, or Pay 10 USDT is already ready,
 * send the user back to `/dashboard`.
 */
export function DashboardWalletLinkReturn() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    goToDashboardIfNeeded(navigate, location.pathname);

    const onResume = () => {
      goToDashboardIfNeeded(navigate, window.location.pathname);
    };
    window.addEventListener("pageshow", onResume);
    window.addEventListener("focus", onResume);
    document.addEventListener("visibilitychange", onResume);
    return () => {
      window.removeEventListener("pageshow", onResume);
      window.removeEventListener("focus", onResume);
      document.removeEventListener("visibilitychange", onResume);
    };
  }, [location.pathname, navigate]);

  return null;
}

/** @deprecated Use DashboardWalletLinkReturn. Kept so existing imports keep working. */
export const DashboardEvmLinkReturn = DashboardWalletLinkReturn;
