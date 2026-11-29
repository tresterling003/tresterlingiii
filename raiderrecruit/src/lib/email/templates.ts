/**
 * Recruiting email templates and the rendering engine.
 *
 * Written to stand out in a coach's inbox, not to sound like every other
 * recruiting email:
 *   • subject lines lead with real numbers (class, position, size, verified
 *     measurables) — what coaches scan for;
 *   • the first line sends the coach straight to the athlete's best play
 *     ("Start my film at 0:42 — …");
 *   • a required, school-specific "why" sentence that only this athlete can
 *     write, so no two emails are the same;
 *   • short, confident, with one specific, easy ask.
 *
 * Rendering rules: lines that reference an empty variable are removed;
 * missing required details block approval; academic details appear only when
 * the athlete opts in. No AI service is involved.
 */
import { branding } from "@/config/branding";
import { formatDate } from "@/lib/dates";
import { GPA_SCALES, MEASUREMENTS, positionLabel } from "@/lib/domain";
import type { Athlete, ContactRecord, EmailTemplateId, TemplateOverride } from "@/lib/types";

export type TemplateCategory = "Outreach" | "Updates" | "Camps & visits" | "Relationship";

export interface ExtraField {
  key: string;
  label: string;
  placeholder: string;
  required?: boolean;
  multiline?: boolean;
  /** Asked separately for each school (e.g. "Why this school?"). */
  perSchool?: boolean;
  /** Remembered between emails on this device (e.g. the best-play timestamp). */
  remember?: boolean;
}

export interface EmailTemplate {
  id: EmailTemplateId;
  title: string;
  category: TemplateCategory;
  when: string;
  subject: string;
  body: string;
  requires: string[];
  recommends: string[];
  extras: ExtraField[];
  /** Include academic details by default (the athlete can still turn it off). */
  academicDefault?: boolean;
  /** Who this template is meant for. */
  audience: "new" | "contacted" | "any";
}

const SIGN_OFF = "{{signature}}";

const CLIP: ExtraField[] = [
  { key: "clipTime", label: "Your best play starts at", placeholder: "0:42", remember: true },
  { key: "clipPlay", label: "What happens on it", placeholder: "I beat press coverage and take it 74 yards", remember: true },
];
const WHY = (required: boolean): ExtraField => ({
  key: "why",
  label: "Why this school?",
  placeholder: "Something only true for them: their offense, a player, a game you watched, your major",
  perSchool: true,
  required,
  multiline: true,
});

export const TEMPLATES: EmailTemplate[] = [
  {
    id: "intro",
    title: "Initial recruiting introduction",
    category: "Outreach",
    when: "First contact with a program you haven't emailed before.",
    audience: "new",
    subject: "{{gradYear}} {{positionShort}} | {{heightWeightShort}} | {{bestNumber}} | {{hometown}}",
    body: `Coach {{coachLastName}},

Start my film at {{hook}}.
{{filmUrl}}

{{why}}

I'm {{athleteName}}, a {{gradYear}} {{position}} at {{highSchool}} in Sunnyvale, Texas.
{{sizeLine}}
{{stats}}
GPA {{gpa}}
{{testScores}}

If you have 90 seconds this week, I'd love your honest evaluation, even if it's what I need to work on to earn a spot at {{schoolName}}.

${SIGN_OFF}`,
    requires: ["gradYear", "position", "coachLastName", "why"],
    recommends: ["filmUrl", "hook"],
    extras: [WHY(true), ...CLIP],
  },
  {
    id: "follow_up",
    title: "Follow-up email",
    category: "Outreach",
    when: "You haven't heard back after about two weeks.",
    audience: "contacted",
    subject: "{{gradYear}} {{positionShort}} {{athleteName}} | following up | {{bestNumber}}",
    body: `Coach {{coachLastName}},

Following up on {{lastContactPhrase}}. If you only watch one play, start at {{hook}}.
{{filmUrl}}

{{stats}}

What would you need to see from me to stay on the {{schoolName}} board? A camp, a questionnaire, more film. I'll get it done.

${SIGN_OFF}`,
    requires: ["coachLastName"],
    recommends: ["filmUrl", "hook"],
    extras: [...CLIP],
  },
  {
    id: "film_update",
    title: "Updated highlight film",
    category: "Updates",
    when: "You've posted new or improved highlights.",
    audience: "any",
    subject: "New film | {{gradYear}} {{positionShort}} {{athleteName}} | {{bestNumber}}",
    body: `Coach {{coachLastName}},

New film. The best rep I've ever put on tape is at {{hook}}.
{{filmUrl}}

{{filmNote}}

Give me 60 seconds. I think it's worth it.

${SIGN_OFF}`,
    requires: ["filmUrl", "coachLastName"],
    recommends: ["hook"],
    extras: [...CLIP, { key: "filmNote", label: "What else is new in this film", placeholder: "Added my two touchdowns from the playoff game" }],
  },
  {
    id: "stats_update",
    title: "Season statistics update",
    category: "Updates",
    when: "Your season ends or you have a strong stretch of games.",
    audience: "any",
    subject: "{{gradYear}} {{positionShort}} {{athleteName}} | {{statsShort}}",
    body: `Coach {{coachLastName}},

My season in one line:
{{stats}}
{{awards}}

The best of it is at {{hook}}.
{{filmUrl}}

{{schoolName}} is still at the top of my list. What should I work on this offseason to help my chances with you?

${SIGN_OFF}`,
    requires: ["stats", "coachLastName"],
    recommends: ["filmUrl", "hook"],
    extras: [...CLIP],
  },
  {
    id: "camp_intro",
    title: "Camp introduction",
    category: "Camps & visits",
    when: "A week or two before you attend a program's camp.",
    audience: "any",
    subject: "See you at {{campName}} | {{gradYear}} {{positionShort}} {{athleteName}}",
    body: `Coach {{coachLastName}},

I'll be at {{campWhen}}. Watch me compete in the {{position}} group. I'll be the one who wants every rep.

Before you see me live:
{{filmUrl}}
Start at {{hook}}.

{{sizeLine}}

${SIGN_OFF}`,
    requires: ["campName", "coachLastName"],
    recommends: ["filmUrl"],
    extras: [
      { key: "campName", label: "Camp name", placeholder: "Winter Prospect Camp", required: true },
      { key: "campDate", label: "Camp date", placeholder: "Saturday, January 9" },
      ...CLIP,
    ],
  },
  {
    id: "camp_thanks",
    title: "Post-camp thank-you",
    category: "Camps & visits",
    when: "Within two or three days after a camp.",
    audience: "any",
    subject: "Thank you for {{campName}} | {{gradYear}} {{positionShort}} {{athleteName}}",
    body: `Coach {{coachLastName}},

Thank you for {{campName}}.
{{takeaway}}

I'm taking that coaching straight into my next workout. Could you give me an honest evaluation of how I stacked up against the other {{position}}s there?

{{filmUrl}}

${SIGN_OFF}`,
    requires: ["campName", "coachLastName"],
    recommends: [],
    extras: [
      { key: "campName", label: "Camp name", placeholder: "Winter Prospect Camp", required: true },
      { key: "takeaway", label: "One thing you learned there", placeholder: "Your release drill fixed how I beat press. I caught two deep balls in the 1-on-1s after it.", multiline: true },
    ],
  },
  {
    id: "visit_request",
    title: "College visit request",
    category: "Camps & visits",
    when: "You want to see campus and meet the staff.",
    audience: "contacted",
    subject: "Visit request | {{gradYear}} {{positionShort}} {{athleteName}}",
    body: `Coach {{coachLastName}},

My family and I want to see {{schoolName}} in person.
{{why}}

Dates that work for us: {{visitDates}}

Who's the best person to set up an unofficial visit? If there's a junior day or a game you'd recommend, we'll be there.

${SIGN_OFF}`,
    requires: ["coachLastName"],
    recommends: ["why", "visitDates"],
    extras: [WHY(false), { key: "visitDates", label: "Dates that work", placeholder: "Any Saturday in February" }],
  },
  {
    id: "academic",
    title: "Academic accomplishment",
    category: "Updates",
    when: "Honor roll, a strong test score, or an academic award.",
    audience: "contacted",
    academicDefault: true,
    subject: "Academic update | {{gradYear}} {{positionShort}} {{athleteName}}",
    body: `Coach {{coachLastName}},

{{accomplishment}}

GPA {{gpa}}
{{testScores}}
I plan to study {{intendedMajor}}.

You'll never have to worry about me in the classroom.

{{filmUrl}}

${SIGN_OFF}`,
    requires: ["accomplishment", "coachLastName"],
    recommends: [],
    extras: [{ key: "accomplishment", label: "Your news", placeholder: "I made the A honor roll for the fall semester.", required: true, multiline: true }],
  },
  {
    id: "athletic",
    title: "Athletic accomplishment",
    category: "Updates",
    when: "All-district honors, a record, or a big performance.",
    audience: "any",
    subject: "Big week | {{gradYear}} {{positionShort}} {{athleteName}} | {{bestNumber}}",
    body: `Coach {{coachLastName}},

{{accomplishment}}

See it at {{hook}}:
{{filmUrl}}

{{stats}}

Does this move me on your board? I'd value your honest take.

${SIGN_OFF}`,
    requires: ["accomplishment", "coachLastName"],
    recommends: ["filmUrl"],
    extras: [{ key: "accomplishment", label: "Your news", placeholder: "Named first-team all-district after 9 catches for 188 yards in the playoff win.", required: true, multiline: true }, ...CLIP],
  },
  {
    id: "continued_interest",
    title: "Continued recruiting interest",
    category: "Relationship",
    when: "Every month or two with programs you're serious about.",
    audience: "contacted",
    subject: "Still all-in on {{schoolName}} | {{gradYear}} {{positionShort}} {{athleteName}}",
    body: `Coach {{coachLastName}},

Checking in because {{schoolName}} is still my top choice.
{{why}}

Latest: {{stats}}
{{filmUrl}}

What's the one thing you'd need to see from me this year?

${SIGN_OFF}`,
    requires: ["coachLastName"],
    recommends: ["why", "filmUrl"],
    extras: [WHY(false)],
  },
  {
    id: "thank_you",
    title: "Thank-you email",
    category: "Relationship",
    when: "After a call, a visit, a letter, or an offer.",
    audience: "contacted",
    subject: "Thank you, Coach {{coachLastName}}",
    body: `Coach {{coachLastName}},

Thank you for {{reason}}. It meant a lot to me and my family.

I'll keep working, and I'll keep you posted.

${SIGN_OFF}`,
    requires: ["reason", "coachLastName"],
    recommends: [],
    extras: [{ key: "reason", label: "What you're thanking them for", placeholder: "calling me Tuesday and walking me through your offense", required: true }],
  },
  {
    id: "commitment",
    title: "Commitment communication",
    category: "Relationship",
    when: "After you commit — let other programs know, respectfully.",
    audience: "contacted",
    subject: "Thank you, Coach {{coachLastName}} | my decision",
    body: `Coach {{coachLastName}},

I wanted you to hear it from me first: I've committed to {{committedSchool}}.

Thank you for believing in me and for how you and your staff treated my family. I have a lot of respect for {{schoolName}}, and I hope our paths cross again.

${SIGN_OFF}`,
    requires: ["committedSchool", "coachLastName"],
    recommends: [],
    extras: [{ key: "committedSchool", label: "School you committed to", placeholder: "Northgate State University", required: true }],
  },
];

export const TEMPLATE_CATEGORIES: TemplateCategory[] = ["Outreach", "Updates", "Camps & visits", "Relationship"];

export function getTemplate(id: string, overrides?: Record<string, TemplateOverride>): EmailTemplate {
  const t = TEMPLATES.find((x) => x.id === id) ?? TEMPLATES[0]!;
  const o = overrides?.[t.id];
  return o ? { ...t, subject: o.subject, body: o.body } : t;
}

/** Variables available to every template, with descriptions for the editor. */
export const VARIABLES: { key: string; label: string }[] = [
  { key: "athleteName", label: "Athlete's full name" },
  { key: "firstName", label: "Athlete's first name" },
  { key: "gradYear", label: "Graduation year" },
  { key: "position", label: "Primary position" },
  { key: "positionShort", label: "Position abbreviation" },
  { key: "heightWeightShort", label: "6'1 178" },
  { key: "sizeLine", label: "Size + best verified number" },
  { key: "bestNumber", label: "Best verified measurable, e.g. 4.62 verified 40" },
  { key: "stats", label: "Season stats line" },
  { key: "statsShort", label: "Season stats (short, for subjects)" },
  { key: "awards", label: "Awards" },
  { key: "measurements", label: "Verified measurements only" },
  { key: "gpa", label: "GPA (only if the athlete includes academics)" },
  { key: "testScores", label: "SAT/ACT (only if included)" },
  { key: "intendedMajor", label: "Intended major (only if included)" },
  { key: "filmUrl", label: "Highlight film, or Hudl profile" },
  { key: "hudlUrl", label: "Hudl profile" },
  { key: "hook", label: "Best play: \"0:42 — I beat press…\"" },
  { key: "why", label: "Athlete's reason for this school" },
  { key: "highSchool", label: "High school" },
  { key: "hometown", label: "Sunnyvale, TX" },
  { key: "schoolName", label: "College name" },
  { key: "coachName", label: "Coach's full name" },
  { key: "coachLastName", label: "Coach's last name" },
  { key: "coachTitle", label: "Coach's title" },
  { key: "lastContactPhrase", label: "\"my email from Nov 12\"" },
  { key: "campWhen", label: "Camp name and date" },
  { key: "signature", label: "Athlete signature block" },
];

const LABELS: Record<string, string> = {
  filmUrl: "Your Hudl or highlight link (add it in Me → Edit profile)",
  heightWeight: "Height and weight",
  stats: "Season stats (add them in Me → Season stats)",
  gradYear: "Graduation year",
  position: "Primary position",
  coachLastName: "Coach name",
  campName: "Camp name",
  accomplishment: "Your news",
  reason: "What you're thanking them for",
  committedSchool: "School you committed to",
  visitDates: "Dates that work",
  why: "Why this school (one real reason)",
  hook: "Your best play",
};
export function variableLabel(key: string): string {
  return LABELS[key] ?? VARIABLES.find((v) => v.key === key)?.label ?? key;
}

export interface RenderInput {
  athlete: Athlete;
  contact: Pick<ContactRecord, "schoolName" | "coachName" | "coachPosition" | "lastContactedOn">;
  athleteEmail: string;
  coordinatorName: string;
  includeAcademics: boolean;
  extras: Record<string, string>;
}

export function coachLastName(coachName: string): string {
  const parts = coachName.replace(/^coach\s+/i, "").trim().split(/\s+/);
  return parts[parts.length - 1] ?? "";
}

const trimEnd = (s: string) => s.trim().replace(/[.!\s]+$/, "");

export function buildVariables(i: RenderInput): Record<string, string> {
  const a = i.athlete;
  const ex = Object.fromEntries(Object.entries(i.extras).map(([k, v]) => [k, (v ?? "").trim()]));
  const name = `${a.basic.firstName} ${a.basic.lastName}`.trim();
  const position = a.basic.primaryPosition ? positionLabel(a.basic.primaryPosition) : "";
  const hIn = a.athletic.heightIn;
  const heightShort = hIn !== null ? `${Math.floor(hIn / 12)}'${hIn % 12}` : "";
  const heightWeightShort = [heightShort, a.athletic.weightLb !== null ? `${a.athletic.weightLb}` : ""].filter(Boolean).join(" ");
  const verified = MEASUREMENTS.filter((m) => a.athletic[m.key].value !== null && a.athletic[m.key].source === "verified");
  const fmt = (k: (typeof MEASUREMENTS)[number]["key"]) => {
    const v = a.athletic[k].value!;
    return k === "forty" ? `${v} 40` : k === "shuttle" ? `${v} shuttle` : k === "vertical" ? `${v}" vertical` : `${Math.floor(v / 12)}'${Math.round(v % 12)}" broad`;
  };
  const best = verified[0] ? `${fmt(verified[0].key)} (verified)` : "";
  const bestNumber = verified[0] ? (verified[0].key === "forty" ? `${a.athletic.forty.value} verified 40` : `${fmt(verified[0].key)} verified`) : "";
  const sizeParts = [
    hIn !== null && a.athletic.weightLb !== null ? `${heightShort}, ${a.athletic.weightLb} lb` : heightShort || (a.athletic.weightLb !== null ? `${a.athletic.weightLb} lb` : ""),
    best,
  ].filter(Boolean);
  const scale = GPA_SCALES.find((s) => s.id === a.academic.gpaScale);
  const tests = [a.academic.sat ? `SAT ${a.academic.sat}` : "", a.academic.act ? `ACT ${a.academic.act}` : ""].filter(Boolean).join(" · ");
  const stats = a.athletic.stats.trim();
  const statsShort = stats.length > 70 ? `${stats.slice(0, 67).trimEnd()}…` : stats;
  const clipTime = ex.clipTime ?? "";
  const clipPlay = ex.clipPlay ? trimEnd(ex.clipPlay) : "";
  const hook = clipTime && clipPlay ? `${clipTime}: ${clipPlay}` : clipTime || clipPlay;
  const filmUrl = a.recruiting.highlightUrl || a.recruiting.hudlUrl;
  const signature = [
    [name, [a.basic.gradYear, a.basic.primaryPosition].filter(Boolean).join(" "), `${branding.schoolName} (TX)`].filter(Boolean).join(" | "),
    i.athleteEmail,
    i.coordinatorName ? `HS recruiting coordinator: ${i.coordinatorName}` : "",
  ].filter(Boolean).join("\n");
  return {
    athleteName: name,
    firstName: a.basic.firstName,
    gradYear: a.basic.gradYear ? String(a.basic.gradYear) : "",
    position,
    positionShort: a.basic.primaryPosition,
    heightWeightShort,
    sizeLine: sizeParts.join(" · "),
    bestNumber,
    stats,
    statsShort,
    awards: a.athletic.awards.trim(),
    measurements: verified.length ? `Verified: ${verified.map((m) => fmt(m.key)).join(" · ")}` : "",
    gpa: i.includeAcademics && a.academic.gpa !== null ? `${a.academic.gpa}${scale ? ` (${scale.id} scale)` : ""}` : "",
    testScores: i.includeAcademics ? tests : "",
    intendedMajor: i.includeAcademics ? a.academic.intendedMajor.trim() : "",
    filmUrl,
    hudlUrl: a.recruiting.hudlUrl,
    highSchool: branding.schoolName,
    hometown: "Sunnyvale, TX",
    schoolName: i.contact.schoolName,
    coachName: i.contact.coachName,
    coachLastName: coachLastName(i.contact.coachName),
    coachTitle: i.contact.coachPosition,
    lastContactPhrase: i.contact.lastContactedOn ? `my email from ${formatDate(i.contact.lastContactedOn)}` : "my last email",
    ...ex,
    clipPlay,
    hook,
    campWhen: ex.campName ? `${ex.campName}${ex.campDate ? ` on ${ex.campDate}` : ""}` : "",
    signature,
  };
}

const VAR = /\{\{\s*([a-zA-Z]+)\s*\}\}/g;

function fill(text: string, vars: Record<string, string>, dropEmptyLines: boolean): string {
  const lines = text.split("\n");
  const kept = dropEmptyLines
    ? lines.filter((line) => {
        const keys = [...line.matchAll(VAR)].map((m) => m[1]!);
        return keys.every((k) => (vars[k] ?? "").trim() !== "");
      })
    : lines;
  return kept
    .join("\n")
    .replace(VAR, (_, k: string) => vars[k] ?? "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export interface Rendered {
  subject: string;
  body: string;
  missingRequired: string[];
  missingRecommended: string[];
}

export function renderTemplate(t: EmailTemplate, input: RenderInput): Rendered {
  const vars = buildVariables(input);
  const missing = (keys: string[]) => keys.filter((k) => !(vars[k] ?? "").trim());
  // Subjects are pipe-separated segments: drop any segment left empty.
  const subject = fill(t.subject, vars, false)
    .split("|")
    .map((s) => s.trim().replace(/\s{2,}/g, " "))
    .filter(Boolean)
    .join(" | ");
  return {
    subject,
    body: fill(t.body, vars, true),
    missingRequired: missing(t.requires),
    missingRecommended: missing(t.recommends),
  };
}

/** Variables used in a template body or subject that the engine doesn't know. */
export function unknownVariables(text: string, extras: ExtraField[] = []): string[] {
  const known = new Set([...VARIABLES.map((v) => v.key), ...extras.map((e) => e.key), "clipTime", "clipPlay"]);
  return [...new Set([...text.matchAll(VAR)].map((m) => m[1]!).filter((k) => !known.has(k)))];
}
