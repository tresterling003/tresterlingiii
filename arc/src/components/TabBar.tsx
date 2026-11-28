"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Flame, LineChart, MessageSquare, Menu } from "lucide-react";
import clsx from "clsx";

const TABS = [
  { href: "/", label: "Today", icon: Flame },
  { href: "/plan", label: "Plan", icon: CalendarDays },
  { href: "/coach", label: "Coach", icon: MessageSquare },
  { href: "/progress", label: "Progress", icon: LineChart },
  { href: "/more", label: "More", icon: Menu },
];

export function TabBar() {
  const path = usePathname();
  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 border-t border-line bg-bg/90 backdrop-blur-xl" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="mx-auto max-w-md grid grid-cols-5">
        {TABS.map((t) => {
          const active = t.href === "/" ? path === "/" : path.startsWith(t.href);
          const Icon = t.icon;
          return (
            <Link key={t.href} href={t.href} className={clsx("flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold tracking-wide", active ? "text-ink" : "text-faint")}>
              <Icon size={22} strokeWidth={active ? 2.4 : 1.8} />
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
