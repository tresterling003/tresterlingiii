"use client";

import type { ReactNode } from "react";
import { COORDINATOR_MOBILE, COORDINATOR_NAV } from "@/config/navigation";
import { OutreachNudge } from "@/components/athlete/outreach";
import { AthleteShell } from "@/components/athlete/shell";
import { AppShell } from "./app-shell";
import { ConsoleGate } from "./console";

export function AthleteConsoleLayout({ children }: { children: ReactNode }) {
  return (
    <ConsoleGate
      kind="athlete"
      chrome={(v, content) => (
        <AthleteShell user={v.user}><OutreachNudge />{content}</AthleteShell>
      )}
    >
      {children}
    </ConsoleGate>
  );
}

export function CoordinatorConsoleLayout({ children }: { children: ReactNode }) {
  return (
    <ConsoleGate
      kind="coordinator"
      chrome={(v, content) => (
        <AppShell kind="coordinator" user={v.user} groups={COORDINATOR_NAV} mobile={COORDINATOR_MOBILE} root="/coordinator">
          {content}
        </AppShell>
      )}
    >
      {children}
    </ConsoleGate>
  );
}

/** Focused full-screen layout (onboarding) that still requires an athlete session. */
export function AthleteFocusLayout({ children }: { children: ReactNode }) {
  return <ConsoleGate kind="athlete" chrome={(_, content) => content}>{children}</ConsoleGate>;
}
