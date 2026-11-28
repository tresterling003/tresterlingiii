"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";

function urlB64(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export function PushToggle() {
  const [state, setState] = useState<"checking" | "unsupported" | "needs-install" | "off" | "on" | "denied">("checking");
  const [msg, setMsg] = useState("");
  useEffect(() => {
    (async () => {
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone;
      const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setState(isIOS && !standalone ? "needs-install" : "unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);
  async function enable() {
    setMsg("");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setState("denied");
      const { publicKey } = await api("/api/push/key", "GET");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64(publicKey) });
      await api("/api/push/subscribe", "POST", sub.toJSON());
      setState("on");
    } catch (e) { setMsg((e as Error).message); }
  }
  async function disable() {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) { await api("/api/push/subscribe", "DELETE", { endpoint: sub.endpoint }); await sub.unsubscribe(); }
    setState("off");
  }
  return (
    <div className="card p-4">
      <div className="font-semibold">Notifications on this phone</div>
      {state === "needs-install" && <p className="text-sm text-muted mt-1">On iPhone, notifications only work from the installed app: tap Share → <b>Add to Home Screen</b>, open ARC from the home screen, then come back here.</p>}
      {state === "unsupported" && <p className="text-sm text-muted mt-1">This browser doesn&apos;t support web push.</p>}
      {state === "denied" && <p className="text-sm text-muted mt-1">Notifications are blocked. Turn them on in iPhone Settings → Notifications → ARC.</p>}
      {state === "off" && <button onClick={enable} className="btn btn-primary w-full py-3 mt-3">Turn on notifications</button>}
      {state === "on" && (
        <div className="flex gap-2 mt-3">
          <button onClick={async () => { try { await api("/api/push/test", "POST"); setMsg("Sent. Check your lock screen."); } catch (e) { setMsg((e as Error).message); } }} className="btn btn-white flex-1 py-3">Send a test</button>
          <button onClick={disable} className="btn btn-ghost px-4 py-3">Turn off</button>
        </div>
      )}
      {msg && <p className="text-sm text-muted mt-2">{msg}</p>}
    </div>
  );
}
