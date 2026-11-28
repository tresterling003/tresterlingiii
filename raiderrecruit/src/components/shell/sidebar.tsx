"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Wordmark, BrandMark } from "@/components/brand/wordmark";
import { isActive, type NavGroup } from "@/config/navigation";
import { SIDEBAR_KEY } from "@/lib/boot-script";
import { cn } from "@/lib/utils";

function toggleCollapsed() {
  const el = document.documentElement;
  const next = el.getAttribute("data-sidebar") === "collapsed" ? "expanded" : "collapsed";
  if (next === "collapsed") el.setAttribute("data-sidebar", "collapsed");
  else el.removeAttribute("data-sidebar");
  try {
    localStorage.setItem(SIDEBAR_KEY, next);
  } catch {
    // ignore
  }
}

export function NavList({ groups, root, onNavigate, compact = false }: { groups: NavGroup[]; root: string; onNavigate?: () => void; compact?: boolean }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="space-y-5">
      {groups.map((g, gi) => (
        <div key={g.label ?? gi}>
          {g.label ? (
            <p className={cn("eyebrow mb-1.5 px-3 !text-[0.6875rem] text-sb-muted", compact && "collapsed:sr-only")}>{g.label}</p>
          ) : null}
          {g.label && compact ? <div aria-hidden className="mx-3 mb-2 hidden h-px bg-sb-line collapsed:block" /> : null}
          <ul className="space-y-0.5">
            {g.items.map((item) => {
              const active = isActive(pathname, item.href, root);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    title={item.label}
                    className={cn(
                      "group relative flex h-9 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors",
                      active ? "bg-sb-active text-sb-active-fg" : "text-sb-fg/85 hover:bg-sb-hover hover:text-sb-fg",
                      compact && "collapsed:justify-center collapsed:px-0",
                    )}
                  >
                    {active ? <span aria-hidden className="absolute inset-y-1.5 left-0 w-[3px] rounded-r bg-sb-accent" /> : null}
                    <Icon className={cn("size-[18px] shrink-0", active ? "text-sb-accent" : "text-sb-muted group-hover:text-sb-fg")} aria-hidden />
                    <span className={cn("truncate", compact && "collapsed:sr-only")}>{item.label}</span>
                    {item.status !== "live" ? (
                      <span
                        title={item.status === "partial" ? "Preview: partially available" : `Coming in Phase ${item.phase}`}
                        className={cn(
                          "ml-auto rounded-[3px] px-1 text-[0.625rem] font-semibold uppercase tracking-wider ring-1",
                          item.status === "partial" ? "text-sb-accent ring-sb-accent/40" : "text-sb-muted ring-sb-line",
                          compact && "collapsed:hidden",
                        )}
                      >
                        {item.status === "partial" ? "Preview" : "Soon"}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function Sidebar({ groups, root, consoleLabel }: { groups: NavGroup[]; root: string; consoleLabel: string }) {
  return (
    <aside
      className="fixed inset-y-0 left-0 z-30 hidden w-[272px] flex-col bg-sb text-sb-fg transition-[width] duration-200 lg:flex collapsed:w-[72px]"
      aria-label="Sidebar"
    >
      <div className="console-stripe h-[3px] shrink-0" aria-hidden />
      <div className="flex h-16 shrink-0 items-center px-4 collapsed:justify-center collapsed:px-0">
        <Link href={root} className="flex flex-col collapsed:hidden" aria-label={`RaiderRecruit ${consoleLabel} home`}>
          <Wordmark tone="onDark" size="sm" />
        </Link>
        <Link href={root} className="hidden collapsed:block" aria-label="RaiderRecruit home">
          <BrandMark size={30} />
        </Link>
      </div>
      <div className="px-4 pb-3 collapsed:hidden">
        <span className="eyebrow inline-flex h-6 items-center rounded-[4px] bg-white/[0.06] px-2 !text-[0.6875rem] !tracking-[0.14em] text-sb-accent ring-1 ring-sb-line">
          {consoleLabel}
        </span>
      </div>
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        <NavList groups={groups} root={root} compact />
      </div>
      <div className="shrink-0 border-t border-sb-line p-3">
        <button
          type="button"
          onClick={toggleCollapsed}
          className="flex h-9 w-full items-center gap-3 rounded-md px-3 text-sm font-medium text-sb-muted transition-colors hover:bg-sb-hover hover:text-sb-fg collapsed:justify-center collapsed:px-0"
          aria-label="Collapse or expand sidebar"
          title="Collapse or expand sidebar"
        >
          <PanelLeftClose className="size-[18px] collapsed:hidden" aria-hidden />
          <PanelLeftOpen className="hidden size-[18px] collapsed:block" aria-hidden />
          <span className="collapsed:sr-only">Collapse sidebar</span>
        </button>
      </div>
    </aside>
  );
}
