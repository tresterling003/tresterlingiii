import { branding } from "@/config/branding";

const DAY = 86_400_000;

/** Calendar date (YYYY-MM-DD) in the program's time zone. */
export function todayISO(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: branding.timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
}

function parseDay(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return Date.UTC(y!, m! - 1, d!);
}

export function addDays(iso: string, days: number): string {
  return new Date(parseDay(iso) + days * DAY).toISOString().slice(0, 10);
}

/** Whole days from a to b (b - a), ignoring time of day. */
export function daysBetween(a: string, b: string): number {
  return Math.round((parseDay(b) - parseDay(a)) / DAY);
}

export function formatDate(iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }): string {
  if (!iso) return "—";
  // Date-only strings are calendar dates: format them in UTC so they never shift.
  const isDateOnly = iso.length === 10;
  const d = isDateOnly ? new Date(parseDay(iso)) : new Date(iso);
  return new Intl.DateTimeFormat("en-US", { ...opts, timeZone: isDateOnly ? "UTC" : branding.timeZone }).format(d);
}

export function formatDateLong(iso: string | null | undefined): string {
  return formatDate(iso, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}

/** "Due today", "Due tomorrow", "Due in 5 days", "3 days overdue". */
export function dueLabel(dueOn: string, today: string): string {
  const d = daysBetween(today, dueOn);
  if (d === 0) return "Due today";
  if (d === 1) return "Due tomorrow";
  if (d > 1) return `Due in ${d} days`;
  if (d === -1) return "1 day overdue";
  return `${-d} days overdue`;
}

/** "Just now", "5 min ago", "3 hr ago", "2 days ago", or a date. */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const diff = now.getTime() - new Date(iso).getTime();
  const min = Math.round(diff / 60_000);
  if (min < 1) return "Just now";
  if (min < 60) return `${min} min ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr} hr ago`;
  const days = Math.round(hr / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;
  return formatDate(iso, { month: "short", day: "numeric" });
}

export function greeting(now: Date = new Date()): string {
  const h = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: branding.timeZone }).format(now));
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}
