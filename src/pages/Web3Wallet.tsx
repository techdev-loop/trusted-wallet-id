import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Wallet,
  CheckCircle2,
  Loader2,
  ArrowRight,
  Zap
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { setSession } from "@/lib/session";
import { type Chain, type WalletConnectionMethod } from "@/lib/web3";
import { WalletSelectModal } from "@/components/WalletSelectModal";
import { useTronWallet } from "@/lib/tronwallet-adapter";
import { resolveTronWalletAdapterFromModalId } from "@/lib/tron-wallet-modal-map";
import {
  installTronWalletConnectRedirect,
  openTronWalletDappBrowser,
  resolveTronConnectStrategy,
} from "@/lib/tron-wallet-deeplinks";
import { useWagmiWallet } from "@/lib/wagmi-hooks";
import { useSolanaWallet } from "@/lib/solana-wallet-hooks";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";

type Step = "connect" | "complete";

const Web3Wallet = () => {
  const navigate = useNavigate();
  const [currentStep, setCurrentStep] = useState<Step>("connect");
  const [selectedChain, setSelectedChain] = useState<Chain>("ethereum");
  const [walletAddress, setWalletAddress] = useState<string>("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false);
  const wagmiWallet = useWagmiWallet();
  const solanaWallet = useSolanaWallet();
  const tronWallet = useTronWallet();

  const chains: Chain[] = ["ethereum", "bsc", "tron", "solana"];

  const handleConnectWallet = async (method: WalletConnectionMethod, walletId?: string) => {
    try {
      setIsProcessing(true);
      setIsWalletModalOpen(false); // Close modal when connecting starts

      console.log("Connecting wallet with method:", method, "chain:", selectedChain);

      // Connect to wallet
      let address: string;
      if (selectedChain === "tron") {
        const selectedTronAdapter = resolveTronWalletAdapterFromModalId(walletId);
        const strategy = resolveTronConnectStrategy(walletId, selectedTronAdapter);
        console.debug("[web3-wallet] tron connect strategy", {
          walletId,
          adapter: selectedTronAdapter ?? "auto",
          mode: strategy.mode,
        });

        if (strategy.mode === "dapp-browser-open") {
          const launched = openTronWalletDappBrowser(strategy.walletId);
          if (!launched) {
            throw new Error(
              `Could not open ${strategy.walletId}. Please install the app or try a different wallet.`
            );
          }
          return; // navigates away; user reconnects inside wallet's dApp browser
        }
        if (strategy.mode === "wc-redirect") {
          const handle = installTronWalletConnectRedirect(strategy.walletId);
          try {
            address = await tronWallet.connect("walletconnect", { forceFresh: true });
          } catch (wcError) {
            if (handle.navigatedRef.current) {
              try {
                address = await tronWallet.connect("walletconnect");
              } catch {
                throw new Error(
                  "Opened your wallet for WalletConnect. Approve the connection, then return here and try again if needed."
                );
              }
            } else {
              throw wcError;
            }
          } finally {
            handle.cleanup();
          }
        } else {
          address = await tronWallet.connect(strategy.adapterType, { forceFresh: true });
        }
      } else if (selectedChain === "ethereum" || selectedChain === "bsc") {
        address = await wagmiWallet.connectWallet(selectedChain);
      } else {
        const requestedSolanaWallet = walletId === "solflare" ? "solflare" : walletId === "phantom" ? "phantom" : undefined;
        address = await solanaWallet.connectWallet(requestedSolanaWallet);
      }
      setWalletAddress(address);

      const connectResponse = await apiRequest<{
        token: string;
        refreshToken: string;
        verified: boolean;
        user: { id: string; walletAddress: string; chain: string; role: "user" };
      }>("/web3/connect", {
        method: "POST",
        body: {
          walletAddress: address,
          chain: selectedChain
        }
      });

      if (!connectResponse.token || !connectResponse.refreshToken || !connectResponse.user) {
        throw new Error("Wallet session could not be created.");
      }

      setSession({
        token: connectResponse.token,
        refreshToken: connectResponse.refreshToken,
        user: connectResponse.user
      });
      setCurrentStep("complete");
      toast.success("Wallet connected successfully.");
    } catch (error) {
      console.error("[web3-wallet] connect failed", {
        chain: selectedChain,
        walletId,
        error,
      });
      const message =
        error instanceof Error ? error.message : "Failed to connect wallet";
      toast.error(message);
      // Reopen modal on non-rejection errors so the user can try a different wallet.
      // We deliberately do NOT reopen if the user explicitly rejected the request
      // in their wallet — re-prompting in that case would feel like nagging.
      const isUserRejection =
        error instanceof Error &&
        (message.includes("User rejected") || message.includes("user rejected"));
      if (error instanceof Error && !isUserRejection) {
        setIsWalletModalOpen(true);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const fadeIn = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.4 } }
  };

  return (
    <div className="page-shell">
      <Navbar />

      <div className="page-container pt-24 pb-12 md:pt-28 md:pb-16 max-w-4xl">
        <motion.div
          initial="hidden"
          animate="visible"
          variants={fadeIn}
          className="text-center mb-8 md:mb-10"
        >
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-accent/10 border border-accent/20 mb-5">
            <Zap className="w-4 h-4 text-accent" />
            <span className="text-sm font-medium text-accent">Web3 Wallet Verification</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold text-foreground mb-3">
            Connect & Verify Your Wallet
          </h1>
          <p className="text-muted-foreground text-base sm:text-lg max-w-2xl mx-auto">
            Connect your Web3 wallet to create a wallet session. Supports Ethereum, BSC, Tron, and Solana.
          </p>
        </motion.div>

        {/* Chain Selection */}
        {currentStep === "connect" && (
          <motion.div initial="hidden" animate="visible" variants={fadeIn}>
            <Card className="glass-card rounded-2xl">
              <CardHeader>
                <CardTitle>Select Blockchain</CardTitle>
                <CardDescription>Choose the blockchain network for your wallet</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 mb-5">
                  {chains.map((chain) => (
                    <Button
                      key={chain}
                      variant={selectedChain === chain ? "accent" : "outline"}
                      className="h-auto py-5 flex flex-col gap-1.5"
                      onClick={() => setSelectedChain(chain)}
                    >
                      <span className="font-semibold capitalize">{chain}</span>
                    </Button>
                  ))}
                </div>

                <Button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    console.log("Button clicked, opening modal");
                    setIsWalletModalOpen(true);
                  }}
                  disabled={isProcessing}
                  className="w-full"
                  size="lg"
                  type="button"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Connecting...
                    </>
                  ) : (
                    <>
                      <Wallet className="w-4 h-4 mr-2" />
                      Connect wallet…
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Complete Step */}
        {currentStep === "complete" && (
          <motion.div initial="hidden" animate="visible" variants={fadeIn}>
            <Card className="glass-card rounded-2xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CheckCircle2 className="w-6 h-6 text-success" />
                  Wallet Verified!
                </CardTitle>
                <CardDescription>
                  Your wallet has been successfully connected
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="p-4 bg-success/10 border border-success/20 rounded-xl">
                  <div className="flex items-center gap-2 mb-2">
                    <CheckCircle2 className="w-5 h-5 text-success" />
                    <span className="font-semibold">Verification Complete</span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Your wallet session is active on the {selectedChain} network.
                  </p>
                </div>

                <div className="grid sm:flex gap-3 sm:gap-4">
                  <Button
                    onClick={() => navigate("/dashboard")}
                    className="w-full sm:flex-1"
                    size="lg"
                  >
                    Go to Dashboard
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                  <Button
                    onClick={() => {
                      setCurrentStep("connect");
                      setWalletAddress("");
                    }}
                    variant="outline"
                    className="w-full sm:flex-1"
                    size="lg"
                  >
                    Verify Another Wallet
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {currentStep !== "complete" && (
          <div className="mt-8 flex items-center justify-center text-sm text-muted-foreground">
            Connect your wallet to continue.
          </div>
        )}
      </div>

      <WalletSelectModal
        open={isWalletModalOpen}
        onOpenChange={(open) => {
          console.log("Modal onOpenChange called with:", open, "isConnecting:", isProcessing);
          // Don't allow closing during connection
          if (!isProcessing) {
            setIsWalletModalOpen(open);
          }
        }}
        selectedChain={selectedChain}
        onSelectWallet={handleConnectWallet}
        isConnecting={isProcessing}
      />

      <Footer />
    </div>
  );
};

export default Web3Wallet;
