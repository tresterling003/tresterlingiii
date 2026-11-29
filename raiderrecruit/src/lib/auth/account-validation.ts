import { z } from "zod";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

const name = (label: string) =>
  z.string().trim().min(1, `${label} is required.`).max(40, `${label} must be 40 characters or fewer.`)
    .regex(/^[\p{L}][\p{L}\p{M}' .-]*$/u, `${label} can use letters, spaces, apostrophes, periods and hyphens.`);

export const passwordRule = z.string()
  .min(8, "Use at least 8 characters.")
  .max(128, "Use 128 characters or fewer.")
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), "Include at least one letter and one number.");

const signUpSchema = z.object({
  role: z.enum(["athlete", "coordinator"]),
  firstName: name("First name"),
  lastName: name("Last name"),
  email: z.string().trim().max(254).pipe(z.email("Enter a valid email address.")),
  password: passwordRule,
  confirm: z.string(),
  acknowledge: z.literal(true, { error: "Please confirm you understand where your account is saved." }),
}).refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords don't match." });

export interface SignUpForm {
  role: "athlete" | "coordinator";
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  confirm: string;
  acknowledge: boolean;
}

export type SignUpData = { role: "athlete" | "coordinator"; firstName: string; lastName: string; email: string; password: string };

export function parseSignUp(f: SignUpForm): { ok: true; value: SignUpData } | { ok: false; errors: Record<string, string> } {
  const r = signUpSchema.safeParse(f);
  if (!r.success) {
    const errors: Record<string, string> = {};
    for (const i of r.error.issues) {
      const k = String(i.path[0] ?? "_form");
      if (!errors[k]) errors[k] = i.message;
    }
    return { ok: false, errors };
  }
  const v = r.data;
  return { ok: true, value: { role: v.role, firstName: v.firstName, lastName: v.lastName, email: normalizeEmail(v.email), password: v.password } };
}
