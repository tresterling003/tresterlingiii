"use client";

import { Compass, EllipsisVertical, Plus, Share, SquarePlus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { BrandMark } from "@/components/brand/wordmark";
import { cn } from "@/lib/utils";

/**
 * "Add RaiderRecruit to your home screen": shown the first time someone opens
 * the link on a phone in a browser (not once it's installed). Step-by-step for
 * iPhone, Android, and in-app browsers (Instagram, Snapchat…) that can't add
 * to the home screen. Skip hides it for good on that phone; it's always
 * available again from Me (players) or Settings (coaches).
 */
const KEY = "raiderrecruit.install.dismissed";
export const OPEN_INSTALL_HELP = "rr:install-help";

type Platform = "ios" | "android" | "inapp" | "other";

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

function detect(): Platform {
  const ua = navigator.userAgent;
  if (/Instagram|FBAN|FBAV|FB_IAB|Snapchat|TikTok|musical_ly|Line\/|LinkedInApp|Twitter|GSA\//i.test(ua)) return "inapp";
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  if (ios) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "other";
}

function installed(): boolean {
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

function Step({ n, children, icon }: { n: number; children: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-sm font-bold text-primary-fg">{n}</span>
      <span className="min-w-0 flex-1 text-[0.9375rem] text-ink">{children}</span>
      {icon ? <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-3 text-primary-text [&_svg]:size-5">{icon}</span> : null}
    </li>
  );
}

export function InstallPrompt() {
  const [open, setOpen] = useState(false);
  const [platform, setPlatform] = useState<Platform>("other");
  const [deferred, setDeferred] = useState<InstallEvent | null>(null);

  useEffect(() => {
    const p = detect();
    setPlatform(p);
    const onBip = (e: Event) => { e.preventDefault(); setDeferred(e as InstallEvent); };
    const onHelp = () => setOpen(true);
    window.addEventListener("beforeinstallprompt", onBip);
    window.addEventListener(OPEN_INSTALL_HELP, onHelp);
    let t: number | undefined;
    let dismissed = false;
    try { dismissed = localStorage.getItem(KEY) === "1"; } catch { /* private mode */ }
    // Phones only, first visit, not already on the home screen.
    if (!dismissed && !installed() && p !== "other") t = window.setTimeout(() => setOpen(true), 900);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBip);
      window.removeEventListener(OPEN_INSTALL_HELP, onHelp);
      if (t) window.clearTimeout(t);
    };
  }, []);

  const close = () => {
    setOpen(false);
    try { localStorage.setItem(KEY, "1"); } catch { /* ignore */ }
  };
  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice.catch(() => null);
    setDeferred(null);
    close();
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="install-title" data-testid="install-prompt">
      <div className="w-full max-w-md rounded-t-3xl bg-surface p-6 pb-[calc(env(safe-area-inset-bottom)+24px)] shadow-2 animate-fade-up sm:rounded-3xl">
        <div className="flex items-start gap-3">
          <BrandMark size={56} className="shadow-1" />
          <div className="min-w-0 flex-1">
            <h2 id="install-title" className="font-display text-2xl font-bold uppercase leading-tight text-ink">Put RaiderRecruit on your home screen</h2>
            <p className="mt-1 text-muted">It opens like an app. No link to dig for.</p>
          </div>
          <button type="button" onClick={close} aria-label="Close" className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-3"><X className="size-5" aria-hidden /></button>
        </div>

        <ol className="mt-5 space-y-3" data-testid={`install-steps-${platform}`}>
          {platform === "inapp" ? (
            <>
              <Step n={1} icon={<EllipsisVertical />}>Tap the <b>•••</b> menu (top or bottom corner).</Step>
              <Step n={2} icon={<Compass />}>Tap <b>Open in Safari</b> (or <b>Open in browser</b>).</Step>
              <Step n={3}>Open this link there, and these steps will show again.</Step>
            </>
          ) : platform === "android" ? (
            deferred ? (
              <Step n={1} icon={<SquarePlus />}>Tap <b>Install</b> below, then <b>Install</b> again.</Step>
            ) : (
              <>
                <Step n={1} icon={<EllipsisVertical />}>Tap the <b>⋮</b> menu in the top right.</Step>
                <Step n={2} icon={<SquarePlus />}>Tap <b>Add to Home screen</b> (or <b>Install app</b>).</Step>
                <Step n={3} icon={<Plus />}>Tap <b>Add</b>. Find the Raiders icon on your home screen.</Step>
              </>
            )
          ) : (
            <>
              <Step n={1} icon={<Share />}>Tap the <b>Share</b> button: the square with an arrow, at the bottom of Safari (top right in Chrome).</Step>
              <Step n={2} icon={<SquarePlus />}>Scroll down and tap <b>Add to Home Screen</b>.</Step>
              <Step n={3} icon={<Plus />}>Tap <b>Add</b>. Then open RaiderRecruit from the Raiders icon.</Step>
            </>
          )}
        </ol>

        <div className={cn("mt-6 grid gap-2", deferred ? "grid-cols-2" : "grid-cols-1")}>
          {deferred ? <button type="button" onClick={install} className="h-12 rounded-full bg-primary font-semibold text-primary-fg hover:bg-primary-hover" data-testid="install-now">Install</button> : null}
          <button type="button" onClick={close} className={cn("h-12 rounded-full font-semibold", deferred ? "bg-surface-3 text-ink" : "bg-primary text-primary-fg hover:bg-primary-hover")} data-testid="install-skip">{deferred ? "Skip" : "Got it"}</button>
        </div>
        {!deferred ? <button type="button" onClick={close} className="mt-2 w-full py-2 text-sm font-semibold text-muted hover:text-ink">Skip for now</button> : null}
      </div>
    </div>
  );
}

/** Opens the home screen steps again (Me / Settings). */
export function openInstallHelp() {
  window.dispatchEvent(new Event(OPEN_INSTALL_HELP));
}
