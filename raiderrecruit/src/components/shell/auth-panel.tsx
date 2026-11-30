"use client";

import { ClipboardCheck, Eye, EyeOff, Info, LogIn, UserPlus, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Segmented } from "@/components/ui/segmented";
import { useToast } from "@/components/ui/toast";
import { parseSignUp, type SignUpForm } from "@/lib/auth/account-validation";
import { createAccount, logIn } from "@/lib/data/accounts";
import { useDemoState } from "@/lib/demo/use-store";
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

export function PasswordInput({ id, value, onChange, invalid, autoComplete }: { id: string; value: string; onChange: (v: string) => void; invalid?: boolean; autoComplete: string }) {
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

export function LoginForm({ onCreate, hasAccounts }: { onCreate: () => void; hasAccounts: boolean }) {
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
          Accounts are saved on this device for now, so passwords can&apos;t be reset by email yet. Make a new account if you&apos;re locked out.
        </Note>
      ) : null}
      {!hasAccounts ? <Note>No accounts on this device yet. <button type="button" onClick={onCreate} className="font-semibold text-primary-text underline">Create one</button>.</Note> : null}
    </form>
  );
}

const EMPTY: SignUpForm = { role: "athlete", firstName: "", lastName: "", email: "", password: "", confirm: "" };

export function CreateForm({ onLogin }: { onLogin: () => void }) {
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
          <RoleOption checked={f.role === "athlete"} onSelect={() => set("role", "athlete")} icon={<UserRound />} title="Athlete" body="I play" />
          <RoleOption checked={f.role === "coordinator"} onSelect={() => set("role", "coordinator")} icon={<ClipboardCheck />} title="Coach" body="I run recruiting" />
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
      <Field label="Password" htmlFor="su-password" error={errors.password} hint="8+ characters, with a letter and a number.">
        <PasswordInput id="su-password" value={f.password} onChange={(v) => set("password", v)} invalid={!!errors.password} autoComplete="new-password" />
      </Field>
      <Field label="Confirm password" htmlFor="su-confirm" error={errors.confirm}>
        <PasswordInput id="su-confirm" value={f.confirm} onChange={(v) => set("confirm", v)} invalid={!!errors.confirm} autoComplete="new-password" />
      </Field>
      <p className="text-[0.8125rem] text-muted">Your account is saved on this device for now.</p>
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
