import { cn } from "@/lib/utils";

/** Horizontal meter: fill on a same-hue track. */
export function Meter({ value, label, className, tone = "primary", size = "md" }: { value: number; label: string; className?: string; tone?: "primary" | "success" | "warning"; size?: "sm" | "md" }) {
  const v = Math.max(0, Math.min(100, value));
  const fill = tone === "success" ? "bg-success" : tone === "warning" ? "bg-warning" : "bg-chart-1";
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={v}
      className={cn("w-full overflow-hidden rounded-full bg-chart-track", size === "sm" ? "h-1.5" : "h-2", className)}
    >
      <div className={cn("h-full rounded-full transition-[width] duration-500 ease-out", fill)} style={{ width: `${v}%` }} />
    </div>
  );
}

export function ProgressRing({ value, size = 88, stroke = 8, label, children }: { value: number; size?: number; stroke?: number; label: string; children?: React.ReactNode }) {
  const v = Math.max(0, Math.min(100, value));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${v}%`}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--chart-track)" strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--chart-1)" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c - (v / 100) * c}
          style={{ transition: "stroke-dashoffset 600ms cubic-bezier(.2,.7,.2,1)" }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}
