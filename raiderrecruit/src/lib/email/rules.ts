import { daysBetween, formatDate } from "@/lib/dates";
import type { ContactRecord, EmailMessage, EmailSettings, EmailTemplateId } from "@/lib/types";
import { getTemplate } from "./templates";

export const DEFAULT_EMAIL_SETTINGS: EmailSettings = {
  approval: "introductions",
  batchLimit: 10,
  dailyLimit: 15,
  followUpDays: 14,
  sendingEnabled: false,
};

/** How long the same template to the same school counts as a duplicate. */
export const DUPLICATE_WINDOW_DAYS = 14;

export interface RecipientCheck {
  level: "ok" | "warn" | "block";
  message?: string;
}

const ACTIVE: EmailMessage["status"][] = ["pending_approval", "returned", "ready", "sent_manual"];

/**
 * Prevents repeated or accidental outreach:
 *  • block: the same template is already in progress for this school, or was
 *    sent within the duplicate window, or the athlete stopped pursuing it;
 *  • warn: the message probably doesn't fit (introducing yourself to a school
 *    you've already contacted, following up on a school you never contacted).
 */
export function checkRecipient(contact: ContactRecord, templateId: EmailTemplateId, emails: EmailMessage[], today: string): RecipientCheck {
  if (contact.status === "no_longer_pursuing" && templateId !== "commitment" && templateId !== "thank_you") {
    return { level: "block", message: "You marked this school \"No longer pursuing.\"" };
  }
  const same = emails
    .filter((e) => e.contactId === contact.id && e.templateId === templateId && ACTIVE.includes(e.status))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (same) {
    if (same.status !== "sent_manual") return { level: "block", message: "This email is already in your outbox for this school." };
    const days = daysBetween((same.sentAt ?? same.createdAt).slice(0, 10), today);
    if (days < DUPLICATE_WINDOW_DAYS) return { level: "block", message: `You sent this email to ${contact.schoolName} ${days === 0 ? "today" : `${days} day${days === 1 ? "" : "s"} ago`}.` };
  }
  const t = getTemplate(templateId);
  const contacted = !!contact.firstContactedOn || emails.some((e) => e.contactId === contact.id && e.status === "sent_manual");
  if (t.audience === "new" && contacted) {
    return { level: "warn", message: `You already contacted this program${contact.firstContactedOn ? ` on ${formatDate(contact.firstContactedOn)}` : ""}. A follow-up is usually better than a second introduction.` };
  }
  if (t.audience === "contacted" && !contacted) {
    return { level: "warn", message: "You haven't contacted this program yet. Consider an introduction first." };
  }
  if (contact.status === "committed" && templateId === "commitment") {
    return { level: "warn", message: "This is the school you committed to. The commitment email is for the other programs." };
  }
  return { level: "ok" };
}

export function needsApproval(settings: EmailSettings, templateId: EmailTemplateId): boolean {
  if (settings.approval === "all") return true;
  if (settings.approval === "introductions") return templateId === "intro";
  return false;
}

/** Emails prepared today by this athlete (all non-discarded statuses). */
export function preparedToday(emails: EmailMessage[], athleteId: string, today: string): number {
  return emails.filter((e) => e.athleteId === athleteId && e.status !== "discarded" && e.createdAt.slice(0, 10) === today).length;
}

export function validateDraft(subject: string, body: string): string | null {
  if (!subject.trim()) return "Add a subject line.";
  if (subject.length > 150) return "Subject must be 150 characters or fewer.";
  if (!body.trim()) return "The email body is empty.";
  if (body.length > 5000) return "Email must be 5,000 characters or fewer.";
  if (/\{\{\s*[a-zA-Z]+\s*\}\}/.test(subject + body)) return "Replace the remaining {{placeholders}} before preparing.";
  return null;
}

/** mailto: link for one recipient (never multiple coaches on one message). */
export function mailtoHref(e: Pick<EmailMessage, "to" | "subject" | "body">): string {
  return `mailto:${encodeURIComponent(e.to.email)}?subject=${encodeURIComponent(e.subject)}&body=${encodeURIComponent(e.body)}`;
}
