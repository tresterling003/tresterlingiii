"use client";

import { Check, ClipboardCheck, History, Mail, RotateCcw, Save, Settings2, Undo2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Avatar, EmptyState } from "@/components/ui/misc";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/segmented";
import { useToast } from "@/components/ui/toast";
import { useConsole } from "@/components/shell/console";
import { DEMO_IDS } from "@/lib/demo/seed";
import { reviewEmail, saveTemplateOverride, updateEmailSettings } from "@/lib/data/actions";
import { formatDate, timeAgo } from "@/lib/dates";
import { getTemplate, renderTemplate, TEMPLATE_CATEGORIES, TEMPLATES, VARIABLES } from "@/lib/email/templates";
import type { EmailMessage, EmailSettings, EmailTemplateId } from "@/lib/types";
import { EmailBody, EmailStatusBadge, SandboxNotice } from "./shared";

type Tab = "queue" | "templates" | "settings" | "history";

export function EmailManagement() {
  const { state } = useConsole();
  const pending = state.emails.filter((e) => e.status === "pending_approval").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const [tab, setTab] = useState<Tab>("queue");
  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Recruiting data"
        title="Email Management"
        description="Approve athlete outreach, maintain the template library, and set sending rules for the program."
        actions={<Badge tone="warning">Sandbox · sending is off</Badge>}
      />
      <SandboxNotice settings={state.emailSettings} coordinator />
      <div className="mb-5">
        <Segmented<Tab>
          label="Email Management sections"
          value={tab}
          onChange={setTab}
          options={[
            { id: "queue", label: `Approvals${pending.length ? ` (${pending.length})` : ""}`, icon: <ClipboardCheck aria-hidden /> },
            { id: "templates", label: "Templates", icon: <Mail aria-hidden /> },
            { id: "settings", label: "Rules", icon: <Settings2 aria-hidden /> },
            { id: "history", label: "Log", icon: <History aria-hidden /> },
          ]}
        />
      </div>
      {tab === "queue" ? <Queue pending={pending} /> : null}
      {tab === "templates" ? <TemplateEditor /> : null}
      {tab === "settings" ? <Rules /> : null}
      {tab === "history" ? <Log /> : null}
    </div>
  );
}

function Queue({ pending }: { pending: EmailMessage[] }) {
  if (!pending.length) {
    return <Panel><EmptyState icon={<ClipboardCheck />} title="No emails waiting for approval">When athletes prepare emails that need your review, they appear here.</EmptyState></Panel>;
  }
  return <div className="space-y-4" data-testid="approval-queue">{pending.map((e) => <QueueItem key={e.id} e={e} />)}</div>;
}

function QueueItem({ e }: { e: EmailMessage }) {
  const { state, user } = useConsole();
  const toast = useToast();
  const [note, setNote] = useState("");
  const [returning, setReturning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const athlete = state.athletes.find((a) => a.id === e.athleteId);
  const name = athlete ? `${athlete.basic.firstName} ${athlete.basic.lastName}` : "Athlete";
  const decide = (d: "approve" | "return") => {
    const r = reviewEmail(user.id, e.id, d, note);
    if (!r.ok) return setError(r.error);
    toast(d === "approve" ? `Approved — ${name} can now send it` : `Returned to ${name} with your note`);
  };
  return (
    <Panel className="overflow-hidden" data-testid="queue-item">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        <Avatar name={name} size={32} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink">{name} <span className="font-normal text-muted">→ {e.to.school}</span></p>
          <p className="text-[0.75rem] text-muted">{getTemplate(e.templateId).title} · submitted {timeAgo(e.createdAt)}</p>
        </div>
      </div>
      <div className="p-4">
        <EmailBody to={e.to} subject={e.subject} body={e.body} />
        {returning ? (
          <div className="mt-3 space-y-2">
            <Field label="What should the athlete change?" htmlFor={`note-${e.id}`}>
              <Textarea id={`note-${e.id}`} value={note} onChange={(ev) => setNote(ev.target.value)} placeholder="e.g. Add your updated 40 time and mention why you're interested in their program." className="min-h-[72px]" />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => { setReturning(false); setError(null); }}>Cancel</Button>
              <Button variant="danger" onClick={() => decide("return")} data-testid="confirm-return"><Undo2 aria-hidden />Return to athlete</Button>
            </div>
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setReturning(true)} data-testid="return-email"><Undo2 aria-hidden />Request changes</Button>
            <Button onClick={() => decide("approve")} data-testid="approve-email"><Check aria-hidden />Approve</Button>
          </div>
        )}
        {error ? <p role="alert" className="mt-2 text-sm text-danger">{error}</p> : null}
      </div>
    </Panel>
  );
}

function TemplateEditor() {
  const { state, user } = useConsole();
  const toast = useToast();
  const [id, setId] = useState<EmailTemplateId>("intro");
  const current = getTemplate(id, state.templateOverrides);
  const [subject, setSubject] = useState(current.subject);
  const [body, setBody] = useState(current.body);
  const [error, setError] = useState<string | null>(null);
  const override = state.templateOverrides[id];
  const dirty = subject !== current.subject || body !== current.body;

  const pick = (next: EmailTemplateId) => {
    const t = getTemplate(next, state.templateOverrides);
    setId(next); setSubject(t.subject); setBody(t.body); setError(null);
  };

  const sample = state.athletes.find((a) => a.id === DEMO_IDS.athlete) ?? state.athletes[0]!;
  const preview = useMemo(
    () => renderTemplate({ ...current, subject, body }, {
      athlete: sample, contact: { schoolName: "Sample State University", coachName: "Coach Jordan Rivers", coachPosition: "Recruiting Coordinator", lastContactedOn: null },
      athleteEmail: "athlete@demo.raiderrecruit.example", coordinatorName: user.displayName, includeAcademics: !!current.academicDefault,
      extras: Object.fromEntries(current.extras.map((x) => [x.key, x.placeholder.replace(/^e\.g\.\s*/, "")])),
    }),
    [current, subject, body, sample, user.displayName],
  );

  const save = () => {
    const r = saveTemplateOverride(user.id, id, { subject, body });
    if (!r.ok) return setError(r.error);
    setError(null);
    toast("Template saved for the whole program");
  };
  const reset = () => {
    saveTemplateOverride(user.id, id, null);
    const t = getTemplate(id);
    setSubject(t.subject); setBody(t.body); setError(null);
    toast("Template restored to the default wording", "info");
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Panel>
        <PanelHeader title="Edit template" description="Changes apply to every athlete's new emails." />
        <PanelBody className="space-y-4">
          <Field label="Template" htmlFor="tpl">
            <Select id="tpl" value={id} onChange={(e) => pick(e.target.value as EmailTemplateId)}>
              {TEMPLATE_CATEGORIES.map((c) => (
                <optgroup key={c} label={c}>
                  {TEMPLATES.filter((t) => t.category === c).map((t) => <option key={t.id} value={t.id}>{t.title}{state.templateOverrides[t.id] ? " (customized)" : ""}</option>)}
                </optgroup>
              ))}
            </Select>
          </Field>
          {override ? <p className="text-[0.8125rem] text-muted">Customized by {override.updatedBy} on {formatDate(override.updatedAt, { month: "short", day: "numeric", year: "numeric" })}.</p> : null}
          <Field label="Subject" htmlFor="tpl-subject"><Input id="tpl-subject" value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
          <Field label="Body" htmlFor="tpl-body" hint="Lines that use a variable the athlete hasn't filled in are left out automatically.">
            <Textarea id="tpl-body" value={body} rows={18} className="font-mono text-[0.8125rem]" onChange={(e) => setBody(e.target.value)} />
          </Field>
          <div>
            <p className="mb-1.5 text-[0.8125rem] font-semibold text-ink">Variables</p>
            <div className="flex flex-wrap gap-1.5">
              {[...VARIABLES, ...current.extras.map((x) => ({ key: x.key, label: x.label }))].map((v) => (
                <button key={v.key} type="button" title={v.label} onClick={() => setBody((b) => `${b}{{${v.key}}}`)} className="rounded-[4px] border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[0.75rem] text-ink hover:border-primary/50">
                  {`{{${v.key}}}`}
                </button>
              ))}
            </div>
          </div>
          {error ? <p role="alert" className="text-sm font-medium text-danger">{error}</p> : null}
          <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
            {override ? <Button variant="ghost" onClick={reset}><RotateCcw aria-hidden />Reset to default</Button> : null}
            <Button disabled={!dirty} onClick={save} data-testid="save-template"><Save aria-hidden />Save template</Button>
          </div>
        </PanelBody>
      </Panel>
      <Panel>
        <PanelHeader title="Live preview" description="Rendered with a sample athlete and a sample coach." />
        <PanelBody>
          <EmailBody to={{ name: "Coach Jordan Rivers", email: "coach@sample-state.example", school: "Sample State University" }} subject={preview.subject} body={preview.body} />
        </PanelBody>
      </Panel>
    </div>
  );
}

function Rules() {
  const { state, user } = useConsole();
  const toast = useToast();
  const [s, setS] = useState<EmailSettings>(state.emailSettings);
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    const r = updateEmailSettings(user.id, { approval: s.approval, batchLimit: s.batchLimit, dailyLimit: s.dailyLimit, followUpDays: s.followUpDays });
    if (!r.ok) return setError(r.error);
    setError(null);
    toast("Email rules saved");
  };
  const num = (k: "batchLimit" | "dailyLimit" | "followUpDays") => (e: React.ChangeEvent<HTMLInputElement>) => setS((x) => ({ ...x, [k]: Number(e.target.value) }));
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel>
        <PanelHeader title="Sending rules" description="Applies to every athlete in the program." />
        <PanelBody className="space-y-4">
          <Field label="Coordinator approval" htmlFor="appr">
            <Select id="appr" value={s.approval} onChange={(e) => setS((x) => ({ ...x, approval: e.target.value as EmailSettings["approval"] }))}>
              <option value="introductions">Introductions only (recommended)</option>
              <option value="all">Every email</option>
              <option value="none">Not required</option>
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Per batch" htmlFor="bl" hint="1–25"><Input id="bl" type="number" min={1} max={25} value={s.batchLimit} onChange={num("batchLimit")} /></Field>
            <Field label="Per day" htmlFor="dl" hint="Up to 50"><Input id="dl" type="number" min={1} max={50} value={s.dailyLimit} onChange={num("dailyLimit")} /></Field>
            <Field label="Follow up after" htmlFor="fu" hint="Days"><Input id="fu" type="number" min={3} max={45} value={s.followUpDays} onChange={num("followUpDays")} /></Field>
          </div>
          {error ? <p role="alert" className="text-sm font-medium text-danger">{error}</p> : null}
          <div className="flex justify-end border-t border-line pt-4"><Button onClick={save} data-testid="save-rules"><Save aria-hidden />Save rules</Button></div>
        </PanelBody>
      </Panel>
      <Panel>
        <PanelHeader title="Email delivery" action={<Badge tone="muted">Not connected</Badge>} />
        <PanelBody className="space-y-2 text-sm text-muted">
          <p>Sending directly from RaiderRecruit is <span className="font-semibold text-ink">off</span>. It can be enabled only after the district approves an email integration that uses delegated sign-in (athletes authorize their school account; RaiderRecruit never stores passwords).</p>
          <p>Until then, athletes send from their own school email and log each message, which keeps the tracker, follow-up reminders and these reports accurate.</p>
          <p>Planned with the integration: delivery status, response tracking where authorized, and automatic tracker updates.</p>
        </PanelBody>
      </Panel>
    </div>
  );
}

function Log() {
  const { state } = useConsole();
  const rows = state.emails.filter((e) => e.status !== "discarded").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const nameOf = (id: string) => {
    const a = state.athletes.find((x) => x.id === id);
    return a ? `${a.basic.firstName} ${a.basic.lastName}` : "—";
  };
  return (
    <Panel className="overflow-hidden">
      <div className="scrollbar-thin overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-line bg-surface-2 text-[0.75rem] uppercase tracking-wide text-muted">
            <tr><th className="px-3 py-2">Athlete</th><th className="px-3 py-2">School</th><th className="px-3 py-2">Template</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Updated</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((e) => (
              <tr key={e.id}>
                <td className="px-3 py-2.5 font-medium text-ink">{nameOf(e.athleteId)}</td>
                <td className="px-3 py-2.5 text-ink">{e.to.school}</td>
                <td className="px-3 py-2.5 text-ink">{getTemplate(e.templateId).title}</td>
                <td className="px-3 py-2.5"><EmailStatusBadge status={e.status} /></td>
                <td className="px-3 py-2.5 text-muted">{formatDate(e.updatedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
