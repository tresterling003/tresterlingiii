import { describe, expect, it } from "vitest";
import { normalizeEmail, parseSignUp, type SignUpForm } from "@/lib/auth/account-validation";
import { hashPassword, verifyPassword } from "@/lib/auth/password";

const base: SignUpForm = { role: "athlete", firstName: "Jordan", lastName: "Lee", email: "  Jordan.Lee@Example.com ", password: "touchdown7", confirm: "touchdown7", acknowledge: true };

describe("password hashing", () => {
  it("stores a salted hash, never the password, and verifies correctly", async () => {
    const a = await hashPassword("touchdown7", 1000);
    const b = await hashPassword("touchdown7", 1000);
    expect(a.hash).not.toContain("touchdown7");
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
    expect(await verifyPassword("touchdown7", a)).toBe(true);
    expect(await verifyPassword("Touchdown7", a)).toBe(false);
  });
});

describe("sign-up validation", () => {
  it("accepts a valid form and normalizes the email", () => {
    const r = parseSignUp(base);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.email).toBe("jordan.lee@example.com");
    expect(normalizeEmail(" A@B.com ")).toBe("a@b.com");
  });
  it("rejects weak passwords, mismatches, bad emails and missing acknowledgement", () => {
    const r = parseSignUp({ ...base, email: "not-an-email", password: "short", confirm: "other", acknowledge: false });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.email).toBeDefined();
      expect(r.errors.password).toBeDefined();
      expect(r.errors.acknowledge).toBeDefined();
    }
    const noNumber = parseSignUp({ ...base, password: "touchdowns", confirm: "touchdowns" });
    expect(!noNumber.ok && noNumber.errors.password).toMatch(/letter and one number/);
    const mismatch = parseSignUp({ ...base, confirm: "touchdown8" });
    expect(!mismatch.ok && mismatch.errors.confirm).toMatch(/match/);
  });
});
