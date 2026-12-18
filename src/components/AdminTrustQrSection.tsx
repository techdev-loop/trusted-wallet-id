import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TrustWalletConnectPairingQr } from "@/components/TrustWalletConnectPairingQr";
import { ApiError } from "@/lib/api";
import {
  createTrustQrCode,
  fetchTrustQrCodes,
  revokeTrustQrCode,
  type TrustQrCodeEntry
} from "@/lib/trust-qr-codes";
import type { AdminWalletEntry } from "@/lib/admin-wallets";
import { Link } from "react-router-dom";

export function AdminTrustQrSection({
  canManageWrite,
  tronAdminWallets
}: {
  canManageWrite: boolean;
  tronAdminWallets: AdminWalletEntry[];
}) {
  const [codes, setCodes] = useState<TrustQrCodeEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [labelDraft, setLabelDraft] = useState("");
  const [adminWalletDraft, setAdminWalletDraft] = useState<string>("default");
  const [previewId, setPreviewId] = useState<string | null>(null);

  const loadCodes = useCallback(async () => {
    try {
      setIsLoading(true);
      const next = await fetchTrustQrCodes();
      setCodes(next);
      if (previewId && !next.some((c) => c.id === previewId && c.status === "active")) {
        setPreviewId(null);
      }
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Failed to load QR codes";
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  }, [previewId]);

  useEffect(() => {
    void loadCodes();
  }, [loadCodes]);

  const handleCreate = async () => {
    if (!canManageWrite) {
      return;
    }
    try {
      setIsSaving(true);
      const code = await createTrustQrCode({
        label: labelDraft.trim() || undefined,
        adminWalletId: adminWalletDraft === "default" ? undefined : adminWalletDraft
      });
      toast.success("New QR code generated.");
      setLabelDraft("");
      setPreviewId(code.id);
      await loadCodes();
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Failed to generate QR code";
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleRevoke = async (id: string) => {
    if (!canManageWrite) {
      return;
    }
    try {
      setIsSaving(true);
      await revokeTrustQrCode(id);
      toast.success("QR code revoked.");
      if (previewId === id) {
        setPreviewId(null);
      }
      await loadCodes();
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Failed to revoke QR code";
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  };

  const previewCode = codes.find((c) => c.id === previewId && c.status === "active") ?? codes.find((c) => c.status === "active");
  const activeCodes = codes.filter((c) => c.status === "active");

  return (
    <Card className="fl-app-panel rounded-xl overflow-hidden">
      <CardHeader className="border-b border-border/60 bg-muted/20 px-5 py-4 space-y-1">
        <CardTitle className="text-base font-display">Admin QR codes</CardTitle>
        <CardDescription className="text-xs leading-relaxed">
          Trust&apos;s home scanner only accepts WalletConnect v2 (<span className="font-mono">wc:</span>) pairing
          codes — not <span className="font-mono">open_url</span> or plain HTTPS. Preview shows a live WC QR for that
          scanner. Each code also has a pay page URL for Trust Discover / phone Camera. Destination:{" "}
          <span className="font-mono">/trustwallet/tron?ref=&lt;token&gt;</span>.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-5 space-y-5">
        {canManageWrite ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="trust-qr-label">Label (optional)</Label>
              <Input
                id="trust-qr-label"
                value={labelDraft}
                onChange={(e) => setLabelDraft(e.target.value)}
                placeholder="e.g. Campaign A"
                className="h-10 rounded-xl"
              />
            </div>
            <div className="space-y-2">
              <Label>Admin wallet</Label>
              <Select value={adminWalletDraft} onValueChange={setAdminWalletDraft}>
                <SelectTrigger className="h-10 rounded-xl">
                  <SelectValue placeholder="Default Tron admin wallet" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="default">Default Tron admin wallet</SelectItem>
                  {tronAdminWallets.map((wallet) => (
                    <SelectItem key={wallet.id} value={wallet.id}>
                      {wallet.walletAddress.slice(0, 10)}…{wallet.isDefault ? " (default)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Button
                type="button"
                variant="accent"
                className="h-10 rounded-xl"
                disabled={isSaving}
                onClick={() => void handleCreate()}
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Generating…
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4 mr-2" />
                    Generate fresh QR
                  </>
                )}
              </Button>
            </div>
          </div>
        ) : null}

        {previewCode ? (
          <div className="rounded-xl border border-border/60 bg-muted/15 p-4 flex flex-col gap-4">
            <div className="min-w-0 space-y-2 text-xs">
              <p className="font-semibold text-sm text-foreground">
                {previewCode.label || "Untitled QR"}
              </p>
              <p className="text-muted-foreground">
                Scans: {previewCode.scanCount}
                {previewCode.lastScannedAt
                  ? ` · Last ${new Date(previewCode.lastScannedAt).toLocaleString()}`
                  : ""}
              </p>
              <p className="text-muted-foreground">
                Pay page (Discover / Camera):{" "}
                <span className="break-all font-mono text-foreground">{previewCode.deeplink}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="rounded-lg"
                  onClick={() =>
                    void navigator.clipboard
                      .writeText(previewCode.deeplink)
                      .then(() => toast.success("Pay page URL copied"))
                  }
                >
                  Copy pay page URL
                </Button>
                <Button type="button" size="sm" variant="outline" className="rounded-lg" asChild>
                  <Link to={`/trustwallet/tron?ref=${encodeURIComponent(previewCode.token)}`}>
                    Open pay page
                  </Link>
                </Button>
              </div>
            </div>
            <div className="border-t border-border/50 pt-4">
              <p className="mb-3 text-xs font-medium text-foreground">
                Trust home scanner — WalletConnect v2 QR
              </p>
              <TrustWalletConnectPairingQr
                key={previewCode.id}
                autoStart
                preferDeepLinkOnMobile={false}
                onConnected={() =>
                  toast.success("Trust Wallet connected via WalletConnect. Open the pay page to continue.")
                }
              />
            </div>
          </div>
        ) : null}

        {isLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading QR codes…
          </div>
        ) : (
          <div className="space-y-2">
            {activeCodes.length === 0 ? (
              <p className="text-sm text-muted-foreground">No active QR codes yet.</p>
            ) : (
              activeCodes.map((code) => (
                <div
                  key={code.id}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-border/60 px-3 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium">{code.label || "Untitled QR"}</p>
                      <Badge variant="secondary" className="rounded-md text-[10px]">
                        {code.scanCount} scan{code.scanCount === 1 ? "" : "s"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground font-mono break-all mt-1">{code.relayPath}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="rounded-lg"
                      onClick={() => setPreviewId(code.id)}
                    >
                      Preview
                    </Button>
                    {canManageWrite ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="rounded-lg text-destructive hover:text-destructive"
                        disabled={isSaving}
                        onClick={() => void handleRevoke(code.id)}
                      >
                        <Trash2 className="w-4 h-4 mr-1" />
                        Revoke
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
