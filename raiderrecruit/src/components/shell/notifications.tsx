"use client";

import {
  Bell, BellRing, CalendarClock, CheckCheck, ClipboardList, Megaphone, MessageSquare, Settings2, Tent, UserRound, Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { DemoTag } from "@/components/ui/badge";
import { Sheet } from "@/components/ui/sheet";
import { markAllNotificationsRead, markNotificationRead } from "@/lib/data/actions";
import { timeAgo } from "@/lib/dates";
import { NOTIFICATION_CATEGORIES } from "@/lib/domain";
import type { AppNotification, NotificationCategory } from "@/lib/types";
import { destinationFor } from "@/lib/logic/destinations";
import { cn } from "@/lib/utils";
import { useConsole } from "./console";

export const CATEGORY_ICON: Record<NotificationCategory, typeof Bell> = {
  assignment: ClipboardList,
  deadline: CalendarClock,
  camp: Tent,
  follow_up: MessageSquare,
  announcement: Megaphone,
  profile: UserRound,
  system: Settings2,
  roster: Users,
};

export function useMyNotifications() {
  const { state, user } = useConsole();
  return useMemo(() => {
    const mine = state.notifications.filter((n) => n.recipientUserId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const contacts = state.contacts.filter((c) => c.athleteId === user.athleteId);
    /** Where tapping a notification goes: straight to the screen where its task gets done. */
    const hrefFor = (n: AppNotification) =>
      n.href?.startsWith("/athlete") ? destinationFor(n.title.replace(/^(new assignment|announcement):\s*/i, ""), n.href, contacts).href : n.href;
    return { all: mine, unread: mine.filter((n) => !n.readAt).length, userId: user.id, hrefFor };
  }, [state.notifications, state.contacts, user.id, user.athleteId]);
}

export function NotificationRow({ n, onOpen, compact = false }: { n: AppNotification; onOpen: (n: AppNotification) => void; compact?: boolean }) {
  const Icon = CATEGORY_ICON[n.category];
  const unread = !n.readAt;
  return (
    <button
      type="button"
      onClick={() => onOpen(n)}
      className={cn(
        "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-2",
        unread && "bg-primary-soft/40",
      )}
    >
      <span className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-md [&_svg]:size-4", n.priority === "high" ? "bg-warning-soft text-warning" : "bg-surface-3 text-muted")}>
        <Icon aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-2">
          <span className={cn("text-sm text-ink", unread ? "font-semibold" : "font-medium")}>{n.title}</span>
          {unread ? <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" /> : null}
        </span>
        <span className={cn("mt-0.5 block text-[0.8125rem] text-muted", compact && "line-clamp-2")}>{n.body}</span>
        <span className="mt-1 flex items-center gap-2 text-[0.75rem] text-subtle">
          <span>{NOTIFICATION_CATEGORIES[n.category]}</span>
          <span aria-hidden>·</span>
          <span>{timeAgo(n.createdAt)}</span>
          {n.priority === "high" ? (<><span aria-hidden>·</span><span className="font-semibold text-warning">Priority</span></>) : null}
        </span>
      </span>
    </button>
  );
}

export function NotificationBell({ allHref }: { allHref: string }) {
  const { all, unread, userId, hrefFor } = useMyNotifications();
  const [open, setOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const router = useRouter();
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 640px)");
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!open || !isDesktop) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, isDesktop]);

  const openItem = (n: AppNotification) => {
    if (!n.readAt) markNotificationRead(userId, n.id);
    setOpen(false);
    const to = hrefFor(n);
    if (to) router.push(to);
  };

  const renderList = (showTitle: boolean) => (
    <>
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          {showTitle ? <span className="font-display text-lg uppercase text-ink">Notifications</span> : <span className="text-sm text-muted">{unread} unread</span>}
          <DemoTag />
        </div>
        <button
          type="button"
          onClick={() => markAllNotificationsRead(userId)}
          disabled={unread === 0}
          className="inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-primary-text hover:underline disabled:text-subtle disabled:no-underline"
        >
          <CheckCheck className="size-4" aria-hidden /> Mark all read
        </button>
      </div>
      <div className="scrollbar-thin max-h-[420px] divide-y divide-line overflow-y-auto">
        {all.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted">You&apos;re all caught up.</p>
        ) : (
          all.slice(0, 6).map((n) => <NotificationRow key={n.id} n={n} onOpen={openItem} compact />)
        )}
      </div>
      <div className="border-t border-line px-4 py-2.5">
        <Link href={allHref} onClick={() => setOpen(false)} className="text-sm font-semibold text-primary-text hover:underline">
          View all notifications
        </Link>
        <p className="mt-1 text-[0.75rem] text-subtle">Demonstration notifications shown in the app only. Email and push delivery are not connected.</p>
      </div>
    </>
  );

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        aria-haspopup="dialog"
        data-testid="notification-bell"
        className="relative inline-flex size-9 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-3 hover:text-ink"
      >
        {unread ? <BellRing className="size-[18px]" aria-hidden /> : <Bell className="size-[18px]" aria-hidden />}
        {unread ? (
          <span data-testid="unread-count" className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-danger px-1 text-[0.6875rem] font-bold leading-none text-white ring-2 ring-surface dark:text-navy-950">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </button>
      {open && isDesktop ? (
        <div role="dialog" aria-label="Notifications" className="absolute right-0 top-11 z-40 w-[400px] animate-fade-up overflow-hidden rounded-lg border border-line bg-surface shadow-2">
          {renderList(true)}
        </div>
      ) : null}
      {!isDesktop ? (
        <Sheet open={open} onClose={() => setOpen(false)} title="Notifications" side="bottom">
          {renderList(false)}
        </Sheet>
      ) : null}
    </div>
  );
}
