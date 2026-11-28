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

export const ATHLETE_NAV: NavGroup[] = [
  {
    label: null,
    items: [
      { href: "/athlete", label: "Overview", icon: LayoutDashboard, status: "live", phase: 1 },
      { href: "/athlete/roadmap", label: "My Roadmap", icon: MapIcon, status: "preview", phase: 2, moduleId: "roadmap" },
      { href: "/athlete/profile", label: "My Profile", icon: UserRound, status: "live", phase: 1 },
    ],
  },
  {
    label: "Recruiting",
    items: [
      { href: "/athlete/colleges", label: "College Finder", icon: School, status: "preview", phase: 5, moduleId: "college-finder" },
      { href: "/athlete/tracker", label: "Recruiting Tracker", icon: Kanban, status: "partial", phase: 3, moduleId: "tracker" },
      { href: "/athlete/email", label: "Email Center", icon: Mail, status: "preview", phase: 6, moduleId: "email-center" },
    ],
  },
  {
    label: "Exposure",
    items: [
      { href: "/athlete/highlights", label: "Highlight Lab", icon: Film, status: "preview", phase: 7, moduleId: "highlight-lab" },
      { href: "/athlete/social", label: "Social Media", icon: Share2, status: "preview", phase: 7, moduleId: "social" },
      { href: "/athlete/camps", label: "Camp Finder", icon: Tent, status: "preview", phase: 8, moduleId: "camp-finder" },
    ],
  },
  {
    label: "Planning",
    items: [
      { href: "/athlete/calendar", label: "Calendar", icon: CalendarDays, status: "preview", phase: 8, moduleId: "calendar" },
      { href: "/athlete/eligibility", label: "Eligibility", icon: ShieldCheck, status: "preview", phase: 9, moduleId: "eligibility" },
      { href: "/athlete/resources", label: "Resources", icon: BookOpen, status: "preview", phase: 7, moduleId: "resources" },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/athlete/notifications", label: "Notifications", icon: Bell, status: "live", phase: 1 },
      { href: "/athlete/settings", label: "Settings", icon: Settings, status: "live", phase: 1 },
    ],
  },
];

export const COORDINATOR_NAV: NavGroup[] = [
  {
    label: null,
    items: [
      { href: "/coordinator", label: "Overview", icon: LayoutDashboard, status: "live", phase: 1 },
      { href: "/coordinator/athletes", label: "Athletes", icon: Users, status: "live", phase: 1 },
      { href: "/coordinator/pipeline", label: "Recruiting Pipeline", icon: Workflow, status: "partial", phase: 3, moduleId: "admin-pipeline" },
    ],
  },
  {
    label: "Program",
    items: [
      { href: "/coordinator/assignments", label: "Assignments", icon: ClipboardList, status: "preview", phase: 2, moduleId: "admin-assignments" },
      { href: "/coordinator/announcements", label: "Announcements", icon: Megaphone, status: "preview", phase: 4, moduleId: "admin-announcements" },
      { href: "/coordinator/notifications", label: "Notification Center", icon: Send, status: "preview", phase: 4, moduleId: "admin-notifications" },
    ],
  },
  {
    label: "Recruiting Data",
    items: [
      { href: "/coordinator/colleges", label: "College Database", icon: Database, status: "preview", phase: 5, moduleId: "admin-colleges" },
      { href: "/coordinator/email", label: "Email Management", icon: MailCheck, status: "preview", phase: 6, moduleId: "admin-email" },
      { href: "/coordinator/highlights", label: "Highlight Reviews", icon: Clapperboard, status: "preview", phase: 7, moduleId: "admin-highlights" },
      { href: "/coordinator/camps", label: "Camps", icon: Tent, status: "preview", phase: 8, moduleId: "admin-camps" },
    ],
  },
  {
    label: "Library & Reports",
    items: [
      { href: "/coordinator/resources", label: "Resources", icon: GraduationCap, status: "preview", phase: 7, moduleId: "admin-resources" },
      { href: "/coordinator/reports", label: "Reports", icon: BarChart3, status: "preview", phase: 9, moduleId: "admin-reports" },
      { href: "/coordinator/settings", label: "Settings", icon: Settings, status: "live", phase: 1 },
    ],
  },
];

/** Primary destinations shown in the mobile bottom bar (the rest live under "More"). */
export const ATHLETE_MOBILE = ["/athlete", "/athlete/roadmap", "/athlete/tracker", "/athlete/profile"];
export const COORDINATOR_MOBILE = ["/coordinator", "/coordinator/athletes", "/coordinator/pipeline", "/coordinator/notifications"];

export function flatNav(groups: NavGroup[]): NavItem[] {
  return groups.flatMap((g) => g.items);
}

export function isActive(pathname: string, href: string, root: string): boolean {
  if (href === root) return pathname === root;
  return pathname === href || pathname.startsWith(`${href}/`);
}
