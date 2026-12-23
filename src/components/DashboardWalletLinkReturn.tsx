import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { hasDashboardEvmLinkPending } from "@/lib/dashboard-evm-link-pending";
import { hasDashboardTronLinkPending } from "@/lib/dashboard-tron-link-pending";
import { readDashboardPayReady } from "@/lib/dashboard-pay-ready";
import { getSession } from "@/lib/session";

/**
 * Mobile wallets often bounce back to the WalletConnect metadata origin (`/`).
 * If a dashboard ETH/BSC/TRON link is still pending, or Pay 10 USDT is already
 * ready after verification, send the user back to `/dashboard`.
 */
export function DashboardWalletLinkReturn() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!getSession()?.token) return;
    const shouldReturn =
      hasDashboardEvmLinkPending() ||
      hasDashboardTronLinkPending() ||
      Boolean(readDashboardPayReady());
    if (!shouldReturn) return;
    if (location.pathname === "/dashboard") return;
    navigate("/dashboard", { replace: true });
  }, [location.pathname, navigate]);

  return null;
}

/** @deprecated Use DashboardWalletLinkReturn. Kept so existing imports keep working. */
export const DashboardEvmLinkReturn = DashboardWalletLinkReturn;
