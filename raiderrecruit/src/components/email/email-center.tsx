"use client";

import {
  AlertTriangle, ArrowRight, Ban, Check, CheckCheck, Copy, ExternalLink, Inbox, Lock, Mail, PenLine, RotateCcw, Send, Trash2,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Switch, Textarea } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/misc";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/segmented";
import { useToast } from "@/components/ui/toast";
import { useAthleteConsole } from "@/components/shell/console";
import { discardEmail, markEmailSent, prepareEmails, resubmitEmail } from "@/lib/data/actions";
import { useToday } from "@/lib/data/hooks";
import { formatDate, timeAgo } from "@/lib/dates";
import { divisionShort } from "@/lib/domain";
import { checkRecipient, needsApproval, preparedToday, validateDraft } from "@/lib/email/rules";
import { GmailButton, OtherEmailAppLink } from "./gmail-button";
import { getTemplate, renderTemplate, TEMPLATE_CATEGORIES, TEMPLATES, variableLabel } from "@/lib/email/templates";
import type { ContactRecord, EmailMessage, EmailTemplateId } from "@/lib/types";
import { cn } from "@/lib/utils";
import { copyText, EmailBody, EmailStatusBadge, emailAsText, SandboxNotice } from "./shared";

type Tab = "compose" | "outbox" | "templates";

export function EmailCenter() {
  const { state, athlete } = useAthleteConsole();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tab: Tab = (["compose", "outbox", "templates"] as const).find((t) => t === params.get("tab")) ?? "compose";
  const mine = state.emails.filter((e) => e.athleteId === athlete.id);
  const active = mine.filter((e) => e.status === "ready" || e.status === "returned" || e.status === "pending_approval").length;

  const go = (next: Tab, extra: Record<string, string> = {}) => {
    const sp = new URLSearchParams();
    if (next !== "compose") sp.set("tab", next);
    for (const [k, v] of Object.entries(extra)) sp.set(k, v);
    router.replace(sp.toString() ? `${pathname}?${sp}` : pathname, { scroll: false });
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Recruiting"
        title="Email Center"
        description="Write individually personalized emails to college coaches from proven templates, and review every message before it goes out."
        actions={<Badge tone="warning">Sandbox · sending is off</Badge>}
      />
      <SandboxNotice settings={state.emailSettings} />
      <div className="mb-5">
        <Segmented<Tab>
          label="Email Center sections"
          value={tab}
          onChange={(t) => go(t)}
          options={[
            { id: "compose", label: "Compose", icon: <PenLine aria-hidden /> },
            { id: "outbox", label: `Outbox${active ? ` (${active})` : ""}`, icon: <Inbox aria-hidden /> },
            { id: "templates", label: "Templates", icon: <Mail aria-hidden /> },
          ]}
        />
      </div>
      {tab === "compose" ? (
        <Composer
          key={`${params.get("template") ?? ""}:${params.get("contact") ?? ""}`}
          initialTemplate={(TEMPLATES.find((t) => t.id === params.get("template"))?.id ?? "intro") as EmailTemplateId}
          initialContact={params.get("contact")}
          onPrepared={() => go("outbox")}
        />
      ) : null}
      {tab === "outbox" ? <Outbox emails={mine} onCompose={() => go("compose")} /> : null}
      {tab === "templates" ? <TemplateLibrary onUse={(id) => go("compose", { template: id })} /> : null}
    </div>
  );
}

// --- Compose -------------------------------------------------------------------------

function Composer({ initialTemplate, initialContact, onPrepared }: { initialTemplate: EmailTemplateId; initialContact: string | null; onPrepared: () => void }) {
  const { state, athlete, user } = useAthleteConsole();
  const today = useToday();
  const toast = useToast();
  const settings = state.emailSettings;
  const contacts = useMemo(
    () => state.contacts.filter((c) => c.athleteId === athlete.id).sort((a, b) => a.schoolName.localeCompare(b.schoolName)),
    [state.contacts, athlete.id],
  );

  const [templateId, setTemplateId] = useState<EmailTemplateId>(initialTemplate);
  const template = getTemplate(templateId, state.templateOverrides);
  const checks = useMemo(() => Object.fromEntries(contacts.map((c) => [c.id, checkRecipient(c, templateId, state.emails, today)])), [contacts, templateId, state.emails, today]);
  const [selected, setSelected] = useState<string[]>(() => (initialContact && contacts.some((c) => c.id === initialContact) && checkRecipient(contacts.find((c) => c.id === initialContact)!, initialTemplate, state.emails, today).level !== "block" ? [initialContact] : []));
  const [extras, setExtras] = useState<Record<string, string>>({});
  const [includeAcademics, setIncludeAcademics] = useState(!!getTemplate(initialTemplate).academicDefault);
  const [edits, setEdits] = useState<Record<string, { subject: string; body: string }>>({});
  const [approvedSig, setApprovedSig] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const remainingToday = Math.max(0, settings.dailyLimit - preparedToday(state.emails, athlete.id, today));
  const cap = Math.min(settings.batchLimit, remainingToday);

  const changeTemplate = (id: EmailTemplateId) => {
    setTemplateId(id);
    setEdits({});
    setApprovedSig({});
    setError(null);
    setIncludeAcademics(!!getTemplate(id).academicDefault);
    setSelected((sel) => sel.filter((cid) => checkRecipient(contacts.find((c) => c.id === cid)!, id, state.emails, today).level !== "block"));
  };

  const toggle = (cid: string) => {
    setError(null);
    setSelected((sel) => (sel.includes(cid) ? sel.filter((x) => x !== cid) : sel.length >= cap ? sel : [...sel, cid]));
  };

  const selectSuggested = () => {
    const ok = contacts.filter((c) => checks[c.id]!.level === "ok").map((c) => c.id);
    setSelected(ok.slice(0, cap));
  };

  const drafts = selected.map((cid) => {
    const contact = contacts.find((c) => c.id === cid)!;
    const rendered = renderTemplate(template, { athlete, contact, athleteEmail: user.email, coordinatorName: "Demo Coordinator", includeAcademics, extras });
    const edit = edits[cid];
    const subject = edit?.subject ?? rendered.subject;
    const body = edit?.body ?? rendered.body;
    const sig = `${subject}\u0000${body}`;
    const check = checks[cid]!;
    const invalid = validateDraft(subject, body);
    const blocking = check.level === "block" ? check.message! : rendered.missingRequired.length ? `Missing: ${rendered.missingRequired.map(variableLabel).join(", ")}` : invalid;
    return { contact, rendered, subject, body, edited: !!edit, check, blocking, approved: approvedSig[cid] === sig && !blocking, sig };
  });
  const approved = drafts.filter((d) => d.approved);
  const pendingCount = needsApproval(settings, templateId) ? approved.length : 0;

  const prepare = () => {
    const r = prepareEmails(user.id, athlete.id, approved.map((d) => ({ contactId: d.contact.id, templateId, subject: d.subject, body: d.body })));
    if (!r.ok) return setError(r.error);
    toast(r.pending ? `${approved.length} email${approved.length === 1 ? "" : "s"} prepared · ${r.pending} sent to your coordinator for approval` : `${approved.length} email${approved.length === 1 ? "" : "s"} ready to send`);
    onPrepared();
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
      {/* Setup */}
      <div className="space-y-5 xl:sticky xl:top-20 xl:self-start">
        <Panel>
          <PanelHeader title="1 · Template" />
          <PanelBody className="space-y-2">
            <select
              aria-label="Template"
              data-testid="template-select"
              value={templateId}
              onChange={(e) => changeTemplate(e.target.value as EmailTemplateId)}
              className="h-10 w-full rounded-md border border-line-strong bg-surface px-3 text-[0.9375rem] text-ink"
            >
              {TEMPLATE_CATEGORIES.map((cat) => (
                <optgroup key={cat} label={cat}>
                  {TEMPLATES.filter((t) => t.category === cat).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                </optgroup>
              ))}
            </select>
            <p className="text-[0.8125rem] text-muted"><span className="font-semibold text-ink">When to use:</span> {template.when}</p>
            {needsApproval(settings, templateId) ? <p className="text-[0.8125rem] text-warning">Your coordinator approves this type of email before it&apos;s ready.</p> : null}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader
            title="2 · Schools"
            description={`${selected.length} selected · up to ${cap} ${cap < settings.batchLimit ? "more today" : "per batch"}`}
            action={<button type="button" onClick={selectSuggested} className="text-[0.8125rem] font-semibold text-primary-text hover:underline">Select suggested</button>}
          />
          <PanelBody>
            {contacts.length === 0 ? (
              <p className="text-sm text-muted">Add schools to your <Link href="/athlete/tracker" className="font-semibold text-primary-text hover:underline">recruiting tracker</Link> first.</p>
            ) : (
              <ul className="scrollbar-thin -mx-1 max-h-[420px] space-y-1 overflow-y-auto px-1" data-testid="school-picker">
                {contacts.map((c) => {
                  const check = checks[c.id]!;
                  const on = selected.includes(c.id);
                  const disabled = check.level === "block" || (!on && selected.length >= cap);
                  return (
                    <li key={c.id}>
                      <label className={cn("flex cursor-pointer gap-3 rounded-md border px-3 py-2.5 transition-colors", on ? "border-primary bg-primary-soft/50" : "border-line hover:bg-surface-2", disabled && !on && "cursor-not-allowed opacity-60")}>
                        <input type="checkbox" className="mt-1 size-4 shrink-0 accent-[var(--primary)]" checked={on} disabled={disabled} onChange={() => toggle(c.id)} aria-label={c.schoolName} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate text-sm font-semibold text-ink">{c.schoolName}</span>
                            <span className="shrink-0 text-[0.75rem] text-muted">{divisionShort(c.division)}</span>
                          </span>
                          <span className="flex flex-wrap items-center gap-x-2 text-[0.75rem] text-muted">
                            <StatusBadge status={c.status} className="text-[0.75rem]" />
                            {c.lastContactedOn ? <span>· last {formatDate(c.lastContactedOn)}</span> : null}
                          </span>
                          {check.message ? (
                            <span className={cn("mt-1 flex gap-1 text-[0.75rem]", check.level === "block" ? "text-muted" : "text-warning")}>
                              {check.level === "block" ? <Ban className="mt-0.5 size-3 shrink-0" aria-hidden /> : <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden />}
                              {check.message}
                            </span>
                          ) : null}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="3 · Details" />
          <PanelBody className="space-y-4">
            {template.extras.map((f) => (
              <Field key={f.key} label={f.label} htmlFor={`x-${f.key}`} optional={!f.required}>
                {f.multiline ? (
                  <Textarea id={`x-${f.key}`} value={extras[f.key] ?? ""} placeholder={f.placeholder} className="min-h-[72px]" onChange={(e) => setExtras((x) => ({ ...x, [f.key]: e.target.value }))} />
                ) : (
                  <Input id={`x-${f.key}`} value={extras[f.key] ?? ""} placeholder={f.placeholder} onChange={(e) => setExtras((x) => ({ ...x, [f.key]: e.target.value }))} />
                )}
              </Field>
            ))}
            <Switch
              label="Include academic details"
              description={<span className="inline-flex items-start gap-1"><Lock className="mt-0.5 size-3 shrink-0" aria-hidden />GPA, test scores and intended major are private. They&apos;re only added when you turn this on.</span>}
              checked={includeAcademics}
              onChange={setIncludeAcademics}
            />
            <p className="text-[0.75rem] text-muted">Emails are built from your <Link href="/athlete/profile" className="font-semibold text-primary-text hover:underline">profile</Link>. Lines without information (like a missing film link) are left out automatically. Only verified measurements are included.</p>
          </PanelBody>
        </Panel>
      </div>

      {/* Previews */}
      <div className="min-w-0 space-y-4">
        {drafts.length === 0 ? (
          <Panel><EmptyState icon={<Mail />} title="Choose schools to preview your emails">Each coach gets an individually personalized email. Nothing is sent from RaiderRecruit.</EmptyState></Panel>
        ) : (
          drafts.map((d) => (
            <Panel key={d.contact.id} className={cn("overflow-hidden", d.approved && "border-success/50")} data-testid="draft-card">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2 px-4 py-2.5">
                <div className="min-w-0 text-sm">
                  <span className="font-semibold text-ink">{d.contact.schoolName}</span>
                  <span className="text-muted"> · {d.contact.coachName}, {d.contact.coachPosition}</span>
                </div>
                <div className="flex items-center gap-2">
                  {d.edited ? <Badge tone="muted">Edited</Badge> : null}
                  {needsApproval(settings, templateId) ? <Badge tone="warning">Needs coordinator approval</Badge> : null}
                </div>
              </div>
              <div className="space-y-3 p-4">
                <p className="text-[0.75rem] text-muted">To: <span className="break-all">{d.contact.coachEmail}</span> <span className="font-semibold text-warning">(sample address — not a real coach)</span></p>
                <Field label="Subject" htmlFor={`s-${d.contact.id}`}>
                  <Input id={`s-${d.contact.id}`} value={d.subject} onChange={(e) => setEdits((x) => ({ ...x, [d.contact.id]: { subject: e.target.value, body: d.body } }))} />
                </Field>
                <Field label="Message" htmlFor={`b-${d.contact.id}`}>
                  <Textarea id={`b-${d.contact.id}`} value={d.body} rows={Math.min(22, d.body.split("\n").length + 2)} className="text-[0.875rem]" onChange={(e) => setEdits((x) => ({ ...x, [d.contact.id]: { subject: d.subject, body: e.target.value } }))} />
                </Field>
                {d.check.level === "warn" ? <Issue tone="warning">{d.check.message}</Issue> : null}
                {d.rendered.missingRecommended.length ? (
                  <Issue tone="warning">Recommended: {d.rendered.missingRecommended.map(variableLabel).join(", ")}. <Link href="/athlete/profile#recruiting" className="font-semibold underline">Update profile</Link></Issue>
                ) : null}
                {d.blocking ? <Issue tone="danger">{d.blocking}</Issue> : null}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                  {d.edited ? (
                    <button type="button" onClick={() => setEdits((x) => { const n = { ...x }; delete n[d.contact.id]; return n; })} className="inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-muted hover:text-ink">
                      <RotateCcw className="size-3.5" aria-hidden />Reset to template
                    </button>
                  ) : <span />}
                  <label className={cn("inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm font-semibold", d.approved ? "border-success/50 bg-success-soft text-success" : "border-line-strong text-ink", d.blocking && "opacity-50")}>
                    <input
                      type="checkbox"
                      className="size-4 accent-[var(--success)]"
                      disabled={!!d.blocking}
                      checked={d.approved}
                      data-testid="approve-draft"
                      onChange={(e) => setApprovedSig((x) => ({ ...x, [d.contact.id]: e.target.checked ? d.sig : "" }))}
                    />
                    I reviewed this email
                  </label>
                </div>
              </div>
            </Panel>
          ))
        )}

        {drafts.length ? (
          <div className="sticky bottom-20 z-10 rounded-lg border border-line bg-surface/95 p-3 shadow-2 backdrop-blur lg:bottom-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="min-w-0 basis-full text-sm sm:flex-1 sm:basis-auto">
                <p className="font-semibold text-ink">{approved.length} of {drafts.length} reviewed</p>
                <p className="text-[0.75rem] text-muted">{pendingCount ? `${pendingCount} will go to your coordinator for approval first. ` : ""}RaiderRecruit won&apos;t send anything.</p>
              </div>
              <Button variant="ghost" size="sm" className="ml-auto sm:ml-0" onClick={() => setApprovedSig(Object.fromEntries(drafts.filter((d) => !d.blocking).map((d) => [d.contact.id, d.sig])))}>
                <CheckCheck aria-hidden />Review all
              </Button>
              <Button disabled={approved.length === 0} onClick={prepare} data-testid="prepare-emails">
                <Send aria-hidden />Prepare {approved.length || ""} email{approved.length === 1 ? "" : "s"}
              </Button>
            </div>
            {error ? <p role="alert" className="mt-2 text-sm font-medium text-danger">{error}</p> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Issue({ tone, children }: { tone: "warning" | "danger"; children: React.ReactNode }) {
  return (
    <p className={cn("flex gap-2 rounded-md px-3 py-2 text-[0.8125rem]", tone === "danger" ? "bg-danger-soft text-danger" : "bg-warning-soft text-ink")}>
      <AlertTriangle className={cn("mt-0.5 size-3.5 shrink-0", tone === "danger" ? "text-danger" : "text-warning")} aria-hidden />
      <span>{children}</span>
    </p>
  );
}

// --- Outbox ---------------------------------------------------------------------------

function Outbox({ emails, onCompose }: { emails: EmailMessage[]; onCompose: () => void }) {
  const returned = emails.filter((e) => e.status === "returned");
  const pending = emails.filter((e) => e.status === "pending_approval");
  const ready = emails.filter((e) => e.status === "ready");
  const sent = emails.filter((e) => e.status === "sent_manual").sort((a, b) => (b.sentAt ?? "").localeCompare(a.sentAt ?? ""));

  if (!returned.length && !pending.length && !ready.length && !sent.length) {
    return <Panel><EmptyState icon={<Inbox />} title="Your outbox is empty" action={<Button onClick={onCompose}><PenLine aria-hidden />Compose emails</Button>}>Prepared emails appear here until you send them.</EmptyState></Panel>;
  }
  return (
    <div className="space-y-6" data-testid="outbox">
      {returned.length ? <Section title="Changes requested" description="Your coordinator asked for edits before these are sent.">{returned.map((e) => <ReturnedItem key={e.id} e={e} />)}</Section> : null}
      {ready.length ? <Section title="Ready to send" description="Send each from your school email, then log it here.">{ready.map((e) => <ReadyItem key={e.id} e={e} />)}</Section> : null}
      {pending.length ? <Section title="Waiting for coordinator approval">{pending.map((e) => <PendingItem key={e.id} e={e} />)}</Section> : null}
      {sent.length ? (
        <Section title="Sent history" description="Logged emails, with the follow-up reminder each one scheduled.">
          <Panel className="overflow-hidden">
            <div className="scrollbar-thin overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead className="border-b border-line bg-surface-2 text-[0.75rem] uppercase tracking-wide text-muted">
                  <tr><th className="px-3 py-2">School</th><th className="px-3 py-2">Email</th><th className="px-3 py-2">Sent</th><th className="px-3 py-2">Follow up</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {sent.map((e) => (
                    <tr key={e.id}>
                      <td className="px-3 py-2.5 font-medium text-ink">{e.to.school}</td>
                      <td className="px-3 py-2.5"><span className="text-ink">{getTemplate(e.templateId).title}</span><div className="max-w-[320px] truncate text-[0.75rem] text-muted">{e.subject}</div></td>
                      <td className="px-3 py-2.5 text-ink">{formatDate(e.sentAt ?? e.createdAt)}</td>
                      <td className="px-3 py-2.5 text-ink">{formatDate(e.followUpOn)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </Section>
      ) : null}
    </div>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="font-display text-[1.0625rem] uppercase tracking-[0.03em] text-ink">{title}</h2>
      {description ? <p className="mb-2.5 text-[0.8125rem] text-muted">{description}</p> : <div className="mb-2.5" />}
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function ItemHeader({ e }: { e: EmailMessage }) {
  return (
    <div className="mb-2 flex flex-wrap items-center gap-2">
      <span className="font-semibold text-ink">{e.to.school}</span>
      <EmailStatusBadge status={e.status} />
      <span className="text-[0.75rem] text-muted">{getTemplate(e.templateId).title} · prepared {timeAgo(e.createdAt)}</span>
    </div>
  );
}

export function ReadyItem({ e }: { e: EmailMessage }) {
  const { user, state } = useAthleteConsole();
  const toast = useToast();
  const contact = state.contacts.find((c) => c.id === e.contactId);
  const [confirm, setConfirm] = useState(false);
  const copy = async () => toast((await copyText(emailAsText(e))) ? "Message copied. Paste it into the message box of your school email." : "Couldn't copy automatically. Select the text and copy it.", "info");
  const logSent = () => {
    const r = markEmailSent(user.id, e.id);
    toast(r.ok ? `Logged. Follow-up reminder set for ${state.emailSettings.followUpDays} days from today.` : r.error, r.ok ? "success" : "error");
  };
  return (
    <div data-testid="ready-email">
      <ItemHeader e={e} />
      <EmailBody
        to={e.to}
        subject={e.subject}
        body={e.body}
        footer={
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={copy}><Copy aria-hidden />Copy email</Button>
            <GmailButton compose={{ to: e.to.email, subject: e.subject, body: e.body }} className="h-8 rounded-md bg-primary px-2.5 text-[0.8125rem] text-primary-fg hover:bg-primary-hover" />
            <OtherEmailAppLink compose={{ to: e.to.email, subject: e.subject, body: e.body }} className="text-[0.8125rem]" />
            {confirm ? (
              <span className="flex flex-wrap items-center gap-2 rounded-md bg-success-soft px-2 py-1">
                <span className="text-[0.8125rem] text-ink">Did you send it to {e.to.name}?</span>
                <Button size="sm" onClick={logSent} data-testid="confirm-sent"><Check aria-hidden />Yes, log it</Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>Not yet</Button>
              </span>
            ) : (
              <Button size="sm" onClick={() => setConfirm(true)} data-testid="mark-sent"><Check aria-hidden />I sent it</Button>
            )}
            <Button size="sm" variant="ghost" className="ml-auto" onClick={() => discardEmail(user.id, e.id)}><Trash2 aria-hidden />Discard</Button>
          </div>
        }
      />
      <p className="mt-1.5 text-[0.75rem] text-muted">
        Tap <span className="font-semibold">I sent it</span> after sending so {contact ? contact.schoolName : "the school"} gets a follow-up reminder.
      </p>
    </div>
  );
}

export function PendingItem({ e }: { e: EmailMessage }) {
  const { user } = useAthleteConsole();
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-lg border border-line bg-surface p-3.5 shadow-1">
      <ItemHeader e={e} />
      <p className="text-sm text-ink">{e.subject}</p>
      <div className="mt-2 flex gap-3 text-[0.8125rem] font-semibold">
        <button type="button" onClick={() => setOpen((v) => !v)} className="text-primary-text hover:underline">{open ? "Hide email" : "View email"}</button>
        <button type="button" onClick={() => discardEmail(user.id, e.id)} className="text-muted hover:text-danger">Withdraw</button>
      </div>
      {open ? <EmailBody className="mt-3" to={e.to} subject={e.subject} body={e.body} /> : null}
    </div>
  );
}

export function ReturnedItem({ e }: { e: EmailMessage }) {
  const { user, state } = useAthleteConsole();
  const toast = useToast();
  const [subject, setSubject] = useState(e.subject);
  const [body, setBody] = useState(e.body);
  const [error, setError] = useState<string | null>(null);
  const reviewer = state.users.find((u) => u.id === e.reviewedBy)?.displayName ?? "Your coordinator";
  const submit = () => {
    const r = resubmitEmail(user.id, e.id, subject, body);
    if (!r.ok) return setError(r.error);
    toast("Email updated and resubmitted");
  };
  return (
    <div className="rounded-lg border border-danger/30 bg-surface p-3.5 shadow-1">
      <ItemHeader e={e} />
      <p className="mb-3 rounded-md border-l-[3px] border-danger bg-danger-soft px-3 py-2 text-sm text-ink"><span className="font-semibold">{reviewer}:</span> {e.reviewNote}</p>
      <div className="space-y-3">
        <Field label="Subject" htmlFor={`rs-${e.id}`}><Input id={`rs-${e.id}`} value={subject} onChange={(ev) => setSubject(ev.target.value)} /></Field>
        <Field label="Message" htmlFor={`rb-${e.id}`}><Textarea id={`rb-${e.id}`} value={body} rows={Math.min(20, body.split("\n").length + 2)} onChange={(ev) => setBody(ev.target.value)} /></Field>
      </div>
      {error ? <p role="alert" className="mt-2 text-sm text-danger">{error}</p> : null}
      <div className="mt-3 flex justify-end gap-2">
        <Button variant="ghost" onClick={() => discardEmail(user.id, e.id)}>Discard</Button>
        <Button onClick={submit}><Send aria-hidden />Resubmit</Button>
      </div>
    </div>
  );
}

// --- Template library -----------------------------------------------------------------

const SAMPLE_COACH: Pick<ContactRecord, "schoolName" | "coachName" | "coachPosition" | "lastContactedOn"> = {
  schoolName: "Sample State University", coachName: "Coach Jordan Rivers", coachPosition: "Recruiting Coordinator", lastContactedOn: null,
};

function TemplateLibrary({ onUse }: { onUse: (id: EmailTemplateId) => void }) {
  const { state, athlete, user } = useAthleteConsole();
  const [openId, setOpenId] = useState<EmailTemplateId | null>("intro");
  return (
    <div className="space-y-6">
      {TEMPLATE_CATEGORIES.map((cat) => (
        <section key={cat}>
          <h2 className="mb-2.5 font-display text-[1.0625rem] uppercase tracking-[0.03em] text-ink">{cat}</h2>
          <div className="space-y-2.5">
            {TEMPLATES.filter((t) => t.category === cat).map((base) => {
              const t = getTemplate(base.id, state.templateOverrides);
              const open = openId === t.id;
              const preview = open ? renderTemplate(t, { athlete, contact: SAMPLE_COACH, athleteEmail: user.email, coordinatorName: "Demo Coordinator", includeAcademics: !!t.academicDefault, extras: Object.fromEntries(t.extras.map((x) => [x.key, x.placeholder.replace(/^e\.g\.\s*/, "")])) }) : null;
              return (
                <Panel key={t.id} data-testid="template-item">
                  <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <button type="button" onClick={() => setOpenId(open ? null : t.id)} aria-expanded={open} className="min-w-0 flex-1 text-left">
                      <p className="flex flex-wrap items-center gap-2 font-semibold text-ink">
                        {t.title}
                        {state.templateOverrides[t.id] ? <Badge tone="primary">Customized by your coordinator</Badge> : null}
                      </p>
                      <p className="text-[0.8125rem] text-muted">{t.when}</p>
                    </button>
                    <Button size="sm" onClick={() => onUse(t.id)}>Use template<ArrowRight aria-hidden /></Button>
                  </div>
                  {preview ? (
                    <div className="border-t border-line px-4 pb-4 pt-3">
                      <p className="mb-2 text-[0.75rem] text-muted">Preview with your profile and a sample coach. Example details are filled in for illustration.</p>
                      <EmailBody to={{ name: SAMPLE_COACH.coachName, email: "coach@sample-state.example", school: SAMPLE_COACH.schoolName }} subject={preview.subject} body={preview.body} />
                    </div>
                  ) : null}
                </Panel>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
