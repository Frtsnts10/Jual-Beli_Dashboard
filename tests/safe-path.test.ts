import { expect, it } from "vitest";
import { safePath } from "@/lib/safe-path";

it("keeps same-site paths and rejects anything a browser would send elsewhere", () => {
  for (const ok of ["/", "/akun", "/checkout/x?a=1#b"]) expect(safePath(ok, "/home")).toBe(ok);
  for (const bad of ["", "akun", "//evil.com", "/\\evil.com", "/\t/evil.com", "https://evil.com", "javascript:alert(1)"]) expect(safePath(bad, "/home")).toBe("/home");
});
