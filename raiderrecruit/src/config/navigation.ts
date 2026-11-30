import type { LucideIcon } from "lucide-react";
import {
  BarChart3, Bell, BookOpen, CalendarDays, ClipboardList, Clapperboard, Database, Film, GraduationCap,
  Kanban, LayoutDashboard, Mail, MailCheck, Map as MapIcon, Megaphone, School, Send, Settings, Share2,
  ShieldCheck, Tent, UserRound, Users, Workflow,
} from "lucide-react";

/** live = implemented; partial = usable preview; preview = planned module page. */
export type ModuleStatus = "live" | "partial" | "preview";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  status: ModuleStatus;
  /** Development phase that delivers the full module. */
  phase: number;
  /** Module id for preview pages (see src/config/modules.ts). */
  moduleId?: string;
}

export interface NavGroup {
  label: string | null;
  items: NavItem[];
}

/**
 * Student navigation: five tabs, nothing else. Planned modules are listed
 * under Me ("Coming soon") instead of crowding the menu.
 */
export const ATHLETE_NAV: NavGroup[] = [
  {
    label: null,
    items: [
      { href: "/athlete", label: "Home", icon: LayoutDashboard, status: "live", phase: 1 },
      { href: "/athlete/roadmap", label: "Plan", icon: MapIcon, status: "live", phase: 2 },
      { href: "/athlete/tracker", label: "Schools", icon: School, status: "live", phase: 3 },
      { href: "/athlete/email", label: "Email", icon: Mail, status: "live", phase: 6 },
      { href: "/athlete/me", label: "Me", icon: UserRound, status: "live", phase: 1 },
    ],
  },
];

/** Extra student tools, shown under Me → More. No href = still planned. */
export const ATHLETE_MORE: { label: string; icon: LucideIcon; href?: string }[] = [
  { label: "College Finder", icon: School, href: "/athlete/colleges" },
  { label: "Camps", icon: Tent, href: "/athlete/camps" },
  { label: "Highlight Lab", icon: Film, href: "/athlete/highlights" },
  { label: "Calendar", icon: CalendarDays, href: "/athlete/calendar" },
  { label: "Eligibility", icon: ShieldCheck, href: "/athlete/eligibility" },
  { label: "Resources", icon: BookOpen, href: "/athlete/resources" },
  { label: "Social Media", icon: Share2, href: "/athlete/social" },
];

export const COORDINATOR_NAV: NavGroup[] = [
  {
    label: null,
    items: [
      { href: "/coordinator", label: "Overview", icon: LayoutDashboard, status: "live", phase: 1 },
      { href: "/coordinator/athletes", label: "Athletes", icon: Users, status: "live", phase: 1 },
      { href: "/coordinator/pipeline", label: "Recruiting Pipeline", icon: Workflow, status: "live", phase: 3 },
    ],
  },
  {
    label: "Program",
    items: [
      { href: "/coordinator/assignments", label: "Assignments", icon: ClipboardList, status: "live", phase: 2 },
      { href: "/coordinator/announcements", label: "Announcements", icon: Megaphone, status: "live", phase: 4 },
      { href: "/coordinator/notifications", label: "Notification Center", icon: Bell, status: "live", phase: 4 },
    ],
  },
  {
    label: "Recruiting Data",
    items: [
      { href: "/coordinator/colleges", label: "College Database", icon: Database, status: "live", phase: 5 },
      { href: "/coordinator/outreach", label: "Send to Colleges", icon: Send, status: "live", phase: 6 },
      { href: "/coordinator/email", label: "Email Management", icon: MailCheck, status: "live", phase: 6 },
      { href: "/coordinator/highlights", label: "Highlight Reviews", icon: Clapperboard, status: "live", phase: 7 },
      { href: "/coordinator/camps", label: "Camps", icon: Tent, status: "live", phase: 8 },
    ],
  },
  {
    label: "Library & Reports",
    items: [
      { href: "/coordinator/resources", label: "Resources", icon: GraduationCap, status: "live", phase: 7 },
      { href: "/coordinator/reports", label: "Reports", icon: BarChart3, status: "live", phase: 9 },
      { href: "/coordinator/settings", label: "Settings", icon: Settings, status: "live", phase: 1 },
    ],
  },
];

/** Primary destinations shown in the mobile bottom bar (the rest live under "More"). */
export const ATHLETE_MOBILE = ["/athlete", "/athlete/roadmap", "/athlete/tracker", "/athlete/email", "/athlete/me"];
export const COORDINATOR_MOBILE = ["/coordinator", "/coordinator/athletes", "/coordinator/pipeline", "/coordinator/notifications"];

export function flatNav(groups: NavGroup[]): NavItem[] {
  return groups.flatMap((g) => g.items);
}

export function isActive(pathname: string, href: string, root: string): boolean {
  if (href === root) return pathname === root;
  return pathname === href || pathname.startsWith(`${href}/`);
}
