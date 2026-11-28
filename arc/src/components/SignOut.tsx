"use client";
import { api } from "@/lib/client";
export function SignOut() {
  return <button className="btn btn-ghost w-full py-3" onClick={async () => { await api("/api/auth/logout", "POST"); window.location.href = "/login"; }}>Sign out</button>;
}
