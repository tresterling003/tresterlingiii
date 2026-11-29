"use client";

import { ClipboardCheck, Eye, EyeOff, Info, LogIn, UserPlus, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { Segmented } from "@/components/ui/segmented";
import { useToast } from "@/components/ui/toast";
import { parseSignUp, type SignUpForm } from "@/lib/auth/account-validation";
import { createAccount, logIn } from "@/lib/data/accounts";
import { useDemoState } from "@/lib/demo/store";
import { cn } from "@/lib/utils";

type Mode = "login" | "create";

export function AuthPanel() {
  const state = useDemoState();
  const [mode, setMode] = useState<Mode>("login");
  const hasAccounts = (state?.accounts.length ?? 0) > 0;
  return (
    <div className="rounded-lg border border-line bg-surface p-4 shadow-1 sm:p-5" data-testid="auth-panel">
      <div className="mb-4">
        <Segmented<Mode>
          label="Log in or create an account"
          value={mode}
          onChange={setMode}
          options={[
            { id: "login", label: "Log in", icon: <LogIn aria-hidden /> },
            { id: "create", label: "Create account", icon: <UserPlus aria-hidden /> },
          ]}
        />
      </div>
      {mode === "login" ? <LoginForm onCreate={() => setMode("create")} hasAccounts={hasAccounts} /> : <CreateForm onLogin={() => setMode("login")} />}
    </div>
  );
}

function PasswordInput({ id, value, onChange, invalid, autoComplete }: { id: string; value: string; onChange: (v: string) => void; invalid?: boolean; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input id={id} type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} invalid={invalid} autoComplete={autoComplete} className="pr-11" />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? "Hide password" : "Show password"}
        className="absolute inset-y-0 right-0 grid w-10 place-items-center text-subtle hover:text-ink"
      >
        {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
      </button>
    </div>
  );
}

function LoginForm({ onCreate, hasAccounts }: { onCreate: () => void; hasAccounts: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await logIn(email, password);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.push(r.redirect);
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4" data-testid="login-form">
      <Field label="Email" htmlFor="login-email">
        <Input id="login-email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} invalid={!!error} />
      </Field>
      <Field label="Password" htmlFor="login-password">
        <PasswordInput id="login-password" value={password} onChange={setPassword} invalid={!!error} autoComplete="current-password" />
      </Field>
      {error ? <p role="alert" className="text-sm font-medium text-danger">{error}</p> : null}
      <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "Logging in…" : "Log in"}</Button>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[0.8125rem]">
        <button type="button" onClick={() => setForgot((v) => !v)} className="font-semibold text-primary-text hover:underline">Forgot password?</button>
        <span className="text-muted">New here? <button type="button" onClick={onCreate} className="font-semibold text-primary-text hover:underline">Create an account</button></span>
      </div>
      {forgot ? (
        <Note>
          Password reset by email arrives with secure school sign-in. For now, accounts are saved on the device where they were created and can&apos;t be recovered remotely. Create a new account if you can&apos;t get in.
        </Note>
      ) : null}
      {!hasAccounts ? <Note>No accounts have been created on this device yet. Choose <span className="font-semibold">Create account</span> to get started.</Note> : null}
    </form>
  );
}

const EMPTY: SignUpForm = { role: "athlete", firstName: "", lastName: "", email: "", password: "", confirm: "", acknowledge: false };

function CreateForm({ onLogin }: { onLogin: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [f, setF] = useState<SignUpForm>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof SignUpForm>(k: K, v: SignUpForm[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrors((e) => {
      if (!e[k as string]) return e;
      const n = { ...e };
      delete n[k as string];
      return n;
    });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseSignUp(f);
    if (!parsed.ok) return setErrors(parsed.errors);
    setBusy(true);
    const r = await createAccount(parsed.value);
    setBusy(false);
    if (!r.ok) return setErrors({ [r.field ?? "_form"]: r.error });
    toast("Account created");
    router.push(r.redirect);
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4" data-testid="create-form">
      <fieldset>
        <legend className="mb-1.5 text-[0.8125rem] font-semibold text-ink">I am a…</legend>
        <div className="grid grid-cols-2 gap-2">
          <RoleOption checked={f.role === "athlete"} onSelect={() => set("role", "athlete")} icon={<UserRound />} title="Student-athlete" body="Plan and track my recruiting" />
          <RoleOption checked={f.role === "coordinator"} onSelect={() => set("role", "coordinator")} icon={<ClipboardCheck />} title="Coordinator" body="Oversee the program" />
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First name" htmlFor="su-first" error={errors.firstName}>
          <Input id="su-first" autoComplete="given-name" value={f.firstName} onChange={(e) => set("firstName", e.target.value)} invalid={!!errors.firstName} />
        </Field>
        <Field label="Last name" htmlFor="su-last" error={errors.lastName}>
          <Input id="su-last" autoComplete="family-name" value={f.lastName} onChange={(e) => set("lastName", e.target.value)} invalid={!!errors.lastName} />
        </Field>
      </div>
      <Field label="Email" htmlFor="su-email" error={errors.email}>
        <Input id="su-email" type="email" inputMode="email" autoComplete="email" value={f.email} onChange={(e) => set("email", e.target.value)} invalid={!!errors.email} />
      </Field>
      <Field label="Password" htmlFor="su-password" error={errors.password} hint="At least 8 characters with a letter and a number. Don't reuse your school password.">
        <PasswordInput id="su-password" value={f.password} onChange={(v) => set("password", v)} invalid={!!errors.password} autoComplete="new-password" />
      </Field>
      <Field label="Confirm password" htmlFor="su-confirm" error={errors.confirm}>
        <PasswordInput id="su-confirm" value={f.confirm} onChange={(v) => set("confirm", v)} invalid={!!errors.confirm} autoComplete="new-password" />
      </Field>
      <div>
        <Checkbox
          id="su-ack"
          checked={f.acknowledge}
          onChange={(v) => set("acknowledge", v)}
          label="I understand this account is saved on this device only"
          description="Until the district connects secure school sign-in, accounts and data stay in this browser. Log in on the same device you sign up on."
        />
        {errors.acknowledge ? <p role="alert" className="mt-1.5 text-[0.8125rem] font-medium text-danger">{errors.acknowledge}</p> : null}
      </div>
      {errors._form ? <p role="alert" className="text-sm font-medium text-danger">{errors._form}</p> : null}
      <Button type="submit" size="lg" className="w-full" disabled={busy} data-testid="create-account">{busy ? "Creating account…" : "Create account"}</Button>
      <p className="text-center text-[0.8125rem] text-muted">Already have an account? <button type="button" onClick={onLogin} className="font-semibold text-primary-text hover:underline">Log in</button></p>
    </form>
  );
}

function RoleOption({ checked, onSelect, icon, title, body }: { checked: boolean; onSelect: () => void; icon: ReactNode; title: string; body: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      onClick={onSelect}
      className={cn(
        "flex flex-col items-start gap-1 rounded-md border p-3 text-left transition-colors [&_svg]:size-4",
        checked ? "border-primary bg-primary-soft text-primary-soft-fg ring-1 ring-primary" : "border-line-strong text-ink hover:bg-surface-2",
      )}
    >
      <span className="flex items-center gap-1.5 text-sm font-semibold">{icon}{title}</span>
      <span className={cn("text-[0.75rem]", checked ? "text-primary-soft-fg" : "text-muted")}>{body}</span>
    </button>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <p className="flex gap-2 rounded-md bg-surface-2 px-3 py-2.5 text-[0.8125rem] text-muted">
      <Info className="mt-0.5 size-4 shrink-0 text-primary-text" aria-hidden />
      <span>{children}</span>
    </p>
  );
}
