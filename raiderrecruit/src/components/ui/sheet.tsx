"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

/**
 * Accessible slide-over / bottom sheet. Traps focus loosely (focus moves in on
 * open and returns on close), closes on Escape and backdrop click, and locks
 * page scroll while open.
 */
export function Sheet({
  open, onClose, title, description, children, side = "right", className, footer, consoleKind,
}: {
  open: boolean; onClose: () => void; title: string; description?: ReactNode; children: ReactNode;
  side?: "right" | "bottom" | "left"; className?: string; footer?: ReactNode;
  /** Render with console (sidebar) chrome for the given console. */
  consoleKind?: "athlete" | "coordinator";
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    lastFocus.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = window.setTimeout(() => panelRef.current?.focus(), 10);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && panelRef.current) {
        const f = panelRef.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0]!, last = f[f.length - 1]!;
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      lastFocus.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  const pos =
    side === "bottom"
      ? "inset-x-0 bottom-0 max-h-[88dvh] rounded-t-xl border-t"
      : side === "left"
        ? "inset-y-0 left-0 w-[min(88vw,320px)] border-r"
        : "inset-y-0 right-0 w-[min(100vw,460px)] border-l";

  return createPortal(
    <div className="fixed inset-0 z-50" data-console={consoleKind}>
      <div className="absolute inset-0 animate-fade-in bg-navy-950/50 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={cn(
          "absolute flex animate-fade-in flex-col shadow-2 outline-none",
          consoleKind ? "border-sb-line bg-sb text-sb-fg" : "border-line bg-surface",
          pos,
          className,
        )}
      >
        <div className={cn("flex items-start justify-between gap-3 border-b px-5 py-4", consoleKind ? "border-sb-line" : "border-line")}>
          <div className="min-w-0">
            <h2 className={cn("font-display text-xl uppercase", consoleKind ? "text-sb-fg" : "text-ink")}>{title}</h2>
            {description ? <div className="mt-0.5 text-[0.8125rem] text-muted">{description}</div> : null}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className={cn("-mr-1.5 inline-flex size-9 items-center justify-center rounded-md", consoleKind ? "text-sb-muted hover:bg-sb-hover hover:text-sb-fg" : "text-muted hover:bg-surface-3 hover:text-ink")}>
            <X className="size-[18px]" aria-hidden />
          </button>
        </div>
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">{children}</div>
        {footer ? <div className="border-t border-line px-5 py-3">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}
