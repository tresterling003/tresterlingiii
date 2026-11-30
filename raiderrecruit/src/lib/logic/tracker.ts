import { daysBetween } from "@/lib/dates";
import { CONTACTED_STATUSES, INACTIVE_STATUSES, INTEREST_STATUSES, statusMeta, type PipelineLane } from "@/lib/domain";
import type { ContactRecord } from "@/lib/types";

/** A follow-up is due when its date has arrived and the relationship is still open. */
export function isFollowUpDue(c: ContactRecord, today: string): boolean {
  if (INACTIVE_STATUSES.includes(c.status)) return false;
  if (c.status === "follow_up_due") return true;
  return !!c.followUpOn && daysBetween(today, c.followUpOn) <= 0;
}

export function hasCoachResponse(c: ContactRecord): boolean {
  return c.interactions.some((i) => i.direction === "inbound");
}

export function laneOf(c: ContactRecord): PipelineLane {
  return statusMeta(c.status).lane;
}

export interface TrackerSummary {
  total: number;
  contacted: number;
  responses: number;
  followUpsDue: number;
  interest: number;
  offers: number;
  committed: boolean;
  emailsLogged: number;
}

export function trackerSummary(contacts: ContactRecord[], today: string): TrackerSummary {
  return {
    total: contacts.length,
    contacted: contacts.filter((c) => CONTACTED_STATUSES.includes(c.status) || c.status === "no_longer_pursuing" && !!c.firstContactedOn).length,
    responses: contacts.filter(hasCoachResponse).length,
    followUpsDue: contacts.filter((c) => isFollowUpDue(c, today)).length,
    interest: contacts.filter((c) => INTEREST_STATUSES.includes(c.status) || c.interestLevel === "high").length,
    offers: contacts.filter((c) => c.offer).length,
    committed: contacts.some((c) => c.status === "committed"),
    emailsLogged: contacts.reduce((n, c) => n + c.interactions.filter((i) => i.channel === "email" && i.direction === "outbound").length, 0),
  };
}

/** Case- and punctuation-insensitive school key used to prevent duplicate records. */
export function schoolKey(name: string): string {
  return name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
}

export function findDuplicateSchool(contacts: ContactRecord[], athleteId: string, schoolName: string): ContactRecord | undefined {
  const key = schoolKey(schoolName);
  return contacts.find((c) => c.athleteId === athleteId && schoolKey(c.schoolName) === key);
}

/** "University of Houston. The" → "University of Houston" (a lookup that ran past the end of a sentence). */
export function cleanSchoolName(name: string): string {
  return name.replace(/\s+/g, " ").split(/(?<!\bSt)\.\s/)[0]!.replace(/[.,]+$/, "").trim();
}
