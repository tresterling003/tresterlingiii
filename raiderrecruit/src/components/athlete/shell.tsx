"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { BrandMark, Wordmark } from "@/components/brand/wordmark";
import { Avatar } from "@/components/ui/misc";
import { NotificationBell } from "@/components/shell/notifications";
import { ATHLETE_NAV, flatNav, isActive } from "@/config/navigation";
import { useAppMode } from "@/lib/demo/use-store";
import type { DemoUser } from "@/lib/types";
import { cn } from "@/lib/utils";

const ITEMS = flatNav(ATHLETE_NAV);

/**
 * The student app: five tabs, minimal chrome. Bottom tab bar on phones,
 * slim navy rail on larger screens.
 */
export function AthleteShell({ user, children }: { user: DemoUser; children: ReactNode }) {
  const pathname = usePathname();
  const mode = useAppMode();
  return (
    <div data-console="athlete" className="min-h-dvh bg-bg">
      {/* Desktop rail */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[232px] flex-col bg-sb text-sb-fg lg:flex" aria-label="Sidebar">
        <div className="console-stripe h-[3px]" aria-hidden />
        <Link href="/athlete" className="px-6 py-6" aria-label="RaiderRecruit home"><Wordmark tone="onDark" size="sm" /></Link>
        <nav aria-label="Main" className="flex-1 space-y-1 px-3">
          {ITEMS.map((item) => {
            const active = isActive(pathname, item.href, "/athlete");
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn("flex h-12 items-center gap-3.5 rounded-xl px-4 text-[0.9375rem] font-semibold transition-colors", active ? "bg-white/10 text-white" : "text-sb-fg/75 hover:bg-white/5 hover:text-white")}
              >
                <Icon className={cn("size-5", active ? "text-sb-accent" : "")} aria-hidden />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <Link href="/athlete/me" className="m-3 flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-white/5">
          <Avatar name={user.displayName} size={36} className="bg-royal-600" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-white">{user.displayName}</span>
            <span className="block text-[0.75rem] text-sb-muted">View profile</span>
          </span>
        </Link>
      </aside>

      <div className="lg:pl-[232px]">
        <header className="sticky top-0 z-20 bg-bg/85 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-[880px] items-center gap-2 px-5">
            <Link href="/athlete" className="lg:hidden" aria-label="RaiderRecruit home"><BrandMark size={28} /></Link>
            {mode !== "live" ? <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[0.6875rem] font-bold uppercase tracking-wider text-warning" title="Demonstration data, saved only in this browser. Nothing is sent." data-testid="demo-strip">Demo</span> : null}
            <div className="ml-auto flex items-center gap-1">
              <NotificationBell allHref="/athlete/notifications" />
              <Link href="/athlete/me" aria-label="Me" className="ml-1 lg:hidden"><Avatar name={user.displayName} size={32} className="rounded-full bg-royal-600" /></Link>
            </div>
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[880px] px-5 pb-32 pt-2 lg:pb-16">{children}</main>
      </div>

      {/* Phone tab bar */}
      <nav aria-label="Primary" data-testid="mobile-nav" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {ITEMS.map((item) => {
            const active = isActive(pathname, item.href, "/athlete");
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link href={item.href} aria-current={active ? "page" : undefined} className={cn("flex h-16 flex-col items-center justify-center gap-1 text-[0.6875rem] font-bold uppercase tracking-wide", active ? "text-primary-text" : "text-subtle")}>
                  <Icon className="size-6" strokeWidth={active ? 2.4 : 2} aria-hidden />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
