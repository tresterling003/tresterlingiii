"use client";

import { useMemo } from "react";
import { todayISO } from "@/lib/dates";
import { useDemoSession, useDemoState } from "@/lib/demo/use-store";
import type { Athlete, DemoState, DemoUser } from "@/lib/types";

export type AppData =
  | { status: "loading" }
  | { status: "signed_out"; state: DemoState }
  | { status: "ready"; state: DemoState; user: DemoUser; athlete: Athlete | null };

/** Current demo session, user and dataset. */
export function useAppData(): AppData {
  const state = useDemoState();
  const session = useDemoSession();
  return useMemo<AppData>(() => {
    if (state === null || session === undefined) return { status: "loading" };
    const user = session ? state.users.find((u) => u.id === session.userId) ?? null : null;
    if (!user) return { status: "signed_out", state };
    const athlete = user.athleteId ? state.athletes.find((a) => a.id === user.athleteId) ?? null : null;
    return { status: "ready", state, user, athlete };
  }, [state, session]);
}

/** Today's date in the program time zone (YYYY-MM-DD). */
export function useToday(): string {
  return todayISO();
}
