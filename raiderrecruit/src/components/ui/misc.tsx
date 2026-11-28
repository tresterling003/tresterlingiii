import type { ReactNode } from "react";
import { cn, initials } from "@/lib/utils";

export function EmptyState({ icon, title, children, action, className }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-10 text-center", className)}>
      {icon ? <div className="mb-3 grid size-11 place-items-center rounded-lg bg-surface-3 text-muted [&_svg]:size-5">{icon}</div> : null}
      <p className="font-semibold text-ink">{title}</p>
      {children ? <div className="mt-1 max-w-sm text-sm text-muted">{children}</div> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Avatar({ name, size = 32, className }: { name: string; size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-grid shrink-0 place-items-center rounded-md bg-navy-800 font-display text-white", className)}
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {initials(name) || "?"}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-surface-3", className)} />;
}

export function LoadingScreen({ label = "Loading" }: { label?: string }) {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 p-4 sm:p-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">{label}…</span>
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-4 w-96 max-w-full" />
      <div className="grid gap-4 pt-2 md:grid-cols-3">
        <Skeleton className="h-40 md:col-span-2" />
        <Skeleton className="h-40" />
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" />
      </div>
    </div>
  );
}

/** A KPI stat tile: label, value, optional context line. */
export function StatTile({ label, value, context, icon, tone }: { label: string; value: ReactNode; context?: ReactNode; icon?: ReactNode; tone?: "warning" | "success" }) {
  return (
    <div className="min-w-0 rounded-lg border border-line bg-surface p-4 shadow-1">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[0.8125rem] font-medium leading-tight text-muted">{label}</p>
        {icon ? <span className={cn("[&_svg]:size-4", tone === "warning" ? "text-warning" : tone === "success" ? "text-success" : "text-subtle")}>{icon}</span> : null}
      </div>
      <p className="mt-1.5 text-[1.75rem] font-semibold leading-none tracking-tight text-ink">{value}</p>
      {context ? <p className="mt-2 text-[0.8125rem] leading-snug text-muted">{context}</p> : null}
    </div>
  );
}
