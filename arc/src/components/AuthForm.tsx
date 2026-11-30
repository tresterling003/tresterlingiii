"use client";
import { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/client";

export function AuthForm({ mode, needsCode }: { mode: "signup" | "login"; needsCode?: boolean }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [passcode, setPasscode] = useState("");
  const [confirm, setConfirm] = useState("");
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (mode === "signup" && passcode !== confirm) return setErr("Passcodes don't match.");
    setBusy(true);
    try {
      if (mode === "signup") await api("/api/auth/signup", "POST", { name, email, passcode, code: code || undefined });
      else await api("/api/auth/login", "POST", { email, passcode });
      window.location.href = mode === "signup" ? "/onboarding" : "/";
    } catch (x) {
      setErr((x as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {mode === "signup" && <input className="field" placeholder="First name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" required />}
      <input className="field" type={mode === "signup" ? "email" : "text"} inputMode="email" placeholder={mode === "signup" ? "Email" : "Email (or first name for the original account)"} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" autoCapitalize="none" required={mode === "signup"} />
      <input className="field" type="password" placeholder={mode === "signup" ? "Create a passcode (6+ characters)" : "Passcode"} value={passcode} onChange={(e) => setPasscode(e.target.value)} autoComplete={mode === "signup" ? "new-password" : "current-password"} required />
      {mode === "signup" && <input className="field" type="password" placeholder="Confirm passcode" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />}
      {mode === "signup" && needsCode && <input className="field" placeholder="Family code" value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="characters" required />}
      {err && <p className="text-bad text-sm">{err}</p>}
      <button className="btn btn-primary w-full py-4 text-lg" disabled={busy}>{busy ? "…" : mode === "signup" ? "Create my account" : "Sign in"}</button>
      <p className="text-center text-sm text-muted pt-2">
        {mode === "signup" ? <>Already have an account? <Link href="/login" className="text-ink underline">Sign in</Link></> : <>New here? <Link href="/signup" className="text-ink underline">Create an account</Link></>}
      </p>
    </form>
  );
}
