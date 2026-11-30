"use client";

import { ArrowLeft, ClipboardCheck, UserPlus, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Wordmark } from "@/components/brand/wordmark";
import { Pill } from "@/components/athlete/ui";
import { branding } from "@/config/branding";
import { signInDemo, type DemoAccount } from "@/lib/data/actions";
import { useAppData } from "@/lib/data/hooks";
import { useAppMode, useDemoState } from "@/lib/demo/use-store";
import { liveStatus, onStatus, type LiveStatus } from "@/lib/live/client";
import { CreateForm, LoginForm } from "./auth-panel";
import { LiveJoinForm, LiveLoginForm, LiveSetupForm } from "./live-auth";

type View = "start" | "login" | "create" | "demo" | "join" | "setup";

/** The sample-data demo lives on its own site so the real app stays clean. */
const DEMO_URL = "https://tresterling003.github.io/tresterlingiii/raiderrecruit/play/";

function useLiveStatus(): LiveStatus | null {
  const [s, setS] = useState<LiveStatus | null>(liveStatus());
  useEffect(() => {
    setS(liveStatus());
    return onStatus(() => setS(liveStatus()));
  }, []);
  return s;
}

export function Welcome() {
  const mode = useAppMode();
  const status = useLiveStatus();
  const live = mode === "live";
  const [view, setView] = useState<View>("start");
  const [joinCode, setJoinCode] = useState("");
  const router = useRouter();
  const data = useAppData();
  const state = useDemoState();
  const current = data.status === "ready" ? data.user : null;

  // Invite links: /?join=CODE opens "Join your team" with the code filled in.
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("join");
    if (code) { setJoinCode(code.toUpperCase()); setView("join"); }
  }, []);
  const needsSetup = live && status !== null && !status.hasProgram;

  return (
    <div className="relative min-h-dvh overflow-hidden bg-navy-900 text-white">
      <FieldLines />
      <div className="console-stripe absolute inset-x-0 top-0 h-[3px]" aria-hidden />
      <div className="relative mx-auto flex min-h-dvh max-w-[460px] flex-col px-6 pb-[calc(env(safe-area-inset-bottom)+28px)] pt-8">
        <Wordmark tone="onDark" />

        {view === "start" ? (
          <main id="main" className="flex flex-1 flex-col animate-fade-up">
            <div className="mt-auto pt-16">
              <p className="text-sm font-bold uppercase tracking-[0.16em] text-royal-300">{branding.programName}</p>
              <h1 className="mt-3 font-display text-[4rem] font-bold uppercase leading-[0.86] sm:text-[5rem]">Get<br />Recruited.</h1>
              <p className="mt-4 text-lg text-steel-300">Your free recruiting plan.</p>
            </div>
            <div className="mt-12 space-y-3">
              {current ? (
                <Pill tone="white" className="w-full" onClick={() => router.push(current.role === "coordinator" ? "/coordinator" : "/athlete")}>Continue as {current.displayName.split(" ")[0]}</Pill>
              ) : null}
              {mode === "unknown" ? (
                <p className="py-4 text-center text-sm text-steel-300" aria-live="polite">Loading…</p>
              ) : needsSetup ? (
                <>
                  <Pill tone="white" className="w-full" onClick={() => setView("setup")} data-testid="start-setup">Set up your team</Pill>
                  <p className="text-center text-[0.8125rem] text-steel-300">First time only. You&apos;ll need the setup code.</p>
                </>
              ) : live ? (
                <>
                  <Pill tone={current ? "outlineLight" : "white"} className="w-full" onClick={() => setView("login")} data-testid="start-login">Log in</Pill>
                  <Pill tone="outlineLight" className="w-full" onClick={() => setView("join")} data-testid="start-join">Join your team</Pill>
                  <a href={DEMO_URL} className="block w-full py-3 text-center text-sm font-semibold text-steel-300 hover:text-white" data-testid="demo-link">
                    Just looking? <span className="underline underline-offset-4">See the demo</span>
                  </a>
                </>
              ) : (
                <>
                  <Pill tone={current ? "outlineLight" : "white"} className="w-full" onClick={() => setView("create")} data-testid="start-create">Create account</Pill>
                  <Pill tone="outlineLight" className="w-full" onClick={() => setView("login")} data-testid="start-login">Log in</Pill>
                  <button type="button" onClick={() => setView("demo")} className="w-full py-3 text-sm font-semibold text-steel-300 hover:text-white" data-testid="start-demo">
                    Just looking? <span className="underline underline-offset-4">Try the demo</span>
                  </button>
                </>
              )}
            </div>
          </main>
        ) : (
          <main id="main" className="mt-8 animate-fade-up">
            <button type="button" onClick={() => setView("start")} className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-steel-300 hover:text-white">
              <ArrowLeft className="size-4" aria-hidden />Back
            </button>
            <h1 className="mb-5 font-display text-[2.75rem] font-bold uppercase leading-none">
              {view === "login" ? "Log in" : view === "create" ? "Create account" : view === "join" ? "Join your team" : view === "setup" ? "Set up your team" : "Try the demo"}
            </h1>
            {view === "demo" ? (
              <DemoChoices />
            ) : live ? (
              <div className="rounded-3xl bg-surface p-5 text-ink shadow-2" data-testid="auth-panel">
                {view === "setup" ? <LiveSetupForm /> : view === "join" ? <LiveJoinForm initialCode={joinCode} onLogin={() => setView("login")} /> : <LiveLoginForm onJoin={() => setView("join")} />}
              </div>
            ) : (
              <div className="rounded-3xl bg-surface p-5 text-ink shadow-2" data-testid="auth-panel">
                {view === "login" ? <LoginForm onCreate={() => setView("create")} hasAccounts={(state?.accounts.length ?? 0) > 0} /> : <CreateForm onLogin={() => setView("login")} />}
              </div>
            )}
          </main>
        )}
      </div>
    </div>
  );
}

function DemoChoices() {
  const router = useRouter();
  const go = (a: DemoAccount) => router.push(signInDemo(a));
  const choices: { id: DemoAccount; title: string; sub: string; icon: ReactNode }[] = [
    { id: "athlete", title: "Athlete", sub: "Marcus, a junior WR", icon: <UserRound /> },
    { id: "new_athlete", title: "New athlete", sub: "Start from scratch", icon: <UserPlus /> },
    { id: "coordinator", title: "Coordinator", sub: "Run the program", icon: <ClipboardCheck /> },
  ];
  return (
    <div className="space-y-3">
      {choices.map((c) => (
        <button key={c.id} type="button" onClick={() => go(c.id)} data-testid={`demo-${c.id}`} className="flex w-full items-center gap-4 rounded-2xl bg-white/[0.07] px-5 py-4 text-left transition-colors hover:bg-white/[0.12]">
          <span className="grid size-11 place-items-center rounded-full bg-white/10 text-royal-300 [&_svg]:size-5">{c.icon}</span>
          <span>
            <span className="block text-lg font-bold">{c.title}</span>
            <span className="block text-sm text-steel-300">{c.sub}</span>
          </span>
        </button>
      ))}
      <p className="pt-2 text-center text-[0.8125rem] text-steel-300">Demo data is made up and stays in this browser.</p>
    </div>
  );
}

function FieldLines() {
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.06]" aria-hidden preserveAspectRatio="none">
      <defs>
        <pattern id="yard" width="120" height="48" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0" x2="0" y2="48" stroke="white" strokeWidth="2" />
          <line x1="60" y1="20" x2="60" y2="28" stroke="white" strokeWidth="2" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#yard)" />
    </svg>
  );
}
