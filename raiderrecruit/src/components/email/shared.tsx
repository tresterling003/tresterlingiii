"use client";

import { FlaskConical, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { Badge, SampleTag } from "@/components/ui/badge";
import type { EmailMessage, EmailSettings } from "@/lib/types";
import { cn } from "@/lib/utils";

export const STATUS_LABEL: Record<EmailMessage["status"], string> = {
  pending_approval: "Waiting for approval",
  returned: "Changes requested",
  ready: "Ready to send",
  sent_manual: "Sent",
  discarded: "Discarded",
};

export function EmailStatusBadge({ status }: { status: EmailMessage["status"] }) {
  const tone = status === "ready" ? "primary" : status === "sent_manual" ? "success" : status === "returned" ? "danger" : status === "pending_approval" ? "warning" : "muted";
  return <Badge tone={tone}>{STATUS_LABEL[status]}</Badge>;
}

/** Plain-text email rendered as it will read in a mail client. */
export function EmailBody({ subject, body, to, className, footer }: { subject: string; body: string; to: EmailMessage["to"]; className?: string; footer?: ReactNode }) {
  return (
    <div className={cn("overflow-hidden rounded-md border border-line bg-surface", className)}>
      <dl className="grid grid-cols-[64px_1fr] gap-x-3 gap-y-1 border-b border-line bg-surface-2 px-3.5 py-2.5 text-[0.8125rem]">
        <dt className="text-muted">To</dt>
        <dd className="min-w-0 text-ink"><span className="font-medium">{to.name}</span> <span className="break-all text-muted">&lt;{to.email}&gt;</span> <SampleTag className="ml-1" /></dd>
        <dt className="text-muted">Subject</dt>
        <dd className="min-w-0 font-semibold text-ink">{subject}</dd>
      </dl>
      <pre className="whitespace-pre-wrap break-words px-3.5 py-3 font-sans text-[0.875rem] leading-relaxed text-ink">{body}</pre>
      {footer ? <div className="border-t border-line px-3.5 py-2.5">{footer}</div> : null}
    </div>
  );
}

export function SandboxNotice({ settings, coordinator = false }: { settings: EmailSettings; coordinator?: boolean }) {
  return (
    <div className="mb-5 flex gap-3 rounded-lg border border-warning/30 bg-warning-soft px-4 py-3 text-[0.8125rem] text-ink">
      <FlaskConical className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      <div className="space-y-1">
        <p>
          <span className="font-semibold">Sandbox mode — RaiderRecruit never sends email.</span>{" "}
          {coordinator
            ? "Athletes prepare individually personalized emails here, you approve them if required, and each athlete sends from their own school email and logs it. Direct sending stays off until the district approves an email integration with delegated sign-in."
            : "Prepare individually personalized emails here. After review, send each one yourself from your school email, then log it so your tracker and follow-up reminders stay up to date."}
        </p>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
          <span className="inline-flex items-center gap-1"><ShieldCheck className="size-3.5" aria-hidden />One email per coach — never a group message</span>
          <span>Up to {settings.batchLimit} per batch · {settings.dailyLimit} per day</span>
          <span>{settings.approval === "none" ? "No coordinator approval required" : settings.approval === "all" ? "Coordinator approves every email" : "Coordinator approves introductions"}</span>
        </p>
      </div>
    </div>
  );
}

/** Copy text to the clipboard with a fallback for restricted browsers. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // fall through
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/** The message itself, ready to paste into an email's body (the subject is copied separately). */
export function emailAsText(e: Pick<EmailMessage, "subject" | "body">): string {
  return e.body.replace(/\r\n/g, "\n").trim();
}
