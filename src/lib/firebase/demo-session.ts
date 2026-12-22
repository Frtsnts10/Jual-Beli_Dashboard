import "server-only";
import { adminAuth } from "@/lib/firebase/admin";
import { FIREBASE_API_KEY } from "./api-key";

export const DEMO_SESSION_MS = 24 * 60 * 60 * 1000;

/**
 * A session cookie for the shared demo account, or null if it isn't set up (no demo claim). The
 * sign-in happens here, not in the visitor's browser: with a Firebase token in hand anyone could
 * change the demo account's password or delete it.
 */
export async function demoSessionCookie(email: string): Promise<string | null> {
  const user = await adminAuth.getUserByEmail(email).catch(() => null);
  if (!user || user.customClaims?.demo !== true) return null;
  const emulator = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const api = emulator ? `http://${emulator}/identitytoolkit.googleapis.com` : "https://identitytoolkit.googleapis.com";
  const res = await fetch(`${api}/v1/accounts:signInWithCustomToken?key=${FIREBASE_API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: await adminAuth.createCustomToken(user.uid), returnSecureToken: true }),
  });
  if (!res.ok) throw new Error(`demo sign-in failed: ${res.status}`);
  const { idToken } = (await res.json()) as { idToken: string };
  return adminAuth.createSessionCookie(idToken, { expiresIn: DEMO_SESSION_MS });
}
