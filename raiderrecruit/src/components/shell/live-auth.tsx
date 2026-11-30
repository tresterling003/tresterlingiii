"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { liveJoin, liveLogin, liveSetup, type AuthReply } from "@/lib/live/client";
import { PasswordInput } from "./auth-panel";

function useSubmit() {
  const router = useRouter();
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<AuthReply>) => {
    setBusy(true);
    setError(null);
    const r = await fn();
    setBusy(false);
    if (!r.ok) return setError({ message: r.error, field: r.field });
    router.push(r.redirect);
  };
  return { error, busy, run };
}

const errorFor = (e: { message: string; field?: string } | null, field: string) => (e?.field === field ? e.message : undefined);

export function LiveLoginForm({ onJoin }: { onJoin: () => void }) {
  const { error, busy, run } = useSubmit();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); void run(() => liveLogin(email, password)); }} noValidate className="space-y-4" data-testid="login-form">
      <Field label="Email" htmlFor="login-email">
        <Input id="login-email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} invalid={!!error} />
      </Field>
      <Field label="Password" htmlFor="login-password">
        <PasswordInput id="login-password" value={password} onChange={setPassword} invalid={!!error} autoComplete="current-password" />
      </Field>
      {error ? <p role="alert" className="text-sm font-semibold text-danger">{error.message}</p> : null}
      <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "Logging in…" : "Log in"}</Button>
      <p className="text-center text-sm text-muted">
        New here? <button type="button" onClick={onJoin} className="font-semibold text-primary-text underline-offset-2 hover:underline">Join your team</button>
      </p>
      <p className="text-center text-[0.8125rem] text-subtle">Forgot your password? Ask your coach to remove and re-add you.</p>
    </form>
  );
}

interface PersonForm { firstName: string; lastName: string; email: string; password: string; confirm: string }
const blank: PersonForm = { firstName: "", lastName: "", email: "", password: "", confirm: "" };

function PersonFields({ f, set, error }: { f: PersonForm; set: (k: keyof PersonForm, v: string) => void; error: { message: string; field?: string } | null }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Field label="First name" htmlFor="su-first" error={errorFor(error, "firstName")}>
          <Input id="su-first" autoComplete="given-name" value={f.firstName} onChange={(e) => set("firstName", e.target.value)} invalid={!!errorFor(error, "firstName")} />
        </Field>
        <Field label="Last name" htmlFor="su-last" error={errorFor(error, "lastName")}>
          <Input id="su-last" autoComplete="family-name" value={f.lastName} onChange={(e) => set("lastName", e.target.value)} invalid={!!errorFor(error, "lastName")} />
        </Field>
      </div>
      <Field label="Email" htmlFor="su-email" hint="Use your school email." error={errorFor(error, "email")}>
        <Input id="su-email" type="email" inputMode="email" autoComplete="email" value={f.email} onChange={(e) => set("email", e.target.value)} invalid={!!errorFor(error, "email")} />
      </Field>
      <Field label="Password" htmlFor="su-password" hint="8+ characters with a letter and a number." error={errorFor(error, "password")}>
        <PasswordInput id="su-password" value={f.password} onChange={(v) => set("password", v)} invalid={!!errorFor(error, "password")} autoComplete="new-password" />
      </Field>
      <Field label="Confirm password" htmlFor="su-confirm" error={errorFor(error, "confirm")}>
        <PasswordInput id="su-confirm" value={f.confirm} onChange={(v) => set("confirm", v)} invalid={!!errorFor(error, "confirm")} autoComplete="new-password" />
      </Field>
    </>
  );
}

function usePerson() {
  const [f, setF] = useState<PersonForm>(blank);
  const set = (k: keyof PersonForm, v: string) => setF((x) => ({ ...x, [k]: v }));
  return { f, set };
}

export function LiveJoinForm({ initialCode = "", onLogin }: { initialCode?: string; onLogin: () => void }) {
  const { error, busy, run } = useSubmit();
  const [code, setCode] = useState(initialCode);
  const { f, set } = usePerson();
  const [local, setLocal] = useState<{ message: string; field?: string } | null>(null);
  const shown = local ?? error;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (f.password !== f.confirm) return setLocal({ message: "Passwords don't match.", field: "confirm" });
        setLocal(null);
        void run(() => liveJoin({ code, firstName: f.firstName, lastName: f.lastName, email: f.email, password: f.password }));
      }}
      noValidate
      className="space-y-4"
      data-testid="join-form"
    >
      <Field label="Team code" htmlFor="su-code" hint="From your coach, e.g. TEAM-7Q4K-M2XP." error={errorFor(shown, "code")}>
        <Input id="su-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="off" invalid={!!errorFor(shown, "code")} className="font-mono tracking-wider" />
      </Field>
      <PersonFields f={f} set={set} error={shown} />
      {shown && !shown.field ? <p role="alert" className="text-sm font-semibold text-danger">{shown.message}</p> : null}
      <Button type="submit" size="lg" className="w-full" disabled={busy} data-testid="create-account">{busy ? "Joining…" : "Join the team"}</Button>
      <p className="text-center text-sm text-muted">
        Already joined? <button type="button" onClick={onLogin} className="font-semibold text-primary-text underline-offset-2 hover:underline">Log in</button>
      </p>
    </form>
  );
}

export function LiveSetupForm() {
  const { error, busy, run } = useSubmit();
  const [setupCode, setSetupCode] = useState("");
  const [programName, setProgramName] = useState("Sunnyvale Raiders Football");
  const { f, set } = usePerson();
  const [local, setLocal] = useState<{ message: string; field?: string } | null>(null);
  const shown = local ?? error;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (f.password !== f.confirm) return setLocal({ message: "Passwords don't match.", field: "confirm" });
        setLocal(null);
        void run(() => liveSetup({ setupCode, programName, firstName: f.firstName, lastName: f.lastName, email: f.email, password: f.password }));
      }}
      noValidate
      className="space-y-4"
      data-testid="setup-form"
    >
      <Field label="Setup code" htmlFor="setup-code" hint="The one-time code you were given when the app was deployed." error={errorFor(shown, "setupCode")}>
        <Input id="setup-code" value={setupCode} onChange={(e) => setSetupCode(e.target.value.toUpperCase())} autoComplete="off" invalid={!!errorFor(shown, "setupCode")} className="font-mono tracking-wider" />
      </Field>
      <Field label="Program name" htmlFor="setup-program">
        <Input id="setup-program" value={programName} onChange={(e) => setProgramName(e.target.value)} />
      </Field>
      <PersonFields f={f} set={set} error={shown} />
      {shown && !shown.field ? <p role="alert" className="text-sm font-semibold text-danger">{shown.message}</p> : null}
      <Button type="submit" size="lg" className="w-full" disabled={busy} data-testid="setup-submit">{busy ? "Setting up…" : "Set up the team"}</Button>
    </form>
  );
}
