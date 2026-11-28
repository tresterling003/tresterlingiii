import type { ReactNode } from "react";
import { FlaskConical } from "lucide-react";
import { statusMeta, type Tone } from "@/lib/domain";
import type { RecruitingStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const tones: Record<Tone, string> = {
  neutral: "bg-surface-3 text-ink border-line",
  primary: "bg-primary-soft text-primary-soft-fg border-transparent",
  success: "bg-success-soft text-success border-transparent",
  warning: "bg-warning-soft text-warning border-transparent",
  danger: "bg-danger-soft text-danger border-transparent",
  muted: "bg-transparent text-muted border-line",
};

export function Badge({ tone = "neutral", icon, children, className, title }: { tone?: Tone; icon?: ReactNode; children: ReactNode; className?: string; title?: string }) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex h-[22px] items-center gap-1 whitespace-nowrap rounded-[4px] border px-1.5 text-[0.75rem] font-semibold leading-none [&_svg]:size-3",
        tones[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}

const dot: Record<Tone, string> = {
  neutral: "bg-steel-400",
  primary: "bg-royal-500",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  muted: "bg-steel-300 dark:bg-steel-600",
};

export function StatusBadge({ status, className }: { status: RecruitingStatus; className?: string }) {
  const meta = statusMeta(status);
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-[0.8125rem] font-medium text-ink", className)}>
      <span aria-hidden className={cn("size-2 rounded-full", dot[meta.tone])} />
      {meta.label}
    </span>
  );
}

/** Marks fictional, demonstration-only content. */
export function DemoTag({ label = "Demo", className }: { label?: string; className?: string }) {
  return (
    <Badge tone="warning" icon={<FlaskConical aria-hidden />} className={className} title="Fictional demonstration data">
      {label}
    </Badge>
  );
}

export function SampleTag({ className }: { className?: string }) {
  return (
    <span className={cn("rounded-[3px] border border-line px-1 text-[0.6875rem] font-semibold uppercase tracking-wide text-subtle", className)} title="Fictional sample record">
      Sample
    </span>
  );
}
