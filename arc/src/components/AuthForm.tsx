"use client";
import { useState } from "react";
import { api } from "@/lib/client";

export function AuthForm({ mode, needsCode }: { mode: "setup" | "login"; needsCode?: boolean }) {
  const [name, setName] = useState("");
  const [passcode, setPasscode] = useState("");
  const [confirm, setConfirm] = useState("");
  const [setupCode, setSetupCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (mode === "setup" && passcode !== confirm) return setErr("Passcodes don't match.");
    setBusy(true);
    try {
      await api(mode === "setup" ? "/api/auth/setup" : "/api/auth/login", "POST", mode === "setup" ? { name, passcode, setupCode: setupCode || undefined } : { passcode });
      window.location.href = "/";
    } catch (x) {
      setErr((x as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {mode === "setup" && <input className="field" placeholder="Your first name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" required />}
      <input className="field" type="password" placeholder={mode === "setup" ? "Create a passcode (6+ characters)" : "Passcode"} value={passcode} onChange={(e) => setPasscode(e.target.value)} autoComplete={mode === "setup" ? "new-password" : "current-password"} required />
      {mode === "setup" && <input className="field" type="password" placeholder="Confirm passcode" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />}
      {mode === "setup" && needsCode && <input className="field" placeholder="Setup code" value={setupCode} onChange={(e) => setSetupCode(e.target.value)} />}
      {err && <p className="text-bad text-sm">{err}</p>}
      <button className="btn btn-primary w-full py-4 text-lg" disabled={busy}>{busy ? "…" : mode === "setup" ? "Start my arc" : "Sign in"}</button>
    </form>
  );
}
