"use server";

import { demoBlocked } from "@/lib/access/demo";
import { revalidatePath } from "next/cache";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { requireStore } from "@/lib/access/auth";
import { fail, type ActionResult } from "@/lib/action-result";
import { inspectQris } from "@/lib/qris";
import { reauthRequired } from "@/lib/access/reauth";
import { notify } from "@/lib/notify";

/**
 * Saves the seller's own static QRIS (decoded in the browser from their QR image). Buyers' money
 * goes to it, so replacing or removing one needs a fresh sign-in: a stolen session isn't enough.
 */
export async function saveStoreQris(storeId: string, payload: string, idToken?: string): Promise<ActionResult<{ merchant: string }>> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const { user, store } = await requireStore(storeId, { ownerOnly: true });
  const denied = store.payment && (await reauthRequired(idToken, user.uid));
  if (denied) return denied;
  const qris = payload.trim();
  if (qris.length > 512) return fail("Kode QR terlalu panjang untuk QRIS.");
  const info = inspectQris(qris);
  if (!info.ok) return fail(info.error);
  await adminDb
    .collection("stores")
    .doc(storeId)
    .update({ payment: { qris_payload: qris, merchant_name: info.merchant, nmid: info.nmid, updated_at: FieldValue.serverTimestamp() } });
  if (store.payment) {
    await notify([user.uid], {
      type: "qris_changed",
      title: `QRIS ${store.store_name} diganti`,
      body: `Pembayaran sekarang masuk ke ${info.merchant}. Bukan Anda? Ganti password akun Anda sekarang.`,
      href: `/${storeId}/settings?tab=pembayaran`,
    });
  }
  revalidatePath(`/${storeId}`, "layout");
  return { ok: true, data: { merchant: info.merchant } };
}

export async function removeStoreQris(storeId: string, idToken?: string): Promise<ActionResult> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const { user } = await requireStore(storeId, { ownerOnly: true });
  const denied = await reauthRequired(idToken, user.uid);
  if (denied) return denied;
  await adminDb.collection("stores").doc(storeId).update({ payment: null });
  revalidatePath(`/${storeId}`, "layout");
  return { ok: true };
}
