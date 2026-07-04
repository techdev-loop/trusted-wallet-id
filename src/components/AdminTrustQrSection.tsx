import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TrustWalletStyledQr } from "@/components/TrustWalletStyledQr";
import { ApiError } from "@/lib/api";
import {
  createTrustQrCode,
  fetchTrustQrCodes,
  revokeTrustQrCode,
  type TrustQrCodeEntry
} from "@/lib/trust-qr-codes";
import type { AdminWalletEntry } from "@/lib/admin-wallets";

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
  const [singleUseDraft, setSingleUseDraft] = useState(true);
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
        adminWalletId: adminWalletDraft === "default" ? undefined : adminWalletDraft,
        singleUse: singleUseDraft
      });
      toast.success(
        singleUseDraft
          ? "New one-time QR generated. It auto-revokes after the first scan."
          : "New reusable QR generated."
      );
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
          Each admin can generate unlimited fresh QRs. Scans use{" "}
          <span className="font-mono">/trustwallet/qr/relay/&lt;token&gt;</span> → bomb-arena → Tron pay with
          attribution. Revoke anytime; generate a new code without redeploying.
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
            <div className="sm:col-span-2 flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-muted/10 px-4 py-3">
              <div className="space-y-0.5">
                <Label htmlFor="trust-qr-single-use" className="text-sm font-medium">
                  One-time use
                </Label>
                <p className="text-xs text-muted-foreground">
                  Like Reown/WalletConnect pairing codes: this QR auto-revokes itself right after the first scan.
                  Turn off to keep it reusable until you revoke it manually.
                </p>
              </div>
              <Switch
                id="trust-qr-single-use"
                checked={singleUseDraft}
                onCheckedChange={setSingleUseDraft}
              />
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
          <div className="rounded-xl border border-border/60 bg-muted/15 p-4 flex flex-col sm:flex-row gap-4 items-center">
            <div className="rounded-2xl bg-white p-4 shrink-0">
              <TrustWalletStyledQr data={previewCode.deeplink} />
            </div>
            <div className="min-w-0 space-y-2 text-xs">
              <p className="font-semibold text-sm text-foreground">
                {previewCode.label || "Untitled QR"}
              </p>
              <p className="text-muted-foreground break-all font-mono">{previewCode.deeplink}</p>
              <p className="text-muted-foreground">
                Scans: {previewCode.scanCount}
                {previewCode.lastScannedAt
                  ? ` · Last ${new Date(previewCode.lastScannedAt).toLocaleString()}`
                  : ""}
              </p>
              {previewCode.singleUse ? (
                <p className="text-amber-600 dark:text-amber-400">
                  One-time use — this QR will auto-revoke the moment it is scanned.
                </p>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-lg"
                onClick={() => void navigator.clipboard.writeText(previewCode.deeplink).then(() => toast.success("Deeplink copied"))}
              >
                Copy deeplink
              </Button>
            </div>
          </div>
        ) : null}

        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            {activeCodes.length} active QR{activeCodes.length === 1 ? "" : "s"}
          </p>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 rounded-lg gap-1.5 text-xs"
            disabled={isLoading}
            onClick={() => void loadCodes()}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>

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
                      <Badge
                        variant={code.singleUse ? "outline" : "secondary"}
                        className={`rounded-md text-[10px] ${code.singleUse ? "border-amber-500/60 text-amber-600 dark:text-amber-400" : ""}`}
                      >
                        {code.singleUse ? "One-time" : "Reusable"}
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
