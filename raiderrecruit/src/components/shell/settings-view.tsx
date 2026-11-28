"use client";

import { Database, FlaskConical, History, LogOut, Monitor, Moon, Palette, RotateCcw, ShieldCheck, Sun } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BrandMark, Wordmark } from "@/components/brand/wordmark";
import { Badge, DemoTag } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/segmented";
import { useToast } from "@/components/ui/toast";
import { branding } from "@/config/branding";
import { resetDemo, signOut } from "@/lib/data/actions";
import { formatDate, timeAgo } from "@/lib/dates";
import { useTheme, type ThemePreference } from "@/lib/theme";
import { useConsole } from "./console";

export function SettingsView() {
  const { kind, user, state } = useConsole();
  const { preference, setPreference } = useTheme();
  const toast = useToast();
  const router = useRouter();
  const [confirmReset, setConfirmReset] = useState(false);

  const reset = () => {
    resetDemo();
    setConfirmReset(false);
    toast("Demo data restored to its original state", "info");
  };

  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow="Account" title="Settings" />
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel>
          <PanelHeader title="Appearance" icon={<Palette />} description="Light, dark, or match your device." />
          <PanelBody>
            <Segmented<ThemePreference>
              label="Theme"
              value={preference}
              onChange={setPreference}
              options={[
                { id: "light", label: "Light", icon: <Sun aria-hidden /> },
                { id: "dark", label: "Dark", icon: <Moon aria-hidden /> },
                { id: "system", label: "System", icon: <Monitor aria-hidden /> },
              ]}
            />
            <p className="mt-3 text-[0.8125rem] text-muted">Saved on this device.</p>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="Account" icon={<ShieldCheck />} action={<DemoTag label="Demo account" />} />
          <PanelBody className="space-y-3 text-sm">
            <dl className="grid grid-cols-[120px_1fr] gap-y-2">
              <dt className="text-muted">Name</dt><dd className="font-medium text-ink">{user.displayName}</dd>
              <dt className="text-muted">Role</dt><dd className="font-medium text-ink">{user.role === "coordinator" ? "Recruiting Coordinator" : "Student-Athlete"}</dd>
              <dt className="text-muted">Email</dt><dd className="truncate font-medium text-ink">{user.email} <span className="text-[0.75rem] text-subtle">(fictional)</span></dd>
            </dl>
            <p className="text-[0.8125rem] text-muted">Secure school-account sign-in will replace demo accounts after district approval.</p>
            <Button variant="secondary" onClick={() => { signOut(); router.push("/"); }}><LogOut aria-hidden />Sign out</Button>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="Notification preferences" description="Choose how you'll be reminded." action={<Badge tone="neutral">Phase 4</Badge>} />
          <PanelBody className="space-y-4">
            <Switch label="In-app notifications" description="Always on in demo mode." checked onChange={() => {}} disabled />
            <Switch label="Email notifications" description="Not connected. Requires a district-approved email provider." checked={false} onChange={() => {}} disabled />
            <Switch label="Mobile push notifications" description="Not connected. Arrives with app installation support." checked={false} onChange={() => {}} disabled />
            <Switch label="Quiet hours" description="Planned: no reminders late at night or during school hours." checked={false} onChange={() => {}} disabled />
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="Demo data" icon={<FlaskConical />} description="Fictional data stored only in this browser." />
          <PanelBody className="space-y-3 text-sm text-muted">
            <p>
              Demo mode saves your changes in this browser&apos;s local storage so you can try onboarding, profile editing and notifications. It is <span className="font-semibold text-ink">not secure storage</span>: it isn&apos;t encrypted, doesn&apos;t sync across devices, and anyone using this browser can see it.
            </p>
            <p>Initialized {timeAgo(state.seededAt)}. {state.athletes.length} fictional athletes, {state.contacts.length} sample contact records.</p>
            {confirmReset ? (
              <div className="flex flex-wrap items-center gap-2 rounded-md border border-danger/30 bg-danger-soft p-3">
                <span className="mr-auto font-medium text-danger">Erase all demo changes and restore the original data?</span>
                <Button variant="ghost" size="sm" onClick={() => setConfirmReset(false)}>Cancel</Button>
                <Button variant="danger" size="sm" onClick={reset} data-testid="confirm-reset">Reset</Button>
              </div>
            ) : (
              <Button variant="danger" onClick={() => setConfirmReset(true)} data-testid="reset-demo"><RotateCcw aria-hidden />Reset demo data</Button>
            )}
          </PanelBody>
        </Panel>

        {kind === "coordinator" ? (
          <>
            <Panel>
              <PanelHeader title="School branding" icon={<Palette />} action={<Badge tone="warning">Temporary</Badge>} />
              <PanelBody className="space-y-4 text-sm">
                <div className="flex flex-wrap items-center gap-4 rounded-md border border-line bg-surface-2 p-4">
                  <Wordmark tagline />
                  <div className="ml-auto flex items-center gap-2 rounded-md bg-navy-900 p-2.5"><BrandMark size={28} /><span className="text-[0.75rem] text-steel-300">App icon</span></div>
                </div>
                <dl className="grid grid-cols-[120px_1fr] gap-y-2">
                  <dt className="text-muted">Application</dt><dd className="font-medium text-ink">{branding.appName}</dd>
                  <dt className="text-muted">School</dt><dd className="font-medium text-ink">{branding.schoolName}</dd>
                  <dt className="text-muted">Tagline</dt><dd className="font-medium text-ink">{branding.tagline}</dd>
                  <dt className="text-muted">Time zone</dt><dd className="font-medium text-ink">{branding.timeZone}</dd>
                </dl>
                <p className="text-[0.8125rem] text-muted">
                  The RaiderRecruit wordmark is a temporary placeholder, not an official school logo. Approved artwork and colors can be configured in <code className="rounded bg-surface-3 px-1 py-0.5 text-[0.75rem]">src/config/branding.ts</code> and the theme tokens without code changes elsewhere. In-app branding controls are planned.
                </p>
              </PanelBody>
            </Panel>

            <Panel>
              <PanelHeader title="Administrative activity" icon={<History />} description="Sensitive actions are recorded. Demo entries are stored in this browser." action={<DemoTag />} />
              <PanelBody>
                <ul className="divide-y divide-line text-sm">
                  {state.audit.slice(0, 8).map((e) => {
                    const target = e.targetAthleteId ? state.athletes.find((a) => a.id === e.targetAthleteId) : null;
                    const actor = state.users.find((u) => u.id === e.actorUserId);
                    return (
                      <li key={e.id} className="flex items-start justify-between gap-3 py-2 first:pt-0">
                        <div className="min-w-0">
                          <p className="font-medium text-ink">{e.detail}{target ? ` — ${target.basic.firstName} ${target.basic.lastName}` : ""}</p>
                          <p className="text-[0.75rem] text-subtle"><code>{e.action}</code> · {actor?.displayName ?? "System"}</p>
                        </div>
                        <span className="shrink-0 text-[0.75rem] text-subtle">{formatDate(e.at, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>
                      </li>
                    );
                  })}
                </ul>
              </PanelBody>
            </Panel>

            <Panel className="lg:col-span-2">
              <PanelHeader title="Connected services" icon={<Database />} description="Nothing external is connected in demo mode." />
              <PanelBody>
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    ["Authentication & database", "Supabase (PostgreSQL) or district-approved equivalent", "Phase 2+"],
                    ["Email delivery", "District-approved provider with delegated authorization", "Phase 6"],
                    ["Push notifications", "Web push (VAPID) after PWA support", "Phase 4"],
                    ["College & camp data", "Verified sources with review dates", "Phase 5 / 8"],
                  ].map(([t, d, p]) => (
                    <li key={t} className="rounded-md border border-line p-3">
                      <div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold text-ink">{t}</p><Badge tone="muted">Not connected</Badge></div>
                      <p className="mt-1 text-[0.8125rem] text-muted">{d}</p>
                      <p className="mt-1 text-[0.75rem] text-subtle">{p}</p>
                    </li>
                  ))}
                </ul>
              </PanelBody>
            </Panel>
          </>
        ) : null}
      </div>
    </div>
  );
}
