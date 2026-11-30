import { DIVISIONS, MEASUREMENTS } from "@/lib/domain";
import { positionWords } from "@/lib/email/templates";
import { cleanSchoolName, schoolKey } from "@/lib/logic/tracker";
import { rankCoaches } from "@/lib/schools/rank";
import { headlineStats, statGroupFor, statsProse } from "@/lib/stats";
import type { Athlete, CollegeEntry, ContactRecord, Division, StaffContact } from "@/lib/types";
import type { XlsxCell, XlsxSheet } from "@/lib/xlsx";

/**
 * A coach's emails to college coaches: recommend one player, or send the
 * prospect list with the Excel sheet. Same rules as the athletes' emails:
 * one email per college coach, written for them, sent from the coach's own
 * email. RaiderRecruit never sends anything itself.
 */

const SCHOOL = "Sunnyvale High School";
const SCHOOL_SHORT = "Sunnyvale HS (TX)";

export interface Sender { name: string; title: string; email: string }

export interface Recipient {
  key: string;
  school: string;
  division: Division | null;
  coachName: string;
  coachTitle: string;
  email: string;
  /** Coach's college list, or a school on this player's own list. */
  source: "list" | "player";
  /** Everyone on staff with an email, to switch coaches. */
  staff: StaffContact[];
}

/** The best coach to email: the position coach for a player, the recruiting coordinator for a list. */
export function pickCoach(staff: StaffContact[], position: string): StaffContact | null {
  const withEmail = staff.filter((c) => c.email);
  if (!withEmail.length) return null;
  const { coaches, bestIndex } = rankCoaches(withEmail.map((c) => ({ ...c, roles: [] })), position);
  const best = coaches[bestIndex ?? 0];
  if (!best) return null;
  return { name: best.name, title: best.title, email: best.email, phone: best.phone, x: best.x, profileUrl: best.profileUrl };
}

/** Everyone the coach could send to: the College Database, plus (for one player) the schools on that player's list. */
export function recipientsFor(colleges: CollegeEntry[], position: string, playerContacts: ContactRecord[] = []): Recipient[] {
  const out: Recipient[] = [];
  const seen = new Set<string>();
  for (const c of colleges) {
    const pick = pickCoach(c.coaches, position);
    const key = schoolKey(c.name);
    seen.add(key);
    out.push({ key, school: cleanSchoolName(c.name), division: c.division, coachName: pick?.name ?? "", coachTitle: pick?.title ?? "", email: pick?.email ?? "", source: "list", staff: c.coaches.filter((s) => s.email) });
  }
  for (const c of playerContacts) {
    const key = schoolKey(c.schoolName);
    if (seen.has(key) || c.status === "no_longer_pursuing") continue;
    seen.add(key);
    const staff = [{ name: c.coachName, title: c.coachPosition, email: c.coachEmail }, ...(c.otherCoaches ?? [])].filter((s) => s.email);
    out.push({ key, school: cleanSchoolName(c.schoolName), division: c.division, coachName: c.coachName, coachTitle: c.coachPosition, email: c.coachEmail, source: "player", staff });
  }
  return out.sort((a, b) => Number(!a.email) - Number(!b.email) || a.school.localeCompare(b.school));
}

// ---------------------------------------------------------------------------
// Player facts
// ---------------------------------------------------------------------------

const first = (a: Athlete) => a.basic.firstName.trim() || "This player";
const fullName = (a: Athlete) => `${a.basic.firstName} ${a.basic.lastName}`.trim();
const lastName = (coachName: string) => coachName.replace(/^coach\s+/i, "").trim().split(/\s+/).at(-1) ?? "";
const sizeShort = (a: Athlete) => [a.athletic.heightIn !== null ? `${Math.floor(a.athletic.heightIn / 12)}'${a.athletic.heightIn % 12}` : "", a.athletic.weightLb !== null ? `${a.athletic.weightLb}` : ""].filter(Boolean).join(" ");
const film = (a: Athlete) => (a.recruiting.highlightUrl || a.recruiting.hudlUrl).trim();

function sizeWords(a: Athlete): string {
  const h = a.athletic.heightIn;
  const w = a.athletic.weightLb;
  const hs = h !== null ? `${Math.floor(h / 12)}'${h % 12}"` : "";
  return hs && w !== null ? `${hs} and ${w} pounds` : hs || (w !== null ? `${w} pounds` : "");
}

function verifiedProse(a: Athlete): string {
  const parts = MEASUREMENTS.filter((m) => a.athletic[m.key].source === "verified" && a.athletic[m.key].value !== null).map((m) => {
    const v = a.athletic[m.key].value!;
    return m.key === "forty" ? `a ${v} 40` : m.key === "shuttle" ? `a ${v} pro shuttle` : m.key === "vertical" ? `a ${v}-inch vertical` : `a ${Math.floor(v / 12)}'${Math.round(v % 12)}" broad jump`;
  });
  if (!parts.length) return "";
  return parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

/** The one number that sells a player in a list: verified 40, else the top stat. */
function bestNumber(a: Athlete): string {
  const f = a.athletic.forty;
  if (f.value !== null && f.source === "verified") return `${f.value} 40 (verified)`;
  if (a.athletic.seasonStats) {
    const h = headlineStats(statGroupFor(a.basic.primaryPosition), a.athletic.seasonStats.values)[0];
    if (h) return `${h.value} ${h.label}`;
  }
  return "";
}

// ---------------------------------------------------------------------------
// Recommendation
// ---------------------------------------------------------------------------

export const TRAITS: { id: string; label: string; phrase: string }[] = [
  { id: "coachable", label: "Coachable", phrase: "extremely coachable" },
  { id: "worker", label: "Hard worker", phrase: "one of the hardest workers in our weight room" },
  { id: "leader", label: "Leader", phrase: "a leader in our locker room" },
  { id: "captain", label: "Team captain", phrase: "a team captain" },
  { id: "teammate", label: "Great teammate", phrase: "a great teammate" },
  { id: "student", label: "Strong student", phrase: "a strong student" },
  { id: "tough", label: "Tough and physical", phrase: "tough and physical" },
  { id: "smart", label: "Smart player", phrase: "a smart football player who picks things up fast" },
  { id: "versatile", label: "Versatile", phrase: "versatile enough to help at more than one spot" },
  { id: "improving", label: "Improving fast", phrase: "getting better every week" },
];
export const MAX_TRAITS = 3;
export const DEFAULT_TRAITS = ["coachable", "worker"];

const listJoin = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const sentence = (s: string) => { const t = s.trim(); if (!t) return ""; const c = t[0]!.toUpperCase() + t.slice(1); return /[.!?]$/.test(c) ? c : `${c}.`; };

function signature(s: Sender): string {
  return [s.name, `${s.title || "Recruiting Coordinator"}, ${SCHOOL} Football`, s.email].filter(Boolean).join("\n");
}

export interface DraftEmail { to: string; subject: string; body: string }

export function recommendEmail(a: Athlete, r: Pick<Recipient, "coachName" | "email" | "school">, sender: Sender, opts: { traits: string[]; note?: string; includeGpa?: boolean }): DraftEmail {
  const name = fullName(a);
  const f = first(a);
  const [posLower] = positionWords(a.basic.primaryPosition);
  const year = a.basic.gradYear ? `${a.basic.gradYear} ` : "";
  const subject = `Coach rec: ${[name, `${a.basic.gradYear ?? ""} ${a.basic.primaryPosition}`.trim(), sizeShort(a), SCHOOL_SHORT].filter(Boolean).join(" | ")}`;
  const size = sizeWords(a);
  const stats = a.athletic.seasonStats ? statsProse(statGroupFor(a.basic.primaryPosition), a.athletic.seasonStats.values) : "";
  const verified = verifiedProse(a);
  const p1 = [
    `I'm ${sender.name}${sender.title ? `, ${sender.title}` : ""} at ${SCHOOL} in Sunnyvale, Texas, and I want to put ${name} on your radar.`,
    `${f} is a ${year}${posLower || "player"}${size ? ` who stands ${size}` : ""}.`,
    stats ? `In ${a.athletic.seasonStats!.season}, ${f} had ${stats}.` : "",
    verified ? `${f} has ${verified}, verified at our testing.` : "",
  ].filter(Boolean).join(" ");
  const traits = TRAITS.filter((t) => opts.traits.includes(t.id)).map((t) => t.phrase);
  const p2 = [
    traits.length ? `${f} is ${listJoin(traits)}.` : "",
    opts.note ? sentence(opts.note) : "",
    `I believe ${f} can help your program, and I'd be glad to talk with you about ${f} anytime.`,
  ].filter(Boolean).join(" ");
  const facts = [
    film(a) ? `Film: ${film(a)}` : "",
    opts.includeGpa && a.academic.gpa !== null ? `GPA: ${a.academic.gpa} (${a.academic.gpaScale} scale)` : "",
  ].filter(Boolean).join("\n");
  const greet = lastName(r.coachName) ? `Coach ${lastName(r.coachName)},` : "Coach,";
  return { to: r.email, subject, body: [greet, p1, p2, facts, `Thank you for your time,\n${signature(sender)}`].filter(Boolean).join("\n\n") };
}

// ---------------------------------------------------------------------------
// Prospect list
// ---------------------------------------------------------------------------

export function classLabel(athletes: Athlete[]): string {
  const years = [...new Set(athletes.map((a) => a.basic.gradYear).filter((y): y is number => !!y))].sort();
  if (!years.length) return "Prospects";
  return years.length === 1 ? `Class of ${years[0]}` : `Classes of ${years.slice(0, -1).join(", ")} and ${years.at(-1)}`;
}

const byClassThenName = (a: Athlete, b: Athlete) => (a.basic.gradYear ?? 9999) - (b.basic.gradYear ?? 9999) || a.basic.lastName.localeCompare(b.basic.lastName);

export function prospectEmail(athletes: Athlete[], r: Pick<Recipient, "coachName" | "email"> | null, sender: Sender, opts: { note?: string } = {}): DraftEmail {
  const list = [...athletes].sort(byClassThenName);
  const n = list.length;
  const subject = `${SCHOOL_SHORT} prospects | ${classLabel(list)} | ${n} player${n === 1 ? "" : "s"}`;
  const withFilm = list.filter((a) => film(a)).length;
  const p1 = [
    `I'm ${sender.name}${sender.title ? `, ${sender.title}` : ""} at ${SCHOOL} in Sunnyvale, Texas. Attached is our prospect sheet with ${n} player${n === 1 ? "" : "s"} I believe can play college football, with size, measurables and stats for each.`,
    withFilm ? `${withFilm === n ? "Every one of them has" : `${withFilm} of them have`} film linked on the sheet.` : "",
  ].filter(Boolean).join(" ");
  const shown = list.slice(0, 8).map((a) => `• ${[fullName(a), `${a.basic.gradYear ?? ""} ${a.basic.primaryPosition}`.trim(), sizeShort(a), bestNumber(a), film(a)].filter(Boolean).join(" | ")}`);
  const more = n > 8 ? `+ ${n - 8} more on the sheet` : "";
  const p2 = [opts.note ? sentence(opts.note) : "", "I'd be glad to talk about any of them, get you more film, or set up a time for you to come by. Thank you for recruiting Sunnyvale."].filter(Boolean).join(" ");
  const greet = r ? (lastName(r.coachName) ? `Coach ${lastName(r.coachName)},` : "Coach,") : "Coaches,";
  return { to: r?.email ?? "", subject, body: [greet, p1, [...shown, more].filter(Boolean).join("\n"), p2, signature(sender)].join("\n\n") };
}

export function prospectSheet(athletes: Athlete[], sender: Sender, opts: { includeGpa?: boolean; today: string }): XlsxSheet {
  const list = [...athletes].sort(byClassThenName);
  const m = (a: Athlete, k: (typeof MEASUREMENTS)[number]["key"]): XlsxCell => {
    const x = a.athletic[k];
    if (x.value === null) return null;
    const v = k === "broad" ? `${Math.floor(x.value / 12)}'${Math.round(x.value % 12)}"` : String(x.value);
    return x.source === "verified" ? `${v} (verified)` : `${v} (self-reported)`;
  };
  const headers = ["Name", "Class", "Position", "Height", "Weight", "40", "Pro shuttle", "Vertical", "Broad jump", "Season stats", "Awards", "Film", "Hudl", ...(opts.includeGpa ? ["GPA"] : [])];
  const rows = list.map((a): XlsxCell[] => [
    fullName(a),
    a.basic.gradYear,
    a.basic.primaryPosition ? `${a.basic.primaryPosition}${a.basic.secondaryPosition ? ` / ${a.basic.secondaryPosition}` : ""}` : null,
    a.athletic.heightIn !== null ? `${Math.floor(a.athletic.heightIn / 12)}'${a.athletic.heightIn % 12}"` : null,
    a.athletic.weightLb,
    m(a, "forty"), m(a, "shuttle"), m(a, "vertical"), m(a, "broad"),
    a.athletic.seasonStats ? `${a.athletic.seasonStats.season}: ${statsProse(statGroupFor(a.basic.primaryPosition), a.athletic.seasonStats.values)}` : (a.athletic.stats || null),
    a.athletic.awards || null,
    a.recruiting.highlightUrl ? { text: "Highlights", link: a.recruiting.highlightUrl } : null,
    a.recruiting.hudlUrl ? { text: "Hudl", link: a.recruiting.hudlUrl } : null,
    ...(opts.includeGpa ? [a.academic.gpa !== null ? `${a.academic.gpa} (${a.academic.gpaScale})` : null] : []),
  ]);
  return {
    name: "Prospects",
    title: `${SCHOOL} Football · ${classLabel(list)} prospects`,
    subtitle: `Contact: ${sender.name}${sender.title ? `, ${sender.title}` : ""} · ${sender.email} · ${opts.today}`,
    headers,
    rows,
    widths: [24, 8, 10, 8, 8, 18, 18, 18, 18, 48, 30, 14, 10, ...(opts.includeGpa ? [12] : [])],
  };
}

export const divisionLabel = (d: Division | null) => (d ? DIVISIONS.find((x) => x.id === d)?.short ?? d : "");

// ---------------------------------------------------------------------------
// Mail links
// ---------------------------------------------------------------------------

const enc = (t: string) => encodeURIComponent(t.replace(/\r?\n/g, "\r\n"));
const okEmail = (e: string) => /^[^\s@?&#,]+@[^\s@?&#,]+$/.test(e.trim());

/** One email to one coach. */
export function mailto(d: DraftEmail): string {
  return `mailto:${okEmail(d.to) ? d.to.trim() : ""}?subject=${enc(d.subject)}&body=${enc(d.body)}`;
}

/** One email to many coaches, each hidden from the others (BCC). */
export function mailtoBcc(emails: string[], subject: string, body: string): string {
  const bcc = [...new Set(emails.map((e) => e.trim()).filter(okEmail))].join(",");
  return `mailto:?bcc=${encodeURIComponent(bcc)}&subject=${enc(subject)}&body=${enc(body)}`;
}
