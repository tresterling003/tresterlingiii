"use client";

import { useSyncExternalStore } from "react";
import type { DemoState, Session } from "@/lib/types";
import { modeSnapshot, sessionSnapshot, stateSnapshot, subscribeStore, type AppMode } from "./store";

// The server snapshot is null: data only exists in the browser, so pages render
// a loading state on the server and fill in after hydration. This avoids
// hydration mismatches.
const serverNull = () => null;
const serverUndefined = () => undefined;
const serverUnknown = (): AppMode => "unknown";

export function useDemoState(): DemoState | null {
  return useSyncExternalStore(subscribeStore, stateSnapshot, serverNull);
}

export function useDemoSession(): Session | null | undefined {
  return useSyncExternalStore(subscribeStore, sessionSnapshot, serverUndefined);
}

export function useAppMode(): AppMode {
  return useSyncExternalStore(subscribeStore, modeSnapshot, serverUnknown);
}
