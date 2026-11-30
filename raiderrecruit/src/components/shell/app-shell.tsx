"use client";

import { ChevronDown, FlaskConical, LogOut, Monitor, Moon, MoreHorizontal, Repeat, Settings, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Wordmark } from "@/components/brand/wordmark";
import { Avatar } from "@/components/ui/misc";
import { Sheet } from "@/components/ui/sheet";
import { branding } from "@/config/branding";
import { flatNav, isActive, type NavGroup } from "@/config/navigation";
import { useAppMode, useDemoSession } from "@/lib/demo/use-store";
import { logOutEverywhere } from "@/lib/live/session-actions";
import { useTheme, type ThemePreference } from "@/lib/theme";
import type { DemoUser } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { ConsoleKind } from "./console";
import { NotificationBell } from "./notifications";
import { NavList, Sidebar } from "./sidebar";

interface ShellProps {
  kind: ConsoleKind;
  user: DemoUser;
  groups: NavGroup[];
  mobile: string[];
  root: string;
  children: ReactNode;
}

export function AppShell({ kind, user, groups, mobile, root, children }: ShellProps) {
  const consoleLabel = kind === "coordinator" ? "Coordinator Console" : "Athlete Console";
  const settingsHref = `${root}/settings`;
  const notificationsHref = `${root}/notifications`;

  return (
    <div data-console={kind} className="min-h-dvh">
      <Sidebar groups={groups} root={root} consoleLabel={consoleLabel} />
      <div className="transition-[padding] duration-200 lg:pl-[272px] collapsed:lg:pl-[72px]">
        <DemoStripIfDemo />
        <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur supports-[backdrop-filter]:bg-surface/80">
          <div className="console-stripe h-[2px] lg:hidden" aria-hidden />
          <div className="mx-auto flex h-14 max-w-[1320px] items-center gap-2 px-4 sm:px-6 lg:px-8">
            <Link href={root} className="lg:hidden" aria-label="RaiderRecruit home">
              <Wordmark size="sm" />
            </Link>
            <div className="hidden min-w-0 items-center gap-2 lg:flex">
              <span className="truncate text-sm font-semibold text-ink">{branding.programName}</span>
              <span className="text-subtle" aria-hidden>/</span>
              <span className={cn("eyebrow !text-[0.75rem]", kind === "coordinator" ? "text-steel-500 dark:text-steel-300" : "text-primary-text")}>{consoleLabel}</span>
            </div>
            <div className="ml-auto flex items-center gap-1">
              <ThemeToggle />
              <NotificationBell allHref={notificationsHref} />
              <UserMenu user={user} settingsHref={settingsHref} />
            </div>
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[1320px] px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-12">
          {children}
        </main>
      </div>
      <MobileNav kind={kind} groups={groups} mobile={mobile} root={root} />
    </div>
  );
}

function DemoStripIfDemo() {
  return useAppMode() === "live" ? null : <DemoStrip />;
}

function DemoStrip() {
  return (
    <div className="border-b border-warning/25 bg-warning-soft" data-testid="demo-strip">
      <p className="mx-auto flex max-w-[1320px] items-center gap-2 px-4 py-1.5 text-[0.75rem] font-medium text-ink sm:px-6 lg:px-8">
        <FlaskConical className="size-3.5 shrink-0 text-warning" aria-hidden />
        <span className="shrink-0 font-semibold text-warning">Demo mode</span>
        <span className="truncate text-muted sm:hidden">Fictional data · nothing is sent</span>
        <span className="hidden truncate text-muted sm:inline">Fictional data saved only in this browser. No emails or notifications are sent.</span>
      </p>
    </div>
  );
}

const THEMES: { id: ThemePreference; label: string; icon: typeof Sun }[] = [
  { id: "light", label: "Light", icon: Sun },
  { id: "dark", label: "Dark", icon: Moon },
  { id: "system", label: "System", icon: Monitor },
];

export function ThemeToggle() {
  const { preference, setPreference } = useTheme();
  const next = preference === "light" ? "dark" : preference === "dark" ? "system" : "light";
  const current = THEMES.find((t) => t.id === preference)!;
  const Icon = current.icon;
  return (
    <button
      type="button"
      onClick={() => setPreference(next)}
      aria-label={`Theme: ${current.label}. Switch to ${THEMES.find((t) => t.id === next)!.label}`}
      title={`Theme: ${current.label}`}
      data-testid="theme-toggle"
      className="inline-flex size-9 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-3 hover:text-ink"
    >
      <Icon className="size-[18px]" aria-hidden />
    </button>
  );
}

function UserMenu({ user, settingsHref }: { user: DemoUser; settingsHref: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const leave = async () => {
    await logOutEverywhere();
    router.push("/");
  };

  const roleLabel = user.role === "coordinator" ? (user.title ?? "Recruiting Coordinator") : "Student-Athlete";
  const session = useDemoSession();
  const isDemo = session?.mode === "demo";

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex h-9 items-center gap-2 rounded-md pl-1 pr-1.5 transition-colors hover:bg-surface-3 sm:pr-2"
        data-testid="user-menu"
      >
        <Avatar name={user.displayName} size={28} />
        <span className="hidden max-w-[140px] truncate text-sm font-semibold text-ink sm:block">{user.displayName}</span>
        <ChevronDown className="hidden size-4 text-subtle sm:block" aria-hidden />
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 top-11 z-40 w-64 animate-fade-up overflow-hidden rounded-lg border border-line bg-surface py-1 shadow-2">
          <div className="border-b border-line px-3.5 py-3">
            <p className="truncate text-sm font-semibold text-ink">{user.displayName}</p>
            <p className="text-[0.8125rem] text-muted">{roleLabel} · {isDemo ? "Demo account" : session?.mode === "live" ? "Signed in" : "Account on this device"}</p>
          </div>
          <MenuItem href={settingsHref} icon={<Settings />} onClick={() => setOpen(false)}>Settings</MenuItem>
          {isDemo ? <MenuButton icon={<Repeat />} onClick={leave}>Switch demo account</MenuButton> : null}
          <MenuButton icon={<LogOut />} onClick={leave}>Log out</MenuButton>
        </div>
      ) : null}
    </div>
  );
}

function MenuItem({ href, icon, children, onClick }: { href: string; icon: ReactNode; children: ReactNode; onClick?: () => void }) {
  return (
    <Link role="menuitem" href={href} onClick={onClick} className="flex h-9 items-center gap-2.5 px-3.5 text-sm text-ink hover:bg-surface-2 [&_svg]:size-4 [&_svg]:text-muted">
      {icon}
      {children}
    </Link>
  );
}

function MenuButton({ icon, children, onClick }: { icon: ReactNode; children: ReactNode; onClick: () => void }) {
  return (
    <button role="menuitem" type="button" onClick={onClick} className="flex h-9 w-full items-center gap-2.5 px-3.5 text-left text-sm text-ink hover:bg-surface-2 [&_svg]:size-4 [&_svg]:text-muted">
      {icon}
      {children}
    </button>
  );
}

function MobileNav({ kind, groups, mobile, root }: { kind: ConsoleKind; groups: NavGroup[]; mobile: string[]; root: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const items = flatNav(groups);
  const primary = mobile.map((href) => items.find((i) => i.href === href)!).filter(Boolean);
  const onMore = !primary.some((i) => isActive(pathname, i.href, root));

  return (
    <>
      <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" data-testid="mobile-nav">
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {primary.map((item) => {
            const active = isActive(pathname, item.href, root);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn("flex h-16 flex-col items-center justify-center gap-1 text-[0.6875rem] font-semibold", active ? "text-primary-text" : "text-muted")}
                >
                  <Icon className="size-5" aria-hidden />
                  <span className="max-w-full truncate px-1">{shortLabel(item.label)}</span>
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-expanded={open}
              className={cn("flex h-16 w-full flex-col items-center justify-center gap-1 text-[0.6875rem] font-semibold", onMore ? "text-primary-text" : "text-muted")}
            >
              <MoreHorizontal className="size-5" aria-hidden />
              More
            </button>
          </li>
        </ul>
      </nav>
      <Sheet open={open} onClose={() => setOpen(false)} title="Menu" side="bottom" consoleKind={kind}>
        <div className="p-3 pb-[calc(env(safe-area-inset-bottom)+12px)]">
          <NavList groups={groups} root={root} onNavigate={() => setOpen(false)} />
        </div>
      </Sheet>
    </>
  );
}

function shortLabel(label: string) {
  return label.replace("Recruiting ", "").replace("Notification Center", "Notify").replace("My ", "");
}
