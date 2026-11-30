"use client";

import { Database, FlaskConical, History, LogOut, Monitor, Moon, Palette, RotateCcw, ShieldCheck, Smartphone, Sun } from "lucide-react";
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
import { resetDemo } from "@/lib/data/actions";
import { changePassword, deleteAccount } from "@/lib/data/accounts";
import { useAppMode, useDemoSession } from "@/lib/demo/use-store";
import { openInstallHelp } from "./install-prompt";
import { liveChangeEmail, liveChangePassword, liveDeleteAccount } from "@/lib/live/client";
import { logOutEverywhere } from "@/lib/live/session-actions";
import { Field, Input } from "@/components/ui/form";
import { formatDate, timeAgo } from "@/lib/dates";
import { useTheme, type ThemePreference } from "@/lib/theme";
import { CoachesPanel, JoinCodesPanel } from "@/components/admin/roster-tools";
import { useConsole } from "./console";

export function SettingsView() {
  const { kind, user, state } = useConsole();
  const live = useAppMode() === "live";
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

        <AccountPanel />

        <Panel>
          <PanelHeader title="Home screen app" description="Open RaiderRecruit from an icon instead of a link." />
          <PanelBody>
            <Button variant="secondary" onClick={openInstallHelp} data-testid="install-help"><Smartphone aria-hidden />Show me how</Button>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="Notification preferences" description="Choose how you'll be reminded." />
          <PanelBody className="space-y-4">
            <Switch label="In-app notifications" description="Always on." checked onChange={() => {}} disabled />
            <Switch label="Email notifications" description="Not connected. Requires a district-approved email provider." checked={false} onChange={() => {}} disabled />
            <Switch label="Mobile push notifications" description="Not connected. Arrives with app installation support." checked={false} onChange={() => {}} disabled />
            <Switch label="Quiet hours" description="Planned: no reminders late at night or during school hours." checked={false} onChange={() => {}} disabled />
          </PanelBody>
        </Panel>

        {kind === "coordinator" ? (
          <Panel className="lg:col-span-2">
            <PanelHeader title="Team & coaches" description={live ? `${state.program?.name ?? "Your program"}. Players join with the team code; your staff join with the coach code.` : "How people join the real app."} />
            <PanelBody className="grid gap-6 lg:grid-cols-2">
              <JoinCodesPanel />
              <div>
                <p className="mb-2 text-[0.75rem] font-semibold uppercase tracking-wide text-muted">Coaches</p>
                <CoachesPanel />
                {live && !user.isOwner ? <p className="mt-2 text-[0.8125rem] text-muted">Only the coach who set up the program can remove coaches.</p> : null}
              </div>
            </PanelBody>
          </Panel>
        ) : null}

        {!live ? <Panel>
          <PanelHeader title="Demo data" icon={<FlaskConical />} description="Fictional data stored only in this browser." />
          <PanelBody className="space-y-3 text-sm text-muted">
            <p>
              Demo mode saves your changes in this browser&apos;s local storage so you can try onboarding, profile editing and notifications. It is <span className="font-semibold text-ink">not secure storage</span>: it isn&apos;t encrypted, doesn&apos;t sync across devices, and anyone using this browser can see it.
            </p>
            <p>Initialized {timeAgo(state.seededAt)}. {state.athletes.length} fictional athletes, {state.contacts.length} sample contact records.</p>
            {confirmReset ? (
              <div className="flex flex-wrap items-center gap-2 rounded-md border border-danger/30 bg-danger-soft p-3">
                <span className="mr-auto font-medium text-danger">Erase all changes on this device, including accounts created here, and restore the original demo data?</span>
                <Button variant="ghost" size="sm" onClick={() => setConfirmReset(false)}>Cancel</Button>
                <Button variant="danger" size="sm" onClick={reset} data-testid="confirm-reset">Reset</Button>
              </div>
            ) : (
              <Button variant="danger" onClick={() => setConfirmReset(true)} data-testid="reset-demo"><RotateCcw aria-hidden />Reset demo data</Button>
            )}
          </PanelBody>
        </Panel> : null}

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
              <PanelHeader title="Connected services" icon={<Database />} description={live ? "What this app uses." : "Nothing external is connected in demo mode."} />
              <PanelBody>
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {([
                    ["Sign-in & database", live ? "Secure accounts and a shared PostgreSQL database (Neon, through Vercel)" : "Shared PostgreSQL database with secure sign-in", live],
                    ["Coach lookup", "Reads official athletics staff pages for current coaches", true],
                    ["Email delivery", "Athletes send from their own school email (copy or open in mail app). Direct sending needs a district-approved provider.", false],
                    ["Push notifications", "In-app notifications work now. Phone push alerts need app installation support.", false],
                  ] as [string, string, boolean][]).map(([t, d, on]) => (
                    <li key={t} className="rounded-md border border-line p-3">
                      <div className="flex items-center justify-between gap-2"><p className="text-sm font-semibold text-ink">{t}</p><Badge tone={on ? "success" : "muted"}>{on ? "Connected" : "Not connected"}</Badge></div>
                      <p className="mt-1 text-[0.8125rem] text-muted">{d}</p>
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

function AccountPanel() {
  const { user } = useConsole();
  const session = useDemoSession();
  const router = useRouter();
  const toast = useToast();
  const live = session?.mode === "live";
  const device = session?.mode === "device" || live;
  const [pw, setPw] = useState({ current: "", next: "" });
  const [pwError, setPwError] = useState<string | null>(null);
  const [em, setEm] = useState({ email: "", password: "" });
  const [emError, setEmError] = useState<string | null>(null);
  const submitEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await liveChangeEmail(em.email, em.password);
    if (!r.ok) return setEmError(r.error);
    setEm({ email: "", password: "" });
    setEmError(null);
    toast("Email changed. Use it next time you log in.");
  };
  const [del, setDel] = useState<string | null>(null);
  const [delError, setDelError] = useState<string | null>(null);

  const submitPw = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = live ? await liveChangePassword(pw.current, pw.next) : await changePassword(user.id, pw.current, pw.next);
    if (!r.ok) return setPwError(r.error);
    setPw({ current: "", next: "" });
    setPwError(null);
    toast("Password changed");
  };
  const submitDelete = async () => {
    const r = live ? await liveDeleteAccount(del ?? "") : await deleteAccount(user.id, del ?? "");
    if (!r.ok) return setDelError(r.error);
    toast("Your account and its data were deleted", "info");
    router.push("/");
  };

  return (
    <Panel id="account" className="scroll-mt-24">
      <PanelHeader title="Account" icon={<ShieldCheck />} action={live ? <Badge tone="success">Signed in</Badge> : device ? <Badge tone="primary">Saved on this device</Badge> : <DemoTag label="Demo account" />} />
      <PanelBody className="space-y-4 text-sm">
        <dl className="grid grid-cols-[120px_1fr] gap-y-2">
          <dt className="text-muted">Name</dt><dd className="font-medium text-ink">{user.displayName}</dd>
          <dt className="text-muted">Role</dt><dd className="font-medium text-ink">{user.role === "coordinator" ? "Recruiting Coordinator" : "Student-Athlete"}</dd>
          <dt className="text-muted">Email</dt><dd className="truncate font-medium text-ink">{user.email}{device ? null : <span className="text-[0.75rem] text-subtle"> (fictional)</span>}</dd>
        </dl>
        <p className="text-[0.8125rem] text-muted">
          {live
            ? "Your account works on any device. Your password is stored only as a secure hash."
            : device
              ? "This account is saved in this browser only. Secure school-account sign-in, which works on every device, will replace it after district approval."
              : "Secure school-account sign-in will replace demo accounts after district approval."}
        </p>
        <Button variant="secondary" onClick={async () => { await logOutEverywhere(); router.push("/"); }}><LogOut aria-hidden />Log out</Button>

        {live ? (
          <form onSubmit={submitEmail} noValidate className="space-y-3 border-t border-line pt-4" data-testid="change-email">
            <p className="font-semibold text-ink">Change email</p>
            <p className="text-[0.8125rem] text-muted">You log in with it{user.role === "athlete" ? ", and it's the email at the bottom of your recruiting emails" : ""}.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="New email" htmlFor="em-email"><Input id="em-email" type="email" inputMode="email" autoComplete="email" value={em.email} onChange={(e) => setEm((x) => ({ ...x, email: e.target.value }))} /></Field>
              <Field label="Your password" htmlFor="em-password"><Input id="em-password" type="password" autoComplete="current-password" value={em.password} onChange={(e) => setEm((x) => ({ ...x, password: e.target.value }))} /></Field>
            </div>
            {emError ? <p role="alert" className="text-[0.8125rem] font-medium text-danger">{emError}</p> : null}
            <Button type="submit" variant="secondary" size="sm" disabled={!em.email || !em.password}>Update email</Button>
          </form>
        ) : null}

        {device ? (
          <>
            <form onSubmit={submitPw} noValidate className="space-y-3 border-t border-line pt-4">
              <p className="font-semibold text-ink">Change password</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Current password" htmlFor="pw-current"><Input id="pw-current" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw((x) => ({ ...x, current: e.target.value }))} /></Field>
                <Field label="New password" htmlFor="pw-next"><Input id="pw-next" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw((x) => ({ ...x, next: e.target.value }))} /></Field>
              </div>
              {pwError ? <p role="alert" className="text-[0.8125rem] font-medium text-danger">{pwError}</p> : null}
              <Button type="submit" variant="secondary" size="sm" disabled={!pw.current || !pw.next}>Update password</Button>
            </form>
            <div className="space-y-2 border-t border-line pt-4">
              <p className="font-semibold text-ink">Delete account</p>
              <p className="text-[0.8125rem] text-muted">{live ? "Permanently removes your account and everything in it." : "Permanently removes your account and everything in it from this device."}</p>
              {del === null ? (
                <Button variant="danger" size="sm" onClick={() => setDel("")}>Delete my account</Button>
              ) : (
                <div className="space-y-2 rounded-md border border-danger/30 bg-danger-soft p-3">
                  <Field label="Enter your password to confirm" htmlFor="del-pw"><Input id="del-pw" type="password" autoComplete="current-password" value={del} onChange={(e) => setDel(e.target.value)} /></Field>
                  {delError ? <p role="alert" className="text-[0.8125rem] font-medium text-danger">{delError}</p> : null}
                  <div className="flex gap-2">
                    <Button variant="ghost" size="sm" onClick={() => { setDel(null); setDelError(null); }}>Cancel</Button>
                    <Button variant="danger" size="sm" onClick={submitDelete} disabled={!del}>Delete permanently</Button>
                  </div>
                </div>
              )}
            </div>
          </>
        ) : null}
      </PanelBody>
    </Panel>
  );
}
