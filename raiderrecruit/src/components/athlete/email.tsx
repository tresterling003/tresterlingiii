"use client";

import {
  ArrowLeft, BarChart3, Check, ChevronDown, Copy, ExternalLink, Film, GraduationCap, Handshake, Lock, MapPin, PenLine, Repeat, Smile, Star, Tent,
  ThumbsUp, Trophy, UserPlus, X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { ReturnedItem } from "@/components/email/email-center";
import { GmailButton, OtherEmailAppLink } from "@/components/email/gmail-button";
import { copyText, emailAsText } from "@/components/email/shared";
import { useToast } from "@/components/ui/toast";
import { Switch } from "@/components/ui/form";
import { useAthleteConsole } from "@/components/shell/console";
import { discardEmail, markEmailSent, prepareEmails } from "@/lib/data/actions";
import { useToday } from "@/lib/data/hooks";
import { formatDate } from "@/lib/dates";
import { checkRecipient, needsApproval, preparedToday, validateDraft } from "@/lib/email/rules";
import { getTemplate, renderTemplate, TEMPLATES, variableLabel } from "@/lib/email/templates";
import { MAX_WHY, toggleWhy, whyOptions, whyText } from "@/lib/email/why";
import type { EmailMessage, EmailTemplateId } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Pill, PillLink, ScreenTitle, SectionTitle } from "./ui";

/** Short, student-friendly names for each template. */
const KINDS: Record<EmailTemplateId, { label: string; icon: ReactNode }> = {
  intro: { label: "Introduce yourself", icon: <UserPlus /> },
  follow_up: { label: "Follow up", icon: <Repeat /> },
  film_update: { label: "New film", icon: <Film /> },
  stats_update: { label: "Season stats", icon: <BarChart3 /> },
  camp_intro: { label: "Going to camp", icon: <Tent /> },
  camp_thanks: { label: "Camp thank-you", icon: <ThumbsUp /> },
  visit_request: { label: "Ask to visit", icon: <MapPin /> },
  academic: { label: "School news", icon: <GraduationCap /> },
  athletic: { label: "Big game news", icon: <Trophy /> },
  continued_interest: { label: "Still interested", icon: <Star /> },
  thank_you: { label: "Say thanks", icon: <Smile /> },
  commitment: { label: "I committed", icon: <Handshake /> },
};

export function AthleteEmail() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const template = TEMPLATES.find((t) => t.id === params.get("template"))?.id;
  const composing = !!template || params.get("compose") === "1";
  if (composing) {
    return <EmailWizard key={`${template}:${params.get("contact")}`} initialTemplate={template ?? null} initialContact={params.get("contact")} onExit={() => router.replace(pathname)} />;
  }
  return <EmailHome />;
}

function EmailHome() {
  const { state, athlete } = useAthleteConsole();
  const mine = state.emails.filter((e) => e.athleteId === athlete.id);
  const returned = mine.filter((e) => e.status === "returned");
  const ready = mine.filter((e) => e.status === "ready");
  const pending = mine.filter((e) => e.status === "pending_approval");
  const sent = mine.filter((e) => e.status === "sent_manual").sort((a, b) => (b.sentAt ?? "").localeCompare(a.sentAt ?? ""));
  return (
    <div className="animate-fade-up space-y-8" data-testid="outbox">
      <ScreenTitle title="Email" sub="Write to college coaches" />
      <PillLink href="/athlete/email?compose=1" className="w-full">
        <PenLine aria-hidden />Write to a coach
      </PillLink>

      {returned.length ? <section><SectionTitle>Fix &amp; resend</SectionTitle><div className="space-y-3">{returned.map((e) => <ReturnedItem key={e.id} e={e} />)}</div></section> : null}
      {ready.length ? <section><SectionTitle>Ready to send</SectionTitle><div className="space-y-3">{ready.map((e) => <ReadyCard key={e.id} e={e} />)}</div></section> : null}
      {pending.length ? (
        <section>
          <SectionTitle>Coach is checking</SectionTitle>
          <ul className="space-y-2">
            {pending.map((e) => (
              <li key={e.id} className="flex items-center gap-3 rounded-2xl bg-surface-2 px-4 py-3">
                <span className="size-2.5 shrink-0 rounded-full bg-warning" aria-hidden />
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold text-ink">{e.to.school}</span><span className="text-sm text-muted">{KINDS[e.templateId].label}</span></span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {sent.length ? (
        <details className="group rounded-2xl bg-surface-2 px-4 py-3">
          <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-ink">
            Sent <span className="ml-1 text-muted">{sent.length}</span>
            <ChevronDown className="ml-auto size-5 text-subtle transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <ul className="mt-2 divide-y divide-line">
            {sent.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="min-w-0"><span className="block truncate font-semibold text-ink">{e.to.school}</span><span className="text-muted">{KINDS[e.templateId].label}</span></span>
                <span className="shrink-0 text-muted">{formatDate(e.sentAt ?? e.createdAt)}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <p className="text-center text-[0.8125rem] text-subtle">You send each email from your school account. RaiderRecruit never sends for you.</p>
    </div>
  );
}

/** One piece of the email with its own Copy button, so each pastes cleanly into the right box. */
function CopyRow({ n, label, value, preview, empty, testId }: { n: number; label: string; value: string; preview?: string; empty?: string; testId: string }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  return (
    <li className="flex items-center gap-3 rounded-xl bg-surface px-3 py-2.5">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-surface-3 text-sm font-bold text-ink">{n}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[0.75rem] font-bold uppercase tracking-wide text-muted">{label}</span>
        <span className={cn("block truncate text-sm", value ? "text-ink" : "text-muted")}>{value ? preview ?? value : empty}</span>
      </span>
      {value ? (
        <button
          type="button"
          data-testid={testId}
          onClick={async () => {
            const ok = await copyText(value);
            setCopied(ok);
            toast(ok ? `${label} copied. Paste it into the ${label === "Message" ? "message box" : `${label} box`}.` : "Couldn't copy. Tap View email and copy it.", "info");
            if (ok) window.setTimeout(() => setCopied(false), 2500);
          }}
          className={cn("inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold", copied ? "bg-success text-white dark:text-navy-950" : "bg-primary text-primary-fg hover:bg-primary-hover")}
        >
          {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}{copied ? "Copied" : "Copy"}
        </button>
      ) : null}
    </li>
  );
}

function ReadyCard({ e }: { e: EmailMessage }) {
  const { user, state } = useAthleteConsole();
  const toast = useToast();
  const [show, setShow] = useState(false);
  return (
    <div className="rounded-2xl bg-surface-2 p-4" data-testid="ready-email">
      <p className="text-lg font-bold text-ink">{e.to.school}</p>
      <p className="truncate text-sm text-muted">{e.subject}</p>
      <button type="button" onClick={() => setShow((v) => !v)} className="mt-2 text-sm font-semibold text-primary-text">{show ? "Hide email" : "View email"}</button>
      {show ? <pre className="mt-2 whitespace-pre-wrap rounded-xl bg-surface p-3 font-sans text-sm leading-relaxed text-ink">{e.body}</pre> : null}
      {e.to.email ? (
        <>
          <GmailButton compose={{ to: e.to.email, subject: e.subject, body: e.body }} className="mt-4 h-14 w-full rounded-full bg-primary text-base text-primary-fg hover:bg-primary-hover" />
          <p className="mt-2 text-center text-sm text-muted">Your email opens in Gmail, ready to go. Tap Send there, then come back.</p>
        </>
      ) : null}
      <Pill
        className="mt-3 w-full"
        size="md"
        tone={e.to.email ? "outline" : "primary"}
        data-testid="mark-sent"
        onClick={() => {
          const r = markEmailSent(user.id, e.id);
          toast(r.ok ? `Nice. We'll remind you to follow up in ${state.emailSettings.followUpDays} days.` : r.error, r.ok ? "success" : "error");
        }}
      >
        <Check aria-hidden />I sent it
      </Pill>
      {/* Copy each piece into the matching box in your email: To, Subject, then the message. */}
      <details className="group mt-3 rounded-xl bg-surface px-3 py-2" open={!e.to.email} data-testid="copy-instead">
        <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-ink">
          Copy and paste instead
          <ChevronDown className="size-4 text-subtle transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <ol className="mt-3 space-y-2" data-testid="send-steps">
          <CopyRow n={1} label="To" value={e.to.email} empty="No email listed. Send it as an X DM." testId="copy-to" />
          <CopyRow n={2} label="Subject" value={e.subject} testId="copy-subject" />
          <CopyRow n={3} label="Message" value={emailAsText(e)} preview={`${e.body.split("\n").find((l) => l.trim()) ?? ""}…`} testId="copy-message" />
        </ol>
        {e.to.email ? <OtherEmailAppLink compose={{ to: e.to.email, subject: e.subject, body: e.body }} className="mt-3 block text-center" /> : null}
      </details>
      <button type="button" onClick={() => discardEmail(user.id, e.id)} className="mt-2 w-full py-1 text-sm font-semibold text-muted hover:text-danger">Discard</button>
    </div>
  );
}

type Step = "type" | "schools" | "details" | "review" | "done";

function EmailWizard({ initialTemplate, initialContact, onExit }: { initialTemplate: EmailTemplateId | null; initialContact: string | null; onExit: () => void }) {
  const { state, athlete, user } = useAthleteConsole();
  const today = useToday();
  const settings = state.emailSettings;
  const coordinator = state.users.find((u) => u.role === "coordinator");
  const contacts = useMemo(() => state.contacts.filter((c) => c.athleteId === athlete.id).sort((a, b) => a.schoolName.localeCompare(b.schoolName)), [state.contacts, athlete.id]);

  const [templateId, setTemplateId] = useState<EmailTemplateId>(initialTemplate ?? "intro");
  const template = getTemplate(templateId, state.templateOverrides);
  const preselected = initialContact && contacts.some((c) => c.id === initialContact && checkRecipient(c, templateId, state.emails, today).level !== "block") ? [initialContact] : [];
  const needsDetails = (id: EmailTemplateId) => getTemplate(id).extras.some((f) => !f.perSchool);
  const needsRequiredDetails = (id: EmailTemplateId) => getTemplate(id).extras.some((f) => !f.perSchool && f.required);
  // Links from Home go straight to review unless the email needs a required detail.
  const [step, setStep] = useState<Step>(initialTemplate ? (preselected.length ? (needsRequiredDetails(initialTemplate) ? "details" : "review") : "schools") : "type");
  const [selected, setSelected] = useState<string[]>(preselected);
  const rememberKey = `raiderrecruit.emailDetails.${athlete.id}`;
  const [extras, setExtras] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem(rememberKey) ?? "{}") as Record<string, string>;
    } catch {
      return {};
    }
  });
  // "Why this school?" is picked, not typed: one or two ready-made reasons per school.
  const [whyPicks, setWhyPicks] = useState<Record<string, string[]>>({});
  const whyField = template.extras.find((f) => f.perSchool && f.key === "why");
  const picksFor = (cid: string) => whyPicks[cid] ?? (whyField?.required ? ["develop"] : []);
  const remember = () => {
    const keep = Object.fromEntries(TEMPLATES.flatMap((t) => t.extras).filter((f) => f.remember && extras[f.key]).map((f) => [f.key, extras[f.key]!]));
    try {
      localStorage.setItem(rememberKey, JSON.stringify(keep));
    } catch {
      // ignore
    }
  };
  const [academics, setAcademics] = useState(!!template.academicDefault);
  const [edits, setEdits] = useState<Record<string, { subject: string; body: string }>>({});
  const [index, setIndex] = useState(0);
  const [approved, setApproved] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ ready: number; pending: number } | null>(null);

  const cap = Math.min(settings.batchLimit, Math.max(0, settings.dailyLimit - preparedToday(state.emails, athlete.id, today)));
  const steps: Step[] = needsDetails(templateId) ? ["type", "schools", "details", "review"] : ["type", "schools", "review"];
  const stepIndex = steps.indexOf(step);

  const draftFor = (cid: string) => {
    const contact = contacts.find((c) => c.id === cid)!;
    const why: Record<string, string> = whyField ? { why: whyText(picksFor(cid), whyOptions(athlete, contact)) } : {};
    const r = renderTemplate(template, { athlete, contact, athleteEmail: user.email, coordinatorName: coordinator?.displayName ?? "", coordinatorEmail: coordinator?.email, includeAcademics: academics, extras: { ...extras, ...why }, today });
    const subject = edits[cid]?.subject ?? r.subject;
    const body = edits[cid]?.body ?? r.body;
    const blocking = r.missingRequired.length
      ? r.missingRequired.includes("why")
        ? `Pick at least one reason for ${contact.schoolName}.`
        : `Add: ${r.missingRequired.map(variableLabel).join(", ")}`
      : validateDraft(subject, body);
    return { contact, r, subject, body, blocking };
  };

  const back = () => {
    setError(null);
    if (step === "review" && index > 0) return setIndex(index - 1);
    const prev = steps[stepIndex - 1];
    if (prev) setStep(prev);
    else onExit();
  };

  const finish = (approvedIds: string[]) => {
    const drafts = approvedIds.map((cid) => {
      const d = draftFor(cid);
      return { contactId: cid, templateId, subject: d.subject, body: d.body };
    });
    if (!drafts.length) return setError("Approve at least one email.");
    const r = prepareEmails(user.id, athlete.id, drafts);
    if (!r.ok) return setError(r.error);
    setResult({ ready: r.ready, pending: r.pending });
    setStep("done");
  };

  // --- Done -------------------------------------------------------------------------
  if (step === "done" && result) {
    const total = result.ready + result.pending;
    return (
      <div className="animate-fade-up flex min-h-[60dvh] flex-col items-center justify-center text-center" data-testid="email-done">
        <span className="grid size-20 place-items-center rounded-full bg-success text-white dark:text-navy-950"><Check className="size-10" strokeWidth={3} aria-hidden /></span>
        <h1 className="display-lg mt-6 text-ink">{total} email{total === 1 ? "" : "s"} done</h1>
        <p className="mt-2 max-w-sm text-muted">
          {result.pending ? `Your coordinator will take a quick look${result.ready ? `; ${result.ready} ready to send now` : ""}.` : "Ready to send from your school email."}
        </p>
        <div className="mt-8 flex w-full max-w-sm flex-col gap-3">
          <Pill onClick={onExit}>Go to Email</Pill>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade-up">
      {/* Top bar: back, progress, close */}
      <div className="mb-6 flex items-center gap-3">
        <button type="button" onClick={back} aria-label="Back" className="grid size-11 place-items-center rounded-full bg-surface-2 text-ink hover:bg-surface-3"><ArrowLeft className="size-5" aria-hidden /></button>
        <div className="flex flex-1 gap-1.5" aria-hidden>
          {steps.map((s, i) => <span key={s} className={cn("h-1.5 flex-1 rounded-full", i <= stepIndex ? "bg-primary" : "bg-surface-3")} />)}
        </div>
        <button type="button" onClick={onExit} aria-label="Close" className="grid size-11 place-items-center rounded-full bg-surface-2 text-ink hover:bg-surface-3"><X className="size-5" aria-hidden /></button>
      </div>

      {step === "type" ? (
        <>
          <h1 className="display-lg mb-6 text-ink">What kind of email?</h1>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" data-testid="template-select">
            {TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTemplateId(t.id);
                  setAcademics(!!t.academicDefault);
                  setEdits({});
                  setApproved([]);
                  setSelected((sel) => sel.filter((cid) => checkRecipient(contacts.find((c) => c.id === cid)!, t.id, state.emails, today).level !== "block"));
                  setStep("schools");
                }}
                className={cn("flex min-h-28 flex-col justify-between rounded-2xl p-4 text-left transition-colors [&_svg]:size-6", templateId === t.id && initialTemplate ? "bg-primary text-primary-fg" : "bg-surface-2 text-ink hover:bg-surface-3")}
              >
                <span className="text-primary-text">{KINDS[t.id].icon}</span>
                <span className="font-display text-lg font-bold uppercase leading-tight">{KINDS[t.id].label}</span>
              </button>
            ))}
          </div>
        </>
      ) : null}

      {step === "schools" ? (
        <>
          <h1 className="display-lg mb-1 text-ink">Who&apos;s it for?</h1>
          <p className="mb-6 text-muted">{KINDS[templateId].label} · up to {cap}</p>
          {contacts.length === 0 ? <p className="rounded-2xl bg-surface-2 p-5 text-ink">Add schools on the Schools tab first.</p> : null}
          <ul className="space-y-2" data-testid="school-picker">
            {contacts.map((c) => {
              const check = checkRecipient(c, templateId, state.emails, today);
              if (check.level === "block") {
                return (
                  <li key={c.id} className="flex items-center gap-4 rounded-2xl bg-surface-2 px-4 py-3 opacity-60">
                    <span className="size-7 shrink-0 rounded-full border-2 border-line" aria-hidden />
                    <span className="min-w-0"><span className="block font-semibold text-ink">{c.schoolName}</span><span className="block text-sm text-muted">{check.message}</span></span>
                    <input type="checkbox" className="sr-only" disabled aria-label={c.schoolName} />
                  </li>
                );
              }
              const on = selected.includes(c.id);
              return (
                <li key={c.id}>
                  <label className={cn("flex min-h-16 cursor-pointer items-center gap-4 rounded-2xl px-4 py-3 transition-colors", on ? "bg-primary-soft ring-2 ring-primary" : "bg-surface-2 hover:bg-surface-3")}>
                    <input type="checkbox" className="peer sr-only" checked={on} aria-label={c.schoolName} onChange={() => setSelected((sel) => (on ? sel.filter((x) => x !== c.id) : sel.length >= cap ? sel : [...sel, c.id]))} />
                    <span className={cn("grid size-7 shrink-0 place-items-center rounded-full border-2", on ? "border-primary bg-primary text-primary-fg" : "border-line-strong")}>{on ? <Check className="size-4" strokeWidth={3} aria-hidden /> : null}</span>
                    <span className="min-w-0">
                      <span className="block font-semibold text-ink">{c.schoolName}</span>
                      {check.level === "warn" ? <span className="block text-sm text-warning">{check.message}</span> : <span className="block text-sm text-muted">{c.coachName}</span>}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          <Pill className="mt-6 w-full" disabled={!selected.length} onClick={() => { setIndex(0); setApproved([]); setStep(needsDetails(templateId) ? "details" : "review"); }} data-testid="schools-next">
            Next{selected.length ? ` · ${selected.length}` : ""}
          </Pill>
        </>
      ) : null}

      {step === "details" ? (
        <>
          <h1 className="display-lg mb-6 text-ink">A few details</h1>
          <div className="space-y-4">
            {template.extras.filter((f) => !f.perSchool).map((f) => (
              <label key={f.key} className="block">
                <span className="mb-1.5 block font-semibold text-ink">{f.label}{f.required ? "" : <span className="font-normal text-subtle"> (optional)</span>}</span>
                {f.multiline ? (
                  <textarea id={`x-${f.key}`} rows={3} value={extras[f.key] ?? ""} placeholder={f.placeholder.replace(/^e\.g\.\s*/, "")} onChange={(e) => setExtras((x) => ({ ...x, [f.key]: e.target.value }))} className="w-full rounded-2xl bg-surface-2 p-4 text-base text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-ring" />
                ) : (
                  <input id={`x-${f.key}`} value={extras[f.key] ?? ""} placeholder={f.placeholder.replace(/^e\.g\.\s*/, "")} onChange={(e) => setExtras((x) => ({ ...x, [f.key]: e.target.value }))} className="h-14 w-full rounded-2xl bg-surface-2 px-4 text-base text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-ring" />
                )}
              </label>
            ))}
          </div>
          <Pill className="mt-6 w-full" disabled={template.extras.some((f) => !f.perSchool && f.required && !(extras[f.key] ?? "").trim())} onClick={() => { remember(); setStep("review"); }}>Next</Pill>
        </>
      ) : null}

      {step === "review" && selected.length ? (() => {
        const cid = selected[Math.min(index, selected.length - 1)]!;
        const d = draftFor(cid);
        const last = index >= selected.length - 1;
        const approveAndNext = () => {
          const next = approved.includes(cid) ? approved : [...approved, cid];
          setApproved(next);
          setError(null);
          if (last) finish(next);
          else setIndex(index + 1);
        };
        const skip = () => {
          setError(null);
          if (last) finish(approved);
          else setIndex(index + 1);
        };
        return (
          <div data-testid="draft-card">
            <p className="text-sm font-semibold text-muted">{index + 1} of {selected.length}{needsApproval(settings, templateId) ? " · Coach will check it" : ""}</p>
            <h1 className="display-lg mb-4 text-ink">{d.contact.schoolName}</h1>
            {whyField ? (
              <div className="mb-4 rounded-2xl bg-primary-soft p-4" data-testid="why-picker">
                <p className="font-display text-lg font-bold uppercase text-primary-soft-fg">Why {d.contact.schoolName}?{whyField.required ? "" : <span className="font-sans text-sm font-semibold normal-case opacity-70"> (optional)</span>}</p>
                <p className="mb-3 text-sm text-primary-soft-fg/80">Tap the {MAX_WHY === 2 ? "one or two" : "reasons"} that are true for you. They&apos;re written into your email.</p>
                <div className="flex flex-wrap gap-2" role="group" aria-label={`Why ${d.contact.schoolName}`}>
                  {whyOptions(athlete, d.contact).map((o) => {
                    const on = picksFor(cid).includes(o.id);
                    return (
                      <button
                        key={o.id}
                        type="button"
                        aria-pressed={on}
                        data-testid={`why-${o.id}`}
                        onClick={() => {
                          setWhyPicks((x) => ({ ...x, [cid]: toggleWhy(picksFor(cid), o.id) }));
                          setEdits((x) => { const n = { ...x }; delete n[cid]; return n; });
                        }}
                        className={cn("inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 py-2 text-left text-sm font-semibold transition-colors", on ? "bg-primary text-primary-fg" : "bg-surface text-ink hover:bg-surface-3")}
                      >
                        {on ? <Check className="size-4 shrink-0" aria-hidden /> : null}{o.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
            <div className="overflow-hidden rounded-2xl bg-surface-2">
              <p className="border-b border-line px-4 py-3 text-sm text-muted">To <span className="font-semibold text-ink">{d.contact.coachName}</span>{d.contact.isSample ? <span className="text-[0.75rem]"> (sample)</span> : d.contact.coachEmail ? <span className="text-[0.75rem]"> · {d.contact.coachEmail}</span> : null}</p>
              <input aria-label="Subject" value={d.subject} onChange={(e) => setEdits((x) => ({ ...x, [cid]: { subject: e.target.value, body: d.body } }))} className="w-full border-b border-line bg-transparent px-4 py-3 font-semibold text-ink focus:outline-none" />
              <textarea aria-label="Message" value={d.body} rows={Math.min(18, d.body.split("\n").length + 1)} onChange={(e) => setEdits((x) => ({ ...x, [cid]: { subject: d.subject, body: e.target.value } }))} className="w-full resize-y bg-transparent px-4 py-3 text-[0.9375rem] leading-relaxed text-ink focus:outline-none" />
            </div>
            {template.extras.some((f) => f.remember) ? (
              <details className="mt-3 rounded-2xl bg-surface-2 px-4 py-3" open={!extras.clipTime && !extras.clipPlay}>
                <summary className="cursor-pointer font-semibold text-ink">Your best play{template.extras.some((f) => f.key === "improving") ? " & what you're improving" : ""}</summary>
                <div className="mt-3 grid gap-2 sm:grid-cols-[120px_1fr]">
                  {template.extras.filter((f) => f.remember).map((f) => (
                    <input key={f.key} aria-label={f.label} value={extras[f.key] ?? ""} placeholder={f.key === "improving" ? `Working on: ${f.placeholder}` : f.placeholder}
                      onChange={(e) => { const v = e.target.value; setExtras((x) => ({ ...x, [f.key]: v })); setEdits({}); }}
                      onBlur={remember}
                      className={cn("h-12 rounded-xl bg-surface px-3 text-base text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-ring", f.key === "improving" && "sm:col-span-2")} />
                  ))}
                </div>
              </details>
            ) : null}
            <div className="mt-3">
              <Switch label="Add my GPA & test scores" description={<span className="inline-flex items-center gap-1"><Lock className="size-3" aria-hidden />Private unless you turn this on</span>} checked={academics} onChange={setAcademics} />
            </div>
            {d.r.missingRecommended.includes("filmUrl") ? <p className="mt-3 text-sm text-warning">Coaches open film first. Add your Hudl link in <Link href="/athlete/profile#recruiting" className="font-semibold underline">your profile</Link>.</p> : null}
            {!d.r.missingRecommended.includes("filmUrl") && d.r.missingRecommended.includes("hook") ? <p className="mt-3 text-sm text-warning">Tip: tell them your best play&apos;s time so they start there.</p> : null}
            {d.blocking ? <p className="mt-3 text-sm font-semibold text-danger">{d.blocking}</p> : null}
            {error ? <p role="alert" className="mt-3 text-sm font-semibold text-danger">{error}</p> : null}
            <div className="mt-6 flex flex-col gap-3">
              <Pill onClick={approveAndNext} disabled={!!d.blocking} data-testid="approve-draft"><Check aria-hidden />Looks good</Pill>
              {selected.length > 1 ? <Pill tone="ghost" size="md" onClick={skip}>Skip this one</Pill> : null}
            </div>
          </div>
        );
      })() : null}
    </div>
  );
}
