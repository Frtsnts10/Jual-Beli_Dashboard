// Requires the Firestore emulator (npm run test:emulator).
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, it } from "vitest";
import { assertFails, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { addDoc, collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from "firebase/firestore";

const host = process.env.FIRESTORE_EMULATOR_HOST;
const d = host ? describe : describe.skip;

d("firestore.rules", () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    const [h, port] = host!.split(":");
    env = await initializeTestEnvironment({
      projectId: "web-store-dashboard",
      firestore: { rules: readFileSync("firestore.rules", "utf8"), host: h, port: Number(port) },
    });
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "users/alice"), { subscription_tier: "starter" });
      await setDoc(doc(db, "stores/s1"), { owner_uid: "alice", is_active: true, admin_uids: ["carol"] });
      await setDoc(doc(db, "stores/s1/private/integrations"), { wa_api_token: "secret" });
      await setDoc(doc(db, "products/p1"), { store_id: "s1", is_published: true });
      await setDoc(doc(db, "credentials_vault/c1"), { store_id: "s1", status: "AVAILABLE" });
      await setDoc(doc(db, "orders/o1"), { store_id: "s1", payment_status: "PENDING" });
    });
  });
  afterAll(() => env?.cleanup());

  const anon = () => env.unauthenticatedContext().firestore();
  const as = (uid: string) => env.authenticatedContext(uid).firestore();

  const DOCS = ["users/alice", "stores/s1", "stores/s1/private/integrations", "products/p1", "credentials_vault/c1", "orders/o1"];

  it("browsers read nothing, not even the owner or a public store", async () => {
    for (const db of [anon(), as("alice"), as("carol"), as("bob")]) {
      for (const path of DOCS) await assertFails(getDoc(doc(db, path)));
      await assertFails(getDocs(query(collection(db, "stores"), where("is_active", "==", true))));
    }
  });

  it("all writes are server-only", async () => {
    await assertFails(addDoc(collection(anon(), "orders"), { store_id: "s1", payment_status: "PENDING", amount: 1 }));
    await assertFails(updateDoc(doc(as("alice"), "orders/o1"), { payment_status: "PAID" }));
    await assertFails(updateDoc(doc(as("alice"), "users/alice"), { subscription_tier: "ultimate" }));
  });
});
