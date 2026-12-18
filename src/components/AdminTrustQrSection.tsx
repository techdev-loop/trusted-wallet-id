import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TrustWalletStyledQr } from "@/components/TrustWalletStyledQr";
import { ApiError } from "@/lib/api";
import {
  createTrustQrCode,
  fetchTrustQrCodes,
  revokeTrustQrCode,
  type TrustQrCodeEntry
} from "@/lib/trust-qr-codes";
import { buildTrustWalletOpenUrlDeeplink } from "@/lib/tron-usdt-approve-url";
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
      toast.success("New QR code generated — /trustwallet/qr will show this code.");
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

  const activeCodes = codes.filter((c) => c.status === "active");
  /** Newest active code is what `/trustwallet/qr` publishes. */
  const publicCode = activeCodes[0] ?? null;
  const previewCode =
    codes.find((c) => c.id === previewId && c.status === "active") ?? publicCode;

  return (
    <Card className="fl-app-panel rounded-xl overflow-hidden">
      <CardHeader className="border-b border-border/60 bg-muted/20 px-5 py-4 space-y-1">
        <CardTitle className="text-base font-display">Admin QR codes</CardTitle>
        <CardDescription className="text-xs leading-relaxed">
          Encodes{" "}
          <span className="font-mono">https://www.fiulink.com/trustwallet/tron?ref=&lt;token&gt;</span>.{" "}
          <strong className="text-foreground">Do not use Trust&apos;s home QR scanner</strong> — it only
          accepts WalletConnect / addresses and shows &quot;isn&apos;t supported&quot; for website codes.
          Scan with the phone <strong className="text-foreground">Camera</strong> (or paste the URL in Trust
          Discover). Camera opens the pay page, which then launches Trust. Newest active code is also on{" "}
          <span className="font-mono">/trustwallet/qr</span>.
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
          <div className="rounded-xl border border-border/60 bg-muted/15 p-4 flex flex-col sm:flex-row gap-4 items-center">
            <div className="rounded-2xl bg-white p-4 shrink-0">
              <TrustWalletStyledQr data={previewCode.deeplink} />
            </div>
            <div className="min-w-0 space-y-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold text-sm text-foreground">
                  {previewCode.label || "Untitled QR"}
                </p>
                {publicCode?.id === previewCode.id ? (
                  <Badge className="rounded-md text-[10px]">Published on /trustwallet/qr</Badge>
                ) : null}
              </div>
              <p className="text-muted-foreground break-all font-mono">{previewCode.deeplink}</p>
              <p className="text-muted-foreground">
                Scans: {previewCode.scanCount}
                {previewCode.lastScannedAt
                  ? ` · Last ${new Date(previewCode.lastScannedAt).toLocaleString()}`
                  : ""}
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
                <Button type="button" size="sm" variant="accent" className="rounded-lg" asChild>
                  <a
                    href={buildTrustWalletOpenUrlDeeplink(
                      `${previewCode.deeplink}${previewCode.deeplink.includes("?") ? "&" : "?"}tw=1`
                    )}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open in Trust Wallet
                  </a>
                </Button>
                <Button type="button" size="sm" variant="outline" className="rounded-lg" asChild>
                  <Link to="/trustwallet/qr">Open /trustwallet/qr</Link>
                </Button>
              </div>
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
                      {publicCode?.id === code.id ? (
                        <Badge variant="outline" className="rounded-md text-[10px]">
                          Public page
                        </Badge>
                      ) : null}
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
