/**
 * Single-file shareable preview of RaiderRecruit (demo mode).
 * Renders the same page components as the Next.js app with a hash router.
 * Build: npm run build:preview  →  preview/dist/index.html
 */
import "../src/app/globals.css";
import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import LoginPage from "@/app/page";
import NotFound from "@/app/not-found";
import { ToastProvider } from "@/components/ui/toast";
import { InstallPrompt } from "@/components/shell/install-prompt";
import { AthleteConsoleLayout, AthleteFocusLayout, CoordinatorConsoleLayout } from "@/components/shell/consoles";
import { AthleteDetail } from "@/components/admin/athlete-detail";
import AthleteHome from "@/app/athlete/page";
import AthleteRoadmap from "@/app/athlete/roadmap/page";
import AthleteProfile from "@/app/athlete/profile/page";
import AthleteColleges from "@/app/athlete/colleges/page";
import AthleteTracker from "@/app/athlete/tracker/page";
import AthleteEmail from "@/app/athlete/email/page";
import AthleteHighlights from "@/app/athlete/highlights/page";
import AthleteSocial from "@/app/athlete/social/page";
import AthleteCamps from "@/app/athlete/camps/page";
import AthleteCalendar from "@/app/athlete/calendar/page";
import AthleteEligibility from "@/app/athlete/eligibility/page";
import AthleteResources from "@/app/athlete/resources/page";
import AthleteNotifications from "@/app/athlete/notifications/page";
import AthleteSettings from "@/app/athlete/settings/page";
import AthleteMe from "@/app/athlete/me/page";
import AthleteStats from "@/app/athlete/stats/page";
import Onboarding from "@/app/onboarding/page";
import CoordHome from "@/app/coordinator/page";
import CoordAthletes from "@/app/coordinator/athletes/page";
import CoordPipeline from "@/app/coordinator/pipeline/page";
import CoordAssignments from "@/app/coordinator/assignments/page";
import CoordAnnouncements from "@/app/coordinator/announcements/page";
import CoordNotifications from "@/app/coordinator/notifications/page";
import CoordColleges from "@/app/coordinator/colleges/page";
import CoordEmail from "@/app/coordinator/email/page";
import CoordHighlights from "@/app/coordinator/highlights/page";
import CoordCamps from "@/app/coordinator/camps/page";
import CoordResources from "@/app/coordinator/resources/page";
import CoordReports from "@/app/coordinator/reports/page";
import CoordSettings from "@/app/coordinator/settings/page";
import { useLocation } from "./router";

const ATHLETE: Record<string, () => ReactNode> = {
  "/athlete": AthleteHome, "/athlete/roadmap": AthleteRoadmap, "/athlete/profile": AthleteProfile,
  "/athlete/colleges": AthleteColleges, "/athlete/tracker": AthleteTracker, "/athlete/email": AthleteEmail,
  "/athlete/highlights": AthleteHighlights, "/athlete/social": AthleteSocial, "/athlete/camps": AthleteCamps,
  "/athlete/calendar": AthleteCalendar, "/athlete/eligibility": AthleteEligibility, "/athlete/resources": AthleteResources,
  "/athlete/notifications": AthleteNotifications, "/athlete/settings": AthleteSettings, "/athlete/me": AthleteMe, "/athlete/stats": AthleteStats,
};
const COORDINATOR: Record<string, () => ReactNode> = {
  "/coordinator": CoordHome, "/coordinator/athletes": CoordAthletes, "/coordinator/pipeline": CoordPipeline,
  "/coordinator/assignments": CoordAssignments, "/coordinator/announcements": CoordAnnouncements,
  "/coordinator/notifications": CoordNotifications, "/coordinator/colleges": CoordColleges, "/coordinator/email": CoordEmail,
  "/coordinator/highlights": CoordHighlights, "/coordinator/camps": CoordCamps, "/coordinator/resources": CoordResources,
  "/coordinator/reports": CoordReports, "/coordinator/settings": CoordSettings,
};

function App() {
  const { path } = useLocation();
  if (path === "/") return <LoginPage />;
  if (path === "/onboarding") return <AthleteFocusLayout><Onboarding /></AthleteFocusLayout>;
  const AthletePage = ATHLETE[path];
  if (AthletePage) return <AthleteConsoleLayout><AthletePage key={path} /></AthleteConsoleLayout>;
  const CoordPage = COORDINATOR[path];
  if (CoordPage) return <CoordinatorConsoleLayout><CoordPage key={path} /></CoordinatorConsoleLayout>;
  const detail = path.match(/^\/coordinator\/athletes\/([^/]+)$/);
  if (detail) return <CoordinatorConsoleLayout><AthleteDetail key={detail[1]} athleteId={detail[1]!} /></CoordinatorConsoleLayout>;
  return <NotFound />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:shadow-2" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}>
      Skip to content
    </a>
    <ToastProvider>
      <App />
      <InstallPrompt />
    </ToastProvider>
  </StrictMode>,
);
