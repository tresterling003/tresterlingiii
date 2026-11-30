"use client";

import { useEffect } from "react";
import { useToast } from "@/components/ui/toast";
import { bootMode } from "@/lib/live/client";

/** Starts live mode (or the demo) once, and shows sync errors as toasts. */
export function LiveBoot() {
  const toast = useToast();
  useEffect(() => {
    void bootMode();
    const onToast = (e: Event) => {
      const d = (e as CustomEvent<{ message: string; tone?: "error" | "info" | "success" }>).detail;
      toast(d.message, d.tone ?? "info");
    };
    window.addEventListener("rr:toast", onToast);
    return () => window.removeEventListener("rr:toast", onToast);
  }, [toast]);
  return null;
}
