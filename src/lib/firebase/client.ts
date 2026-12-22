import { getApp, getApps, initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { FIREBASE_API_KEY } from "./api-key";

// Public client config for the "web-store-dashboard" Firebase project — safe to embed.
// The client SDK is only used for Firebase Auth; all Firestore access goes through the
// Admin SDK on the server.
const firebaseConfig = {
  apiKey: FIREBASE_API_KEY,
  // The host serving Firebase's sign-in handler. In production: the dashboard domain, which proxies
  // /__/auth to firebaseapp.com (dashboard next.config.ts) so Google shows our own domain.
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "web-store-dashboard.firebaseapp.com",
  projectId: "web-store-dashboard",
  storageBucket: "web-store-dashboard.firebasestorage.app",
  messagingSenderId: "658565631786",
  appId: "1:658565631786:web:24e3113ac2f177cc875853",
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);

// Local testing against the Auth emulator.
const emulator = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST;
if (emulator && !(auth as unknown as { emulatorConfig?: unknown }).emulatorConfig) {
  connectAuthEmulator(auth, `http://${emulator}`, { disableWarnings: true });
}
