"use client";

import { useRef, useState, useTransition } from "react";
import jsQR from "jsqr";
import { CheckCircle2, ImageUp, Loader2, Lock, QrCode, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { reauthenticate } from "@/features/auth/reauth";
import { inspectQris } from "@/lib/qris";
import { formatDate } from "@/lib/utils";
import type { StorePayment } from "@/types/schema";
import type { ActionResult } from "@/lib/action-result";

/** Reads the QR code out of an uploaded image entirely in the browser (the image is never uploaded). */
async function decodeQrImage(file: File): Promise<string | null> {
  const bitmap = await createImageBitmap(file);
  // Big phone photos: scale down so jsQR stays fast, but keep enough pixels for dense codes.
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(data.data, data.width, data.height, { inversionAttempts: "attemptBoth" })?.data ?? null;
}

/**
 * Upload / replace a static QRIS. Used for a store's own QRIS (Settings → Pembayaran) and for
 * the platform's QRIS (plan purchases); the caller passes the bound save/remove actions.
 */
export function QrisCard({
  payment,
  save,
  remove,
  owner,
  title = "Pembayaran — QRIS toko",
  description = "Pembeli membayar langsung ke QRIS Anda dengan nominal pas (ditambah kode unik). Mereka wajib mengunggah bukti bayar, lalu Anda konfirmasi di menu Pesanan setelah cek mutasi. Tanpa biaya platform.",
  missing = "Belum ada QRIS — pembeli belum bisa checkout.",
}: {
  payment: StorePayment | null;
  save: (payload: string, idToken?: string) => Promise<ActionResult<{ merchant: string }>>;
  remove: (idToken?: string) => Promise<ActionResult>;
  /** Who signs in again before an existing QRIS can be changed, and how. */
  owner: { email: string; verifyWith: "password" | "google" };
  title?: string;
  description?: string;
  missing?: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  /** Proof of a fresh sign-in; the server accepts it for five minutes. */
  const [idToken, setIdToken] = useState<string>();
  const locked = !!payment && !idToken;

  const verify = () =>
    start(async () => {
      setError(null);
      const token = await reauthenticate(owner.verifyWith, owner.email, password);
      setPassword("");
      if (token) setIdToken(token);
    });
  /** Locks the card again: the next change needs a new sign-in. */
  const relock = (message?: string) => {
    setIdToken(undefined);
    if (message) setError(message);
  };

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setReading(true);
    try {
      const payload = await decodeQrImage(file);
      if (!payload) return setError("QR tidak terbaca. Pakai gambar QRIS yang jelas (screenshot dari aplikasi merchant, atau foto stiker yang lurus dan tidak silau).");
      const info = inspectQris(payload);
      if (!info.ok) return setError(info.error);
      start(async () => {
        const res = await save(payload, idToken);
        if (!res.ok) return relock(res.error);
        relock();
        toast.success(`QRIS ${res.data?.merchant} tersimpan`);
      });
    } catch {
      setError("Gambar tidak bisa dibuka. Coba PNG/JPG lain.");
    } finally {
      setReading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const busy = pending || reading;
  return (
    <Card id="pembayaran" className="scroll-mt-4">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <QrCode className="size-5" /> {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        {payment ? (
          <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <div className="min-w-0">
              <div className="font-semibold break-words">{payment.merchant_name || "QRIS aktif"}</div>
              <div className="text-xs opacity-80">
                {payment.nmid ? `NMID ${payment.nmid} · ` : ""}diperbarui {formatDate(payment.updated_at)}
              </div>
            </div>
          </div>
        ) : (
          <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
            {missing}
          </p>
        )}
        <p className="text-muted-foreground text-xs">
          Upload gambar QRIS statis (dari GoPay/OVO/DANA Merchant, QRIS bank, dll). Gambar hanya dibaca di browser; yang disimpan hanya kode QRIS-nya.
        </p>
        {error && <p className="text-destructive text-sm">{error}</p>}
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
      </CardContent>
      {locked ? (
        <CardFooter>
          <form
            className="flex w-full flex-wrap items-end justify-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              verify();
            }}
          >
            {owner.verifyWith === "password" && (
              <div className="grid min-w-48 flex-1 gap-2">
                <Label htmlFor="qris-password">Password Anda, untuk mengubah QRIS</Label>
                <Input id="qris-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
            )}
            <Button variant="outline" disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <Lock />} {owner.verifyWith === "google" ? "Verifikasi dengan Google untuk mengubah" : "Buka kunci"}
            </Button>
          </form>
        </CardFooter>
      ) : (
        <CardFooter className="flex flex-wrap justify-end gap-2">
        {payment && (
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() =>
              confirm("Hapus QRIS? Pembayaran tidak bisa dilakukan sampai QRIS di-upload lagi.") &&
              start(async () => {
                const res = await remove(idToken);
                relock(res.ok ? undefined : res.error);
              })
            }
          >
            <Trash2 /> Hapus
          </Button>
        )}
        <Button disabled={busy} onClick={() => fileRef.current?.click()}>
          {busy ? <Loader2 className="animate-spin" /> : <ImageUp />} {payment ? "Ganti QRIS" : "Upload QRIS"}
        </Button>
      </CardFooter>
      )}
    </Card>
  );
}
