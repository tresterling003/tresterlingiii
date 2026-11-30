"use client";

import { ClipboardList, Megaphone, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/misc";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Meter } from "@/components/ui/progress";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { useConsole } from "@/components/shell/console";
import { NotificationInbox } from "@/components/shell/notification-center";
import {
  createAssignment, deleteAnnouncement, deleteAssignment, publishAnnouncement, sendNotification, updateAssignment, type AssignmentInput,
} from "@/lib/data/program-actions";
import { useToday } from "@/lib/data/hooks";
import { addDays, dueLabel, formatDate, timeAgo } from "@/lib/dates";
import { outreachStatus } from "@/lib/logic/outreach";
import { athleteGrade, GRADE_LABELS } from "@/lib/logic/stage";
import type { Assignment, GradeLevel } from "@/lib/types";
import { cn } from "@/lib/utils";

const GRADES: GradeLevel[] = [9, 10, 11, 12];

/** Pick grades; none picked = everyone. */
export function GradePicker({ value, onChange }: { value: GradeLevel[]; onChange: (v: GradeLevel[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Who gets it">
      <button type="button" aria-pressed={!value.length} onClick={() => onChange([])} className={cn("h-9 rounded-full px-3.5 text-sm font-semibold", !value.length ? "bg-ink text-surface" : "bg-surface-3 text-ink")}>Everyone</button>
      {GRADES.map((g) => {
        const on = value.includes(g);
        return (
          <button key={g} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== g) : [...value, g].sort())} className={cn("h-9 rounded-full px-3.5 text-sm font-semibold", on ? "bg-ink text-surface" : "bg-surface-3 text-ink")}>
            {GRADE_LABELS[g]}
          </button>
        );
      })}
    </div>
  );
}

/** Where an assignment sends athletes to do it. */
export const DESTINATIONS: { href: string; label: string }[] = [
  { href: "", label: "Their plan (no specific screen)" },
  { href: "/athlete/stats", label: "Season stats" },
  { href: "/athlete/profile", label: "Profile" },
  { href: "/athlete/profile?edit=recruiting", label: "Film & social links" },
  { href: "/athlete/profile?edit=academic", label: "Academics (GPA, tests)" },
  { href: "/athlete/profile?edit=athletic", label: "Size & testing numbers" },
  { href: "/athlete/tracker?add=1", label: "Add schools" },
  { href: "/athlete/email?template=intro", label: "Email coaches (introduce yourself)" },
  { href: "/athlete/email?template=follow_up", label: "Email coaches (follow up)" },
  { href: "/athlete/highlights", label: "Send film for review" },
  { href: "/athlete/camps", label: "Camps" },
  { href: "/athlete/resources", label: "Resources" },
];

function audienceCount(grades: GradeLevel[], athletes: { basic: { gradYear: number | null } }[], today: string) {
  if (!grades.length) return athletes.length;
  return athletes.filter((a) => { const g = athleteGrade(a as never, today); return g !== null && grades.includes(g); }).length;
}

// ---------------------------------------------------------------------------
// Assignments
// ---------------------------------------------------------------------------

export function AssignmentsAdmin() {
  const { state } = useConsole();
  const today = useToday();
  const [editing, setEditing] = useState<Assignment | "new" | null>(null);
  const list = [...state.assignments].sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow="Program" title="Assignments" description="Give the team a task with a due date. Athletes see it on their Plan with a button that takes them straight to it." actions={<Button onClick={() => setEditing("new")} data-testid="new-assignment"><Plus aria-hidden />New assignment</Button>} />
      {!list.length ? (
        <Panel><EmptyState icon={<ClipboardList />} title="No assignments yet" action={<Button onClick={() => setEditing("new")}><Plus aria-hidden />New assignment</Button>}>Try &ldquo;Update your season stats by Friday.&rdquo;</EmptyState></Panel>
      ) : (
        <ul className="space-y-3" data-testid="assignment-list">
          {list.map((a) => {
            const targets = state.athletes.filter((x) => { const g = athleteGrade(x, today); return !a.gradeLevels || (g !== null && a.gradeLevels.includes(g)); });
            const done = targets.filter((x) => a.completedBy.includes(x.id));
            const pct = targets.length ? Math.round((done.length / targets.length) * 100) : 0;
            return (
              <li key={a.id}>
                <Panel>
                  <PanelBody>
                    <div className="flex flex-wrap items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-ink">{a.title}</p>
                        {a.description ? <p className="text-sm text-muted">{a.description}</p> : null}
                        <p className="mt-1 text-[0.8125rem] text-muted">Due {formatDate(a.dueOn, { month: "short", day: "numeric" })} · {dueLabel(a.dueOn, today)} · {a.gradeLevels ? a.gradeLevels.map((g) => GRADE_LABELS[g]).join(", ") : "Everyone"}</p>
                      </div>
                      <Button variant="ghost" size="sm" onClick={() => setEditing(a)}><Pencil aria-hidden />Edit</Button>
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <Meter value={pct} label={`${a.title} completion`} className="flex-1" tone={pct === 100 ? "success" : "primary"} />
                      <span className="text-sm font-semibold text-ink">{done.length}/{targets.length} done</span>
                    </div>
                    {targets.length > done.length ? (
                      <details className="mt-2 text-sm">
                        <summary className="cursor-pointer text-muted">Not done yet ({targets.length - done.length})</summary>
                        <p className="mt-1 text-ink">{targets.filter((x) => !a.completedBy.includes(x.id)).map((x) => `${x.basic.firstName} ${x.basic.lastName}`.trim()).join(", ")}</p>
                      </details>
                    ) : null}
                  </PanelBody>
                </Panel>
              </li>
            );
          })}
        </ul>
      )}
      <AssignmentSheet editing={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function AssignmentSheet({ editing, onClose }: { editing: Assignment | "new" | null; onClose: () => void }) {
  const { state, user } = useConsole();
  const today = useToday();
  const toast = useToast();
  const existing = editing && editing !== "new" ? editing : null;
  const [f, setF] = useState<AssignmentInput>({ title: "", description: "", dueOn: addDays(today, 7), gradeLevels: null, href: "" });
  const [key, setKey] = useState<string | null>(null);
  const k = existing?.id ?? (editing ? "new" : null);
  if (k !== key) {
    setKey(k);
    setF(existing ? { title: existing.title, description: existing.description, dueOn: existing.dueOn, gradeLevels: existing.gradeLevels, href: existing.href ?? "" } : { title: "", description: "", dueOn: addDays(today, 7), gradeLevels: null, href: "" });
  }
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    const input = { ...f, href: f.href || undefined };
    const r = existing ? updateAssignment(user.id, existing.id, input) : createAssignment(user.id, input);
    if (!r.ok) return setError(r.error);
    toast(existing ? "Assignment updated" : `Assigned to ${audienceCount(f.gradeLevels ?? [], state.athletes, today)} athletes`);
    setError(null);
    onClose();
  };
  return (
    <Sheet open={!!editing} onClose={onClose} title={existing ? "Edit assignment" : "New assignment"} footer={
      <div className="flex gap-2">
        {existing ? <Button variant="danger" onClick={() => { deleteAssignment(user.id, existing.id); toast("Assignment deleted", "info"); onClose(); }}><Trash2 aria-hidden />Delete</Button> : null}
        <Button className="ml-auto" onClick={save} data-testid="save-assignment">{existing ? "Save" : "Assign it"}</Button>
      </div>
    }>
      <div className="space-y-4 px-5 py-4">
        <Field label="Title" htmlFor="as-title"><Input id="as-title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Update your season stats" /></Field>
        <Field label="Instructions" htmlFor="as-desc" optional><Textarea id="as-desc" rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <Field label="Due" htmlFor="as-due"><Input id="as-due" type="date" value={f.dueOn} onChange={(e) => setF({ ...f, dueOn: e.target.value })} /></Field>
        <Field label="Where they do it" htmlFor="as-dest" hint="Their Plan shows an arrow that takes them right there.">
          <Select id="as-dest" value={f.href ?? ""} onChange={(e) => setF({ ...f, href: e.target.value })}>
            {DESTINATIONS.map((d) => <option key={d.href} value={d.href}>{d.label}</option>)}
          </Select>
        </Field>
        <div>
          <p className="mb-1.5 text-[0.8125rem] font-semibold text-ink">Who</p>
          <GradePicker value={f.gradeLevels ?? []} onChange={(g) => setF({ ...f, gradeLevels: g.length ? g : null })} />
          {!existing ? <p className="mt-2 text-[0.8125rem] text-muted">{audienceCount(f.gradeLevels ?? [], state.athletes, today)} athletes get it and a notification.</p> : null}
        </div>
        {error ? <p role="alert" className="text-sm font-semibold text-danger">{error}</p> : null}
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------
// Announcements
// ---------------------------------------------------------------------------

export function AnnouncementsAdmin() {
  const { state, user } = useConsole();
  const today = useToday();
  const toast = useToast();
  const [f, setF] = useState({ title: "", body: "", grades: [] as GradeLevel[], high: false });
  const [error, setError] = useState<string | null>(null);
  const publish = () => {
    const r = publishAnnouncement(user.id, { title: f.title, body: f.body, gradeLevels: f.grades.length ? f.grades : null, priority: f.high ? "high" : "normal" });
    if (!r.ok) return setError(r.error);
    setError(null);
    setF({ title: "", body: "", grades: [], high: false });
    toast("Announcement posted");
  };
  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow="Program" title="Announcements" description="Post to the team. Athletes see the newest one on their Home screen and get a notification." />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Panel>
          <PanelHeader title="New announcement" icon={<Megaphone />} />
          <PanelBody className="space-y-4">
            <Field label="Title" htmlFor="an-title"><Input id="an-title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Junior recruiting meeting Tuesday" /></Field>
            <Field label="Message" htmlFor="an-body"><Textarea id="an-body" rows={4} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
            <div><p className="mb-1.5 text-[0.8125rem] font-semibold text-ink">Who</p><GradePicker value={f.grades} onChange={(g) => setF({ ...f, grades: g })} /></div>
            <label className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" checked={f.high} onChange={(e) => setF({ ...f, high: e.target.checked })} className="size-4" />Important (shows in red)</label>
            {error ? <p role="alert" className="text-sm font-semibold text-danger">{error}</p> : null}
            <Button onClick={publish} data-testid="post-announcement"><Send aria-hidden />Post to {audienceCount(f.grades, state.athletes, today)} athletes</Button>
          </PanelBody>
        </Panel>
        <Panel>
          <PanelHeader title="Posted" />
          <PanelBody>
            {state.announcements.length ? (
              <ul className="divide-y divide-line" data-testid="announcement-list">
                {state.announcements.map((a) => (
                  <li key={a.id} className="flex gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-ink">{a.title} {a.priority === "high" ? <Badge tone="danger">Important</Badge> : null}</p>
                      <p className="whitespace-pre-wrap text-sm text-muted">{a.body}</p>
                      <p className="mt-1 text-[0.75rem] text-subtle">{a.author} · {a.audienceLabel} · {timeAgo(a.createdAt)}</p>
                    </div>
                    <Button variant="ghost" size="sm" aria-label={`Delete ${a.title}`} onClick={() => deleteAnnouncement(user.id, a.id)}><Trash2 aria-hidden /></Button>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">Nothing posted yet.</p>}
          </PanelBody>
        </Panel>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Notification center (send)
// ---------------------------------------------------------------------------

export function NotificationsAdmin() {
  const { state, user } = useConsole();
  const today = useToday();
  const toast = useToast();
  const [f, setF] = useState({ title: "", body: "", grades: [] as GradeLevel[], high: false, href: "", picked: [] as string[] });
  const [who, setWho] = useState<"grades" | "players">("grades");
  const [error, setError] = useState<string | null>(null);
  const athletes = useMemo(() => [...state.athletes].sort((a, b) => a.basic.lastName.localeCompare(b.basic.lastName)), [state.athletes]);
  const count = who === "players" ? f.picked.length : audienceCount(f.grades, state.athletes, today);
  // Players who finished setup but haven't reached out to a coach in 14+ days (or ever).
  const quiet = useMemo(() => state.athletes.filter((a) => {
    if (a.onboarding.status !== "complete") return false;
    const o = outreachStatus(a, athleteGrade(a, today), state.contacts, state.emails, today);
    return o.daysSinceOutreach === null || o.daysSinceOutreach >= 14;
  }).map((a) => a.id), [state.athletes, state.contacts, state.emails, today]);
  // Sent history comes from the program log (coaches only load their own inbox).
  const sent = useMemo(() => state.audit.filter((e) => e.action === "notification.send").slice(0, 30).map((e) => {
    const actor = state.users.find((u) => u.id === e.actorUserId);
    return { title: e.detail, at: e.at, by: actor?.displayName };
  }), [state.audit, state.users]);
  const send = () => {
    const r = sendNotification(user.id, { title: f.title, body: f.body, priority: f.high ? "high" : "normal", href: f.href || undefined, gradeLevels: who === "grades" && f.grades.length ? f.grades : null, athleteIds: who === "players" ? f.picked : null });
    if (!r.ok) return setError(r.error);
    setError(null);
    toast(`Sent to ${r.count} athlete${r.count === 1 ? "" : "s"}`);
    setF({ title: "", body: "", grades: [], high: false, href: "", picked: [] });
  };
  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow="Program" title="Notification Center" description="Send a reminder to the whole team, a class, or specific players. It shows in their bell and can take them straight to the task." />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Panel>
          <PanelHeader title="Send a notification" icon={<Send />} />
          <PanelBody className="space-y-4">
            <Field label="Title" htmlFor="nt-title"><Input id="nt-title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Film due Sunday night" /></Field>
            <Field label="Message" htmlFor="nt-body" optional><Textarea id="nt-body" rows={3} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
            <Field label="Tapping it opens" htmlFor="nt-dest">
              <Select id="nt-dest" value={f.href} onChange={(e) => setF({ ...f, href: e.target.value })}>
                {DESTINATIONS.map((d) => <option key={d.href} value={d.href}>{d.href ? d.label : "Their notifications"}</option>)}
              </Select>
            </Field>
            <div>
              <div className="mb-2 flex gap-2">
                {(["grades", "players"] as const).map((w) => (
                  <button key={w} type="button" aria-pressed={who === w} onClick={() => setWho(w)} className={cn("h-8 rounded-md px-3 text-sm font-semibold", who === w ? "bg-primary-soft text-primary-soft-fg" : "text-muted")}>{w === "grades" ? "By class" : "Pick players"}</button>
                ))}
              </div>
              {who === "grades" ? <GradePicker value={f.grades} onChange={(g) => setF({ ...f, grades: g })} /> : (
                <>
                <div className="mb-2 flex flex-wrap gap-2">
                  <Button variant="secondary" size="sm" data-testid="pick-quiet" onClick={() => setF({ ...f, picked: quiet })} disabled={!quiet.length}>
                    No outreach in 14+ days ({quiet.length})
                  </Button>
                  {f.picked.length ? <Button variant="ghost" size="sm" onClick={() => setF({ ...f, picked: [] })}>Clear</Button> : null}
                </div>
                <ul className="max-h-56 space-y-1 overflow-y-auto rounded-md border border-line p-2">
                  {athletes.map((a) => (
                    <li key={a.id}>
                      <label className="flex items-center gap-2 text-sm text-ink">
                        <input type="checkbox" className="size-4" checked={f.picked.includes(a.id)} onChange={(e) => setF({ ...f, picked: e.target.checked ? [...f.picked, a.id] : f.picked.filter((x) => x !== a.id) })} />
                        {`${a.basic.firstName} ${a.basic.lastName}`.trim()} <span className="text-muted">{a.basic.gradYear ?? ""} {a.basic.primaryPosition}</span>
                      </label>
                    </li>
                  ))}
                </ul>
                </>
              )}
            </div>
            <label className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" checked={f.high} onChange={(e) => setF({ ...f, high: e.target.checked })} className="size-4" />Important</label>
            {error ? <p role="alert" className="text-sm font-semibold text-danger">{error}</p> : null}
            <Button onClick={send} disabled={!count} data-testid="send-notification"><Send aria-hidden />Send to {count} athlete{count === 1 ? "" : "s"}</Button>
            <p className="text-[0.75rem] text-subtle">In-app only. Text and email alerts need a district-approved service.</p>
          </PanelBody>
        </Panel>
        <Panel>
          <PanelHeader title="Sent" />
          <PanelBody>
            {sent.length ? (
              <ul className="divide-y divide-line text-sm">
                {sent.map((b) => (
                  <li key={b.at + b.title} className="py-2.5">
                    <p className="font-semibold text-ink">{b.title}</p>
                    <p className="text-[0.75rem] text-muted">{timeAgo(b.at)}{b.by ? ` · ${b.by}` : ""}</p>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">Nothing sent yet.</p>}
          </PanelBody>
        </Panel>
      </div>
      <section className="mt-8" aria-labelledby="my-inbox">
        <h2 id="my-inbox" className="mb-3 font-display text-xl font-bold uppercase text-ink">Your inbox</h2>
        <NotificationInbox />
      </section>
    </div>
  );
}
