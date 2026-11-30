import { statGroupFor } from "@/lib/stats";
import type { PositionGroup } from "@/lib/types";
import type { CoachRole, FoundCoach } from "./types";

/**
 * Ranking a staff list for one athlete: head coach, position coach,
 * recruiting, coordinator. Pure (no HTML parsing), so it runs in the
 * browser too (coach outreach picks the right coach per player).
 */
const OL_WORDS = /offensive line|\bo-?line\b|\bol\b|offensive tackles|offensive guards|centers/i;
const DL_WORDS = /defensive line|\bd-?line\b|\bdl\b|defensive front/i;
const LB_WORDS = /linebacker|\blbs?\b/i;
const DB_WORDS = /secondary|defensive backs|\bdbs?\b/i;
const SPEC_WORDS = /special teams/i;

/** Title patterns for each position, most specific first. */
const POSITION_MATCH: Record<string, RegExp[]> = {
  QB: [/quarterback|\bqbs?\b/i],
  RB: [/running back|\brbs?\b/i, /backfield|offensive backs/i],
  FB: [/fullback/i, /running back|\brbs?\b/i],
  WR: [/wide receiver|receivers|\bwrs?\b/i],
  TE: [/tight end|\btes?\b/i],
  OT: [OL_WORDS], OG: [OL_WORDS], C: [OL_WORDS],
  DT: [/defensive tackles|interior (?:defensive )?line/i, DL_WORDS],
  DE: [/defensive ends|\bedge\b|rush ends?/i, DL_WORDS],
  ILB: [/inside linebacker/i, LB_WORDS],
  OLB: [/outside linebacker|\bedge\b/i, LB_WORDS],
  CB: [/cornerback|corners|\bcbs?\b/i, /nickel/i, DB_WORDS],
  S: [/safet(?:y|ies)/i, DB_WORDS],
  K: [/kickers|specialists/i, SPEC_WORDS], P: [/punters|specialists/i, SPEC_WORDS], LS: [/long snap|specialists/i, SPEC_WORDS],
};
const OFFENSE: PositionGroup[] = ["QB", "RB", "WR", "TE", "OL"];
const DEFENSE: PositionGroup[] = ["DL", "LB", "CB", "S"];
const SUPPORT = /graduate assistant|\bg\.?a\.?\b|analyst|quality control|intern|student assistant|volunteer|offensive assistant|defensive assistant|special teams assistant/i;
const OFF_FIELD = /strength|conditioning|nutrition|equipment|video|operations|administration|player development|personnel|scouting|recruiting|director/i;
const RECRUITING = /recruiting|player personnel|high school (?:relations|personnel|scouting)|personnel director|director of personnel/i;

/** "Head Coach" as its own part of the title, not "Assistant Head Coach" or "Special Assistant to the Head Coach". */
function isHeadCoach(title: string): boolean {
  return title.split(/\s*(?:\/|,|&|\||;|\band\b)\s*|\s+[-–—]\s+/i).some((part) => /^(?:interim |acting )?head (?:football )?coach$/i.test(part.replace(/\s*\(.*?\)\s*/g, "").trim()));
}

/** How well a title matches the athlete's position: 0 = not at all, higher = more specific. */
function positionScore(title: string, position: string): number {
  const patterns = POSITION_MATCH[position] ?? [];
  const i = patterns.findIndex((re) => re.test(title));
  return i < 0 ? 0 : patterns.length - i;
}

/** Adds roles and orders coaches: head coach, position coach, recruiting, coordinator, everyone else. */
export function rankCoaches(coaches: FoundCoach[], position: string): { coaches: FoundCoach[]; bestIndex: number | null } {
  const group = position ? statGroupFor(position) : "ATH";
  const side = OFFENSE.includes(group) ? /offensive coordinator/i : DEFENSE.includes(group) ? /defensive coordinator/i : group === "SPEC" ? /special teams coordinator/i : null;
  const score = new Map<FoundCoach, number>();
  const withRoles = coaches.map((c) => {
    const roles: CoachRole[] = [];
    if (isHeadCoach(c.title)) roles.push("head");
    const fit = OFF_FIELD.test(c.title) && !/coach/i.test(c.title) ? 0 : positionScore(c.title, position);
    if (fit > 0) roles.push("position");
    if (side && side.test(c.title)) roles.push("coordinator");
    if (RECRUITING.test(c.title)) roles.push("recruiting");
    const out = { ...c, roles };
    score.set(out, fit);
    return out;
  });
  // Full-time position coaches beat graduate assistants and analysts.
  if (withRoles.some((c) => c.roles.includes("position") && !SUPPORT.test(c.title))) {
    for (const c of withRoles) if (SUPPORT.test(c.title)) { c.roles = c.roles.filter((r) => r !== "position"); score.set(c, 0); }
  }
  // Among position coaches, the most specific title wins ("Cornerbacks" over "Secondary"); assistants come after.
  const best = Math.max(0, ...withRoles.map((c) => score.get(c) ?? 0));
  // "Assistant Secondary Coach" is a helper; "Assistant Coach: Safeties" is the NCAA title for a full-time coach.
  const isAssistant = (t: string) => /\bassistant\b(?!\s*coach\b)/i.test(t.replace(/(?:assistant|associate) head coach/gi, ""));
  const rank = (c: FoundCoach) => (score.get(c) === best && best > 0 ? (isAssistant(c.title) ? 1 : 0) : 2);
  const weight = (c: FoundCoach) =>
    c.roles.includes("head") ? 0 : c.roles.includes("position") ? 1 + rank(c) / 10 : c.roles.includes("recruiting") ? 2 : c.roles.includes("coordinator") ? 3 : SUPPORT.test(c.title) ? 5 : 4;
  const ordered = withRoles.map((c, i) => ({ c, i })).sort((a, b) => weight(a.c) - weight(b.c) || a.i - b.i).map((x) => x.c);
  // Best first email: position coach, then an on-field recruiting coordinator,
  // then any recruiting staffer, then the side's coordinator, then the head coach.
  const preferences: ((c: FoundCoach) => boolean)[] = [
    (c) => c.roles.includes("position"),
    (c) => c.roles.includes("recruiting") && /coach|coordinator/i.test(c.title),
    (c) => c.roles.includes("recruiting"),
    (c) => c.roles.includes("coordinator"),
    (c) => c.roles.includes("head"),
  ];
  for (const test of preferences) {
    const i = ordered.findIndex(test);
    if (i >= 0) return { coaches: ordered, bestIndex: i };
  }
  return { coaches: ordered, bestIndex: null };
}

