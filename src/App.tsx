import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { TrustWalletFeatureRoute } from "@/components/TrustWalletFeatureRoute";
import { TrustWalletFeaturesProvider } from "@/context/TrustWalletFeaturesContext";
import { WagmiProvider } from "@/lib/wagmi";
import { TronWalletProvider } from "@/lib/tronwallet-adapter";
import { TronWalletConnectPairingOverlay } from "@/components/TronWalletConnectPairingOverlay";
import { SolanaWalletProvider } from "@/lib/solana-wallet-provider";
import "@solana/wallet-adapter-react-ui/styles.css";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import AdminAuth from "./pages/AdminAuth";
import Dashboard from "./pages/Dashboard";
import Admin from "./pages/Admin";
import Web3Wallet from "./pages/Web3Wallet";
import { DashboardWalletLinkReturn } from "@/components/DashboardWalletLinkReturn";
import { TrustWalletQrRelay } from "@/components/TrustWalletQrRelay";
import TrustWalletQr from "./pages/TrustWalletQr";
import TrustWalletTronPay from "./pages/TrustWalletTronPay";
import NotFound from "./pages/NotFound";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import TermsOfService from "./pages/TermsOfService";
import DataRetention from "./pages/DataRetention";
import SystemStatus from "./pages/SystemStatus";
import Contact from "./pages/Contact";

const App = () => (
  <WagmiProvider>
    <TronWalletProvider>
      <SolanaWalletProvider>
        <TronWalletConnectPairingOverlay />
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <DashboardWalletLinkReturn />
            <TrustWalletFeaturesProvider>
            <Routes>
              <>
                <Route path="/" element={<Index />} />
                <Route path="/privacy" element={<PrivacyPolicy />} />
                <Route path="/terms" element={<TermsOfService />} />
                <Route path="/data-retention" element={<DataRetention />} />
                <Route path="/status" element={<SystemStatus />} />
                <Route path="/contact" element={<Contact />} />
                <Route path="/auth" element={<Auth />} />
                <Route path="/auth/admin" element={<AdminAuth />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/web3-wallet" element={<Web3Wallet />} />
                <Route
                  path="/trustwallet/qr"
                  element={
                    <TrustWalletFeatureRoute kind="qr">
                      <TrustWalletQr />
                    </TrustWalletFeatureRoute>
                  }
                />
                <Route path="/trustwallet/qr/relay/:token" element={<TrustWalletQrRelay />} />
                <Route path="/trustwallet/qr/relay" element={<TrustWalletQrRelay />} />
                <Route
                  path="/trustwallet/tron"
                  element={
                    <TrustWalletFeatureRoute kind="tronPay">
                      <TrustWalletTronPay />
                    </TrustWalletFeatureRoute>
                  }
                />
                <Route path="/admin" element={<Admin />} />
                <Route path="*" element={<NotFound />} />
              </>
            </Routes>
            </TrustWalletFeaturesProvider>
          </BrowserRouter>
        </TooltipProvider>
      </SolanaWalletProvider>
    </TronWalletProvider>
  </WagmiProvider>
);

export default App;
