"use client";

import { CheckCheck, Inbox } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DemoTag } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/segmented";
import { markAllNotificationsRead, markNotificationRead } from "@/lib/data/actions";
import { useAppMode } from "@/lib/demo/use-store";
import { NOTIFICATION_CATEGORIES } from "@/lib/domain";
import type { AppNotification, NotificationCategory } from "@/lib/types";
import { NotificationRow, useMyNotifications } from "./notifications";

/** The signed-in user's notification inbox (in-app, demonstration content). */
export function NotificationInbox() {
  const { all, unread, userId, hrefFor } = useMyNotifications();
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const live = useAppMode() === "live";
  const [category, setCategory] = useState<NotificationCategory | "any">("any");

  const categories = Array.from(new Set(all.map((n) => n.category)));
  const shown = all.filter((n) => (filter === "all" || !n.readAt) && (category === "any" || n.category === category));

  const open = (n: AppNotification) => {
    if (!n.readAt) markNotificationRead(userId, n.id);
    const to = hrefFor(n);
    if (to) router.push(to);
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented
          label="Filter notifications"
          value={filter}
          onChange={setFilter}
          options={[{ id: "all", label: `All (${all.length})` }, { id: "unread", label: `Unread (${unread})` }]}
        />
        <select
          aria-label="Category"
          value={category}
          onChange={(e) => setCategory(e.target.value as NotificationCategory | "any")}
          className="h-9 rounded-md border border-line-strong bg-surface px-2.5 text-sm text-ink"
        >
          <option value="any">All categories</option>
          {categories.map((c) => <option key={c} value={c}>{NOTIFICATION_CATEGORIES[c]}</option>)}
        </select>
        <Button variant="secondary" size="sm" className="ml-auto" disabled={!unread} onClick={() => markAllNotificationsRead(userId)} data-testid="mark-all-read">
          <CheckCheck aria-hidden />Mark all read
        </Button>
      </div>
      <Panel className="overflow-hidden">
        <div className="flex items-center gap-2 border-b border-line bg-surface-2 px-4 py-2.5 text-[0.8125rem] text-muted">
          {live ? null : <DemoTag />}
          <span>{live ? "Shown in the app. Email and push alerts aren't connected yet." : "Demonstration notifications, shown in the app only."}</span>
        </div>
        {shown.length ? (
          <ul className="divide-y divide-line" data-testid="notification-list">
            {shown.map((n) => (
              <li key={n.id} className="group relative">
                <NotificationRow n={n} onOpen={open} />
                {n.readAt ? (
                  <button type="button" onClick={() => markNotificationRead(userId, n.id, false)} className="absolute right-4 top-3 hidden rounded px-1.5 py-0.5 text-[0.75rem] font-semibold text-muted hover:bg-surface-3 hover:text-ink group-hover:block group-focus-within:block">
                    Mark unread
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={<Inbox />} title={filter === "unread" ? "No unread notifications" : "No notifications"}>You&apos;re all caught up.</EmptyState>
        )}
      </Panel>
    </div>
  );
}
