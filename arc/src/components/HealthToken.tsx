"use client";
import { useState } from "react";
import { api } from "@/lib/client";

export function HealthToken({ endpoint, hasToken }: { endpoint: string; hasToken: boolean }) {
  const [token, setToken] = useState<string | null>(null);
  const [copied, setCopied] = useState("");
  const copy = async (v: string, what: string) => { try { await navigator.clipboard.writeText(v); setCopied(what); setTimeout(() => setCopied(""), 1500); } catch {} };
  return (
    <div className="card p-4 space-y-3">
      <div>
        <div className="eyebrow">Endpoint (URL)</div>
        <button onClick={() => copy(endpoint, "url")} className="mt-1 w-full text-left font-mono text-xs bg-raised rounded-xl p-3 break-all" data-selectable>{endpoint}</button>
      </div>
      <div>
        <div className="eyebrow">Header value (Authorization)</div>
        {token ? (
          <button onClick={() => copy(`Bearer ${token}`, "token")} className="mt-1 w-full text-left font-mono text-xs bg-raised rounded-xl p-3 break-all" data-selectable>Bearer {token}</button>
        ) : (
          <p className="text-sm text-muted mt-1">{hasToken ? "A token exists. Make a new one if you need to set the Shortcut up again (the old one stops working)." : "No token yet."}</p>
        )}
      </div>
      {token && <p className="text-xs text-warn">Copy it now: it&apos;s only shown once. Anyone with it can add Health data to your ARC.</p>}
      {copied && <p className="text-xs text-good">Copied.</p>}
      <button className="btn btn-primary w-full py-3" onClick={async () => setToken((await api("/api/health/token", "POST")).token)}>{hasToken ? "Make a new token" : "Make my token"}</button>
    </div>
  );
}
