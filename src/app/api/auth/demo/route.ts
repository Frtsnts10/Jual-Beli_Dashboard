import { NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/access/auth";
import { DEMO_SESSION_MS, demoSessionCookie } from "@/lib/firebase/demo-session";
import { allow } from "@/lib/rate-limit";

/** The showcase seller (scripts/seed-demo.mjs). Only a login carrying the demo claim is handed out. */
const DEMO_EMAIL = process.env.DEMO_SELLER_EMAIL || "demo@belidi.biz.id";

/** "Coba demo": sets a short session cookie for the read-only demo seller. */
export async function POST() {
  if (!(await allow("session"))) return NextResponse.json({ error: "Terlalu banyak percobaan. Coba lagi nanti." }, { status: 429 });
  const session = await demoSessionCookie(DEMO_EMAIL);
  if (!session) return NextResponse.json({ error: "Akun demo belum disiapkan." }, { status: 404 });
  const res = NextResponse.json({ success: true });
  res.cookies.set(SESSION_COOKIE, session, {
    maxAge: DEMO_SESSION_MS / 1000,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    sameSite: "lax",
  });
  return res;
}
