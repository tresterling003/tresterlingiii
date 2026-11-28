import { FlaskConical, GraduationCap, HandCoins, Route, ShieldCheck } from "lucide-react";
import { Wordmark } from "@/components/brand/wordmark";
import { DemoAccess } from "@/components/shell/demo-access";
import { branding } from "@/config/branding";

export default function LoginPage() {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      {/* Brand panel */}
      <aside className="relative overflow-hidden bg-navy-900 text-white">
        <div className="console-stripe absolute inset-x-0 top-0 h-[3px]" aria-hidden />
        <FieldLines />
        <div className="relative flex h-full flex-col px-6 py-8 sm:px-10 lg:px-14 lg:py-12">
          <Wordmark tone="onDark" size="md" />
          <div className="mt-8 max-w-xl sm:mt-10 lg:mt-auto">
            <p className="eyebrow text-royal-300">{branding.programName}</p>
            <h1 className="mt-3 font-display text-[2.5rem] uppercase leading-[0.95] sm:text-[3.25rem]">
              Get Prepared.<br />Get Evaluated.<br /><span className="text-royal-300">Get Recruited.</span>
            </h1>
            <p className="mt-5 max-w-md text-[0.9375rem] leading-relaxed text-steel-300">
              Your recruiting coordinator, available 24/7. A clear plan from freshman year through signing day — with the tools to research programs, contact coaches and track every conversation.
            </p>
          </div>
          <ul className="mt-10 hidden max-w-xl gap-x-6 gap-y-4 text-sm sm:grid sm:grid-cols-2 lg:mb-2">
            <ValueProp icon={<HandCoins />} title="Free for every athlete" body="No subscriptions, ads or paid exposure packages." />
            <ValueProp icon={<Route />} title="A plan for every grade" body="Know exactly what to do next, every week." />
            <ValueProp icon={<ShieldCheck />} title="Private by default" body="You control what any future public profile shows." />
            <ValueProp icon={<GraduationCap />} title="Built for our program" body={`Made for ${branding.schoolName} football.`} />
          </ul>
        </div>
      </aside>

      {/* Sign-in panel */}
      <main id="main" className="flex items-start justify-center bg-bg px-4 py-10 sm:px-8 lg:items-center lg:py-12">
        <div className="w-full max-w-[440px] animate-fade-up">
          <h2 className="font-display text-[1.75rem] uppercase text-ink">Sign in</h2>
          <p className="mt-1 text-sm text-muted">{branding.schoolName} · {branding.location}</p>

          <div className="mt-6 rounded-lg border border-line bg-surface p-4 shadow-1">
            <button
              type="button"
              disabled
              aria-describedby="school-signin-note"
              className="flex h-11 w-full items-center justify-center gap-2 rounded-md border border-line-strong bg-surface-2 text-sm font-semibold text-muted"
            >
              <ShieldCheck className="size-4" aria-hidden />
              Sign in with school account
            </button>
            <p id="school-signin-note" className="mt-2.5 text-[0.8125rem] text-muted">
              <span className="font-semibold text-ink">Not connected yet.</span> Secure school-account sign-in will be enabled after district approval. RaiderRecruit will never ask for your school email password.
            </p>
          </div>

          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-line" />
            <span className="eyebrow inline-flex items-center gap-1.5 text-warning"><FlaskConical className="size-3.5" aria-hidden />Demonstration access</span>
            <div className="h-px flex-1 bg-line" />
          </div>

          <DemoAccess />

          <p className="mt-6 rounded-md border border-warning/30 bg-warning-soft px-3.5 py-3 text-[0.8125rem] leading-relaxed text-ink">
            <span className="font-semibold">Demo mode:</span> every athlete, coach and school is fictional. Changes are saved only in this browser. No emails or notifications are sent. Please don&apos;t enter real student information.
          </p>
        </div>
      </main>
    </div>
  );
}

function ValueProp({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-md bg-white/[0.07] text-royal-300 [&_svg]:size-4">{icon}</span>
      <span>
        <span className="block font-semibold text-white">{title}</span>
        <span className="block text-steel-300">{body}</span>
      </span>
    </li>
  );
}

/** Subtle yard-line texture for the brand panel. */
function FieldLines() {
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.07]" aria-hidden preserveAspectRatio="none">
      <defs>
        <pattern id="yard" width="120" height="48" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0" x2="0" y2="48" stroke="white" strokeWidth="2" />
          <line x1="60" y1="20" x2="60" y2="28" stroke="white" strokeWidth="2" />
          <line x1="30" y1="22" x2="30" y2="26" stroke="white" strokeWidth="1.5" />
          <line x1="90" y1="22" x2="90" y2="26" stroke="white" strokeWidth="1.5" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#yard)" />
    </svg>
  );
}
