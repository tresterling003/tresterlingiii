"use client";

import { LockKeyhole } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, type ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { LoadingScreen } from "@/components/ui/misc";
import { can } from "@/lib/auth/permissions";
import { useAppData } from "@/lib/data/hooks";
import type { Athlete, DemoState, DemoUser } from "@/lib/types";

export type ConsoleKind = "athlete" | "coordinator";

interface ConsoleValue {
  kind: ConsoleKind;
  state: DemoState;
  user: DemoUser;
  /** The signed-in athlete's own record (athlete console only). */
  athlete: Athlete | null;
}

const ConsoleContext = createContext<ConsoleValue | null>(null);

export function useConsole(): ConsoleValue {
  const v = useContext(ConsoleContext);
  if (!v) throw new Error("useConsole must be used inside a ConsoleGate");
  return v;
}

/** For athlete pages: the signed-in athlete's record, guaranteed. */
export function useAthleteConsole(): ConsoleValue & { athlete: Athlete } {
  const v = useConsole();
  if (!v.athlete) throw new Error("No athlete record for this user");
  return v as ConsoleValue & { athlete: Athlete };
}

/**
 * Gate for a console. Redirects signed-out visitors to sign-in and shows an
 * access screen for the wrong role.
 *
 * In demo mode this check runs in the browser and is a usability guard only.
 * Production access control is enforced on the server and by database
 * row-level security (see src/lib/auth/permissions.ts and db/migrations).
 */
export function ConsoleGate({ kind, children, chrome }: { kind: ConsoleKind; children: ReactNode; chrome: (v: ConsoleValue, content: ReactNode) => ReactNode }) {
  const data = useAppData();
  const router = useRouter();

  useEffect(() => {
    if (data.status === "signed_out") router.replace("/");
  }, [data.status, router]);

  if (data.status !== "ready") return <LoadingScreen />;

  const allowed = can(data.user, kind === "athlete" ? "console.athlete" : "console.coordinator");
  if (!allowed) return <AccessDenied kind={kind} home={data.user.role === "coordinator" ? "/coordinator" : "/athlete"} />;
  if (kind === "athlete" && !data.athlete) return <AccessDenied kind={kind} home="/" />;

  const value: ConsoleValue = { kind, state: data.state, user: data.user, athlete: data.athlete };
  return <ConsoleContext.Provider value={value}>{chrome(value, children)}</ConsoleContext.Provider>;
}

function AccessDenied({ kind, home }: { kind: ConsoleKind; home: string }) {
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-bg px-4">
      <div className="max-w-md text-center" data-testid="access-denied">
        <div className="mx-auto grid size-12 place-items-center rounded-lg bg-surface-3 text-muted">
          <LockKeyhole className="size-5" aria-hidden />
        </div>
        <h1 className="mt-4 font-display text-2xl uppercase text-ink">Access restricted</h1>
        <p className="mt-2 text-sm text-muted">
          {kind === "coordinator"
            ? "The coordinator console is only available to recruiting coordinators."
            : "The athlete console is only available to student-athlete accounts."}{" "}
          When secure sign-in is connected, this is enforced on the server and in the database — not just in the browser.
        </p>
        <ButtonLink href={home} className="mt-6">Go to my dashboard</ButtonLink>
      </div>
    </main>
  );
}
