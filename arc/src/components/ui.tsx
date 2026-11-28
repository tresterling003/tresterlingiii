import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import clsx from "clsx";
import { TabBar } from "./TabBar";

export function Screen({ children, tabs = true, className }: { children: React.ReactNode; tabs?: boolean; className?: string }) {
  return (
    <>
      <main className={clsx("mx-auto max-w-md min-h-dvh safe-t", tabs ? "safe-b" : "pb-10", className)}>{children}</main>
      {tabs && <TabBar />}
    </>
  );
}

export function TopBar({ title, back, right, eyebrow }: { title?: string; back?: string; right?: React.ReactNode; eyebrow?: string }) {
  return (
    <header className="px-5 pt-2 pb-3 flex items-end justify-between gap-3">
      <div className="min-w-0">
        {back && (
          <Link href={back} className="-ml-2 mb-1 inline-flex items-center text-muted text-sm font-medium">
            <ChevronLeft size={20} /> Back
          </Link>
        )}
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        {title && <h1 className="display text-[40px] truncate">{title}</h1>}
      </div>
      {right}
    </header>
  );
}

export function Section({ title, action, children, className }: { title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={clsx("px-5 mt-6", className)}>
      {(title || action) && (
        <div className="flex items-center justify-between mb-3">
          {title && <h2 className="eyebrow">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Ring({ value, size = 92, stroke = 7, color = "#D4FF3A", children }: { value: number; size?: number; stroke?: number; color?: string; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90 absolute inset-0">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#26262A" strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)} style={{ transition: "stroke-dashoffset .8s ease" }} />
      </svg>
      <div className="relative text-center">{children}</div>
    </div>
  );
}

export function Stat({ value, label, small }: { value: React.ReactNode; label: string; small?: boolean }) {
  return (
    <div className="text-center min-w-0">
      <div className={clsx("num", small ? "text-[26px]" : "text-[34px]")}>{value}</div>
      <div className="eyebrow mt-1 !text-[10px] truncate">{label}</div>
    </div>
  );
}

export function Row({ href, children, right, className }: { href?: string; children: React.ReactNode; right?: React.ReactNode; className?: string }) {
  const inner = (
    <div className={clsx("flex items-center gap-3 py-3.5", className)}>
      <div className="flex-1 min-w-0">{children}</div>
      {right ?? (href ? <ChevronRight size={18} className="text-faint shrink-0" /> : null)}
    </div>
  );
  return href ? <Link href={href} className="block pressable">{inner}</Link> : inner;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="card p-5 text-muted text-sm">{children}</div>;
}

export const TYPE_COLOR: Record<string, string> = {
  strength: "#F5F5F2",
  run: "#3AA0FF",
  engine: "#35D07F",
  arena: "#FF5A1F",
  test: "#FFB020",
  sport: "#9A9AA2",
  recovery: "#9A9AA2",
  race: "#D4FF3A",
};

export const TYPE_LABEL: Record<string, string> = {
  strength: "Strength",
  run: "Run",
  engine: "Engine",
  arena: "Arena",
  test: "Test",
  sport: "Sport",
  recovery: "Recovery",
  race: "Race",
};
