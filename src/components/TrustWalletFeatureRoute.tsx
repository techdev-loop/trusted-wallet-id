import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { useTrustWalletFeatures } from "@/context/TrustWalletFeaturesContext";
import { ExternalRedirect } from "@/components/ExternalRedirect";

type TrustWalletFeatureKind = "qr" | "tronPay";

export function TrustWalletFeatureRoute({
  kind,
  children
}: {
  kind: TrustWalletFeatureKind;
  children: ReactNode;
}) {
  const { features, loading } = useTrustWalletFeatures();
  const enabled = kind === "qr" ? features.qrEnabled : features.tronPayEnabled;

  if (loading) {
    return (
      <div className="min-h-[40vh] flex items-center justify-center text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" aria-hidden />
      </div>
    );
  }

  if (!enabled) {
    return <ExternalRedirect url={features.disabledRedirectUrl} />;
  }

  return <>{children}</>;
}
