"use client";
import { useState } from "react";
import { Copy, Check } from "lucide-react";
import { api } from "@/lib/client";

/** Makes the personal sync link (endpoint + key) and copies it in one tap. */
export function HealthToken({ endpoint, hasToken }: { endpoint: string; hasToken: boolean }) {
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState("");
  async function make() {
    setErr("");
    try {
      const { token } = await api("/api/health/token", "POST");
      const l = `${endpoint}?key=${token}`;
      setLink(l);
      try { await navigator.clipboard.writeText(l); setCopied(true); } catch { setCopied(false); }
    } catch (e) { setErr((e as Error).message); }
  }
  async function copyAgain() {
    if (!link) return;
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {}
  }
  return (
    <div className="card p-4 space-y-3">
      {!link ? (
        <>
          <button className="btn btn-primary w-full py-4 text-lg" onClick={make}><Copy size={18} /> Copy my sync link</button>
          <p className="text-xs text-muted">{hasToken ? "You already made one. Tapping again makes a new link and the old one stops working, so only do it if you're setting the Shortcut up again." : "Tap it right before step 6 below. It goes straight to your clipboard."}</p>
        </>
      ) : (
        <>
          <div className="flex items-center gap-2 text-good font-semibold">{copied ? <><Check size={18} /> Copied. Now go to the Shortcuts app.</> : "Copy it with the button below."}</div>
          <button onClick={copyAgain} className="w-full text-left font-mono text-[11px] bg-raised rounded-xl p-3 break-all" data-selectable>{link}</button>
          <button className="btn btn-ghost w-full py-2.5 text-sm" onClick={copyAgain}><Copy size={16} /> Copy again</button>
          <p className="text-xs text-warn">This link is private: anyone with it can add Health numbers to your ARC. Don&apos;t share it.</p>
        </>
      )}
      {err && <p className="text-bad text-sm">{err}</p>}
    </div>
  );
}
