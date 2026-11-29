import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Soft, borderless card used across the athlete app. */
export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("rounded-2xl bg-surface-2 p-5", className)} {...props} />;
}

const pill = "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-[background-color,color,transform] active:scale-[0.98] disabled:opacity-50 [&_svg]:size-[18px]";
const pillTones = {
  primary: "bg-primary text-primary-fg hover:bg-primary-hover",
  white: "bg-white text-navy-900 hover:bg-steel-100",
  dark: "bg-ink text-surface hover:opacity-90",
  outline: "border-2 border-current text-ink hover:bg-surface-3",
  outlineLight: "border-2 border-white/80 text-white hover:bg-white/10",
  ghost: "text-primary-text hover:bg-surface-3",
} as const;
const pillSizes = { md: "h-11 px-5 text-[0.9375rem]", lg: "h-14 px-6 text-base" } as const;

export function pillClass(tone: keyof typeof pillTones = "primary", size: keyof typeof pillSizes = "lg", className?: string) {
  return cn(pill, pillTones[tone], pillSizes[size], className);
}

export function Pill({ tone = "primary", size = "lg", className, type = "button", ...props }: ComponentProps<"button"> & { tone?: keyof typeof pillTones; size?: keyof typeof pillSizes }) {
  return <button type={type} className={pillClass(tone, size, className)} {...props} />;
}

export function PillLink({ tone = "primary", size = "lg", className, href, children }: { tone?: keyof typeof pillTones; size?: keyof typeof pillSizes; className?: string; href: string; children: ReactNode }) {
  return <Link href={href} className={pillClass(tone, size, className)}>{children}</Link>;
}

export function ScreenTitle({ title, sub, action }: { title: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-6 flex items-end justify-between gap-4">
      <div className="min-w-0">
        {sub ? <p className="mb-1 text-sm font-semibold text-muted">{sub}</p> : null}
        <h1 className="display-xl text-ink">{title}</h1>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="font-display text-xl font-bold uppercase tracking-[0.02em] text-ink">{children}</h2>
      {action}
    </div>
  );
}

/** A large tappable list row. */
export function Row({ href, onClick, icon, title, sub, right, className }: { href?: string; onClick?: () => void; icon?: ReactNode; title: ReactNode; sub?: ReactNode; right?: ReactNode; className?: string }) {
  const inner = (
    <>
      {icon ? <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface text-primary-text [&_svg]:size-5">{icon}</span> : null}
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate font-semibold text-ink">{title}</span>
        {sub ? <span className="block truncate text-sm text-muted">{sub}</span> : null}
      </span>
      {right}
    </>
  );
  const cls = cn("flex min-h-16 w-full items-center gap-3 rounded-2xl bg-surface-2 px-4 py-3 transition-colors hover:bg-surface-3", className);
  if (href) return <Link href={href} className={cls}>{inner}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={cls}>{inner}</button>;
  return <div className={cls}>{inner}</div>;
}
