/**
 * Recruiting email templates and the rendering engine.
 *
 * Every email reads like a sharp, coachable young man wrote it himself: two
 * real paragraphs a coach can read in under a minute, packed with what coaches
 * look for:
 *   • who he is, his size, season stats and verified numbers, in sentences;
 *   • the film link, with the timestamp of his best play;
 *   • one reason for *this* school, in his own words (required for intros);
 *   • that he competes, takes coaching, and what he's working to improve;
 *   • academics only if he chooses to include them;
 *   • a specific ask that fits his grade.
 * Subject lines read like a recruiting card: name | class position | size | best verified number.
 *
 * Template syntax: {{variable}} fills in a detail. Wrap optional parts in
 * [[ … ]]: the part is left out when a detail inside it is missing, so the
 * email still reads naturally. A line with a missing detail outside [[ ]] is
 * left out. Missing required details block approval. No AI service is involved.
 */
import { branding } from "@/config/branding";
import { formatDate, todayISO } from "@/lib/dates";
import { GPA_SCALES, MEASUREMENTS, positionLabel } from "@/lib/domain";
import { athleteGrade } from "@/lib/logic/stage";
import { currentSeason, statGroupFor, statLine, statsProse } from "@/lib/stats";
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
  { key: "clipPlay", label: "What happens on it", placeholder: "I read the quarterback's eyes, break on the ball and pick it off", remember: true },
];
const IMPROVING: ExtraField = {
  key: "improving",
  label: "What you're working to get better at",
  placeholder: "my footwork out of my backpedal",
  remember: true,
};
const WHY = (required: boolean): ExtraField => ({
  key: "why",
  label: "Why this school?",
  placeholder: "Something only true for them: how they use their safeties, a player you study, a game you watched, your major",
  perSchool: true,
  required,
  multiline: true,
});

// Optional parts sit in [[ ]]: a part is left out when any detail in it is
// missing, so every email reads naturally whatever the athlete has filled in.
export const TEMPLATES: EmailTemplate[] = [
  {
    id: "intro",
    title: "Initial recruiting introduction",
    category: "Outreach",
    when: "First contact with a program you haven't emailed before.",
    audience: "new",
    subject: "{{athleteName}} | {{gradYear}} {{positionShort}} | {{heightWeightShort}} | {{bestNumber}} | Sunnyvale HS (TX)",
    body: `Coach {{coachLastName}},

My name is {{athleteName}}, and I'm a {{gradYear}} {{positionLower}} at Sunnyvale High School in Sunnyvale, Texas. [[{{sizeSentence}} ]][[{{statsSentence}} ]][[{{measurablesSentence}} ]][[{{awardsSentence}}]]
[[Here is my highlight film: {{filmUrl}}]]
[[If you only have a minute, start at {{clipTime}}, where {{clipPlay}}.]]

[[{{why}} ]]I'd love the chance to earn a spot at {{schoolName}}. I compete on every rep, I take hard coaching well, and I hold myself to a high standard on and off the field[[. Right now I'm putting extra work into {{improving}}]]. [[{{academicSentence}} ]]{{askSentence}}

Thank you for your time, Coach. I look forward to hearing from you.

${SIGN_OFF}`,
    requires: ["gradYear", "position", "coachLastName", "why"],
    recommends: ["filmUrl", "hook"],
    extras: [WHY(true), ...CLIP, IMPROVING],
  },
  {
    id: "follow_up",
    title: "Follow-up email",
    category: "Outreach",
    when: "You haven't heard back after about two weeks.",
    audience: "contacted",
    subject: "{{athleteName}} | {{gradYear}} {{positionShort}} | Following up | {{bestNumber}}",
    body: `Coach {{coachLastName}},

I wanted to follow up on {{lastContactPhrase}}. I'm {{athleteName}}, a {{gradYear}} {{positionLower}} at Sunnyvale High School in Texas, and I'm still very interested in {{schoolName}}. [[{{sizeSentence}} ]][[{{statsSentence}} ]][[{{measurablesSentence}}]]
[[My updated film is here: {{filmUrl}}]]
[[The play I'd most like you to see starts at {{clipTime}}, where {{clipPlay}}.]]

I know your staff hears from a lot of players, so I'll keep this short: I want to earn a spot at {{schoolName}}, and I'm willing to do the work it takes. [[Right now I'm focused on {{improving}}. ]]What would you need to see from me to stay on your board, whether that's a camp, a questionnaire, or more film? I'll get it done.

Thank you for your time, Coach.

${SIGN_OFF}`,
    requires: ["coachLastName"],
    recommends: ["filmUrl", "hook"],
    extras: [...CLIP, IMPROVING],
  },
  {
    id: "film_update",
    title: "Updated highlight film",
    category: "Updates",
    when: "You've posted new or improved highlights.",
    audience: "any",
    subject: "New film | {{athleteName}} | {{gradYear}} {{positionShort}} | {{bestNumber}}",
    body: `Coach {{coachLastName}},

I just updated my highlight film, and I wanted you to be one of the first coaches to see it:
{{filmUrl}}
[[If you only watch one play, start at {{clipTime}}, where {{clipPlay}}.]][[ {{filmNote}}]]

[[{{statsSentence}} ]]I'm proud of the progress on this tape, but I know there's more to clean up, and I'd value your eye on it. [[I've been working on {{improving}}, and I think it shows. ]]Would you be willing to take a look and tell me what stands out, good or bad, and where I might fit at {{schoolName}}?

Thank you, Coach.

${SIGN_OFF}`,
    requires: ["filmUrl", "coachLastName"],
    recommends: ["hook"],
    extras: [...CLIP, { key: "filmNote", label: "What's new in this film", placeholder: "I added my two interceptions from the playoff game.", multiline: true }, IMPROVING],
  },
  {
    id: "stats_update",
    title: "Season statistics update",
    category: "Updates",
    when: "Your season ends or you have a strong stretch of games.",
    audience: "any",
    subject: "{{athleteName}} | {{gradYear}} {{positionShort}} | {{statsShort}}",
    body: `Coach {{coachLastName}},

With the season wrapping up, I wanted to send you my updated numbers. {{statsSentence}} [[{{awardsSentence}} ]][[{{measurablesSentence}} ]]I'm proud of what our team accomplished, but I'm already focused on getting better[[, and this offseason that means {{improving}}]].
[[My updated film is here: {{filmUrl}}]]
[[The best of it starts at {{clipTime}}, where {{clipPlay}}.]]

{{schoolName}} is still one of the programs I'm most interested in. I'd really value your honest feedback on where my game stands and what you'd want to see from me this offseason to help my chances with your staff.

Thank you for your time, Coach.

${SIGN_OFF}`,
    requires: ["stats", "coachLastName"],
    recommends: ["filmUrl", "hook"],
    extras: [...CLIP, IMPROVING],
  },
  {
    id: "camp_intro",
    title: "Camp introduction",
    category: "Camps & visits",
    when: "A week or two before you attend a program's camp.",
    audience: "any",
    subject: "{{athleteName}} | {{gradYear}} {{positionShort}} | Attending {{campName}}",
    body: `Coach {{coachLastName}},

My name is {{athleteName}}, a {{gradYear}} {{positionLower}} at Sunnyvale High School in Texas, and I'm registered for {{campWhen}}. I'll be working with the {{positionRoom}} group, and I'm looking forward to competing and learning from your staff. [[{{sizeSentence}} ]][[{{statsSentence}} ]][[{{measurablesSentence}}]]
[[Here is my film before you see me in person: {{filmUrl}}]]
[[If you only have a minute, start at {{clipTime}}, where {{clipPlay}}.]]

I'm coming to compete and to be coached. If there's anything specific you'd like to see from me at camp, I'd appreciate knowing ahead of time so I can show it. I'll make sure to introduce myself when I get there.

Thank you, Coach. See you soon.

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
    subject: "Thank you | {{campName}} | {{athleteName}} | {{gradYear}} {{positionShort}}",
    body: `Coach {{coachLastName}},

Thank you for the coaching at {{campName}}. I got a lot out of working with your staff. [[{{takeaway}} ]]Competing against that level of talent showed me exactly where my game is and where it needs to go.

I'm taking what I learned straight into my training. I'd really value your honest evaluation of how I performed compared to the other {{positionPlural}} there, and what you'd need to see from me to stay on {{schoolName}}'s radar.
[[My film, for reference: {{filmUrl}}]]

Thank you again, Coach.

${SIGN_OFF}`,
    requires: ["campName", "coachLastName"],
    recommends: [],
    extras: [
      { key: "campName", label: "Camp name", placeholder: "Winter Prospect Camp", required: true },
      { key: "takeaway", label: "One thing you learned there", placeholder: "Your drill on reading the quarterback's shoulders changed how I break on the ball.", multiline: true },
    ],
  },
  {
    id: "visit_request",
    title: "College visit request",
    category: "Camps & visits",
    when: "You want to see campus and meet the staff.",
    audience: "contacted",
    subject: "Unofficial visit | {{athleteName}} | {{gradYear}} {{positionShort}}",
    body: `Coach {{coachLastName}},

My family and I would like to set up an unofficial visit to {{schoolName}}[[; {{visitDates}} would work well for us]]. [[{{why}} ]]Seeing campus, meeting your staff, and learning how you develop your {{positionPlural}} would help me a great deal as I narrow my list.

Who is the best person to coordinate a visit with? If there's a junior day, a practice, or a game you'd recommend, we'd be glad to plan around it.
[[My latest film is here: {{filmUrl}}]]

Thank you, Coach.

${SIGN_OFF}`,
    requires: ["coachLastName"],
    recommends: ["why", "visitDates"],
    extras: [WHY(false), { key: "visitDates", label: "Dates that work", placeholder: "any Saturday in February" }],
  },
  {
    id: "academic",
    title: "Academic accomplishment",
    category: "Updates",
    when: "Honor roll, a strong test score, or an academic award.",
    audience: "contacted",
    academicDefault: true,
    subject: "Academic update | {{athleteName}} | {{gradYear}} {{positionShort}}",
    body: `Coach {{coachLastName}},

I wanted to share some news from the classroom: {{accomplishment}} [[{{academicSentence}} ]]I take my academics as seriously as my training, because I know that's part of being someone a program can count on.

On the field, I'm continuing to put in the work[[, especially on {{improving}}]]. [[{{statsSentence}} ]]{{schoolName}} is still a program I'm very interested in, and I'd welcome any feedback on what your staff would want to see from me next.
[[My film is here: {{filmUrl}}]]

Thank you, Coach.

${SIGN_OFF}`,
    requires: ["accomplishment", "coachLastName"],
    recommends: [],
    extras: [{ key: "accomplishment", label: "Your news", placeholder: "I made the A honor roll for the fall semester.", required: true, multiline: true }, IMPROVING],
  },
  {
    id: "athletic",
    title: "Athletic accomplishment",
    category: "Updates",
    when: "All-district honors, a record, or a big performance.",
    audience: "any",
    subject: "{{athleteName}} | {{gradYear}} {{positionShort}} | {{bestNumber}}",
    body: `Coach {{coachLastName}},

I wanted to share an update from this season: {{accomplishment}} [[{{statsSentence}}]]
[[You can see it on film here: {{filmUrl}}]]
[[Start at {{clipTime}}, where {{clipPlay}}.]]

I'm proud of it, but I'm not satisfied. I know there's another level to my game, and I'm working every day to get there[[. Right now that means {{improving}}]]. I'd value your honest take on where I stand with {{schoolName}} and what would help me most from here.

Thank you, Coach.

${SIGN_OFF}`,
    requires: ["accomplishment", "coachLastName"],
    recommends: ["filmUrl"],
    extras: [{ key: "accomplishment", label: "Your news", placeholder: "I was named first-team all-district after a three-interception season finale.", required: true, multiline: true }, ...CLIP, IMPROVING],
  },
  {
    id: "continued_interest",
    title: "Continued recruiting interest",
    category: "Relationship",
    when: "Every month or two with programs you're serious about.",
    audience: "contacted",
    subject: "{{athleteName}} | {{gradYear}} {{positionShort}} | Still very interested in {{schoolName}}",
    body: `Coach {{coachLastName}},

I wanted to check in and let you know that {{schoolName}} is still one of my top choices. [[{{why}} ]][[{{statsSentence}} ]][[{{measurablesSentence}}]]
[[My latest film is here: {{filmUrl}}]]

I'm continuing to work hard on and off the field[[, lately on {{improving}}]], and I want to keep earning my way onto your board. Is there anything specific you'd need to see from me this year, whether it's a camp, updated film, or my transcript? I'll make it happen.

Thank you for your time, Coach.

${SIGN_OFF}`,
    requires: ["coachLastName"],
    recommends: ["why", "filmUrl"],
    extras: [WHY(false), IMPROVING],
  },
  {
    id: "thank_you",
    title: "Thank-you email",
    category: "Relationship",
    when: "After a call, a visit, a letter, or an offer.",
    audience: "contacted",
    subject: "Thank you, Coach {{coachLastName}} | {{athleteName}}",
    body: `Coach {{coachLastName}},

Thank you for {{reason}}. It meant a lot to me and to my family, and I don't take the time you've invested in me for granted.

I'm going to keep working to prove I'm worth that investment, and I'll keep you updated on my progress. If there's ever anything you need from me, please don't hesitate to reach out.

Respectfully,

${SIGN_OFF}`,
    requires: ["reason", "coachLastName"],
    recommends: [],
    extras: [{ key: "reason", label: "What you're thanking them for", placeholder: "calling me Tuesday and walking me through how you use your safeties", required: true }],
  },
  {
    id: "commitment",
    title: "Commitment communication",
    category: "Relationship",
    when: "After you commit — let other programs know, respectfully.",
    audience: "contacted",
    subject: "Thank you, Coach {{coachLastName}} | My decision | {{athleteName}}",
    body: `Coach {{coachLastName}},

I wanted you to hear it from me first: I've decided to commit to {{committedSchool}}. This was one of the hardest decisions I've ever made, and part of what made it hard was how much I respect you and {{schoolName}}.

Thank you for your time, for believing in me, and for the way you and your staff treated my family throughout this process. I'm grateful for everything I learned from talking with you, and I hope our paths cross again.

Respectfully,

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
  { key: "positionLower", label: "Position in a sentence: \"safety\"" },
  { key: "positionPlural", label: "Plural: \"safeties\"" },
  { key: "positionRoom", label: "Position room: \"defensive back\"" },
  { key: "sizeSentence", label: "\"I'm 6'0\" and 210 pounds.\"" },
  { key: "statsSentence", label: "\"This season I had 41 catches for 688 yards…\"" },
  { key: "measurablesSentence", label: "\"My verified testing numbers include…\"" },
  { key: "awardsSentence", label: "\"My honors include…\"" },
  { key: "academicSentence", label: "\"In the classroom, I carry a 3.6 GPA…\" (only if included)" },
  { key: "askSentence", label: "Closing ask, fitted to the athlete's grade" },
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
  statsSentence: "Season stats (add them in Me → Season stats)",
  improving: "What you're working to get better at",
};
export function variableLabel(key: string): string {
  return LABELS[key] ?? VARIABLES.find((v) => v.key === key)?.label ?? key;
}

export interface RenderInput {
  athlete: Athlete;
  contact: Pick<ContactRecord, "schoolName" | "coachName" | "coachPosition" | "lastContactedOn">;
  athleteEmail: string;
  coordinatorName: string;
  coordinatorEmail?: string;
  includeAcademics: boolean;
  extras: Record<string, string>;
  /** YYYY-MM-DD; decides the athlete's grade (and so the closing ask). Defaults to today. */
  today?: string;
}

export function coachLastName(coachName: string): string {
  const parts = coachName.replace(/^coach\s+/i, "").trim().split(/\s+/);
  return parts[parts.length - 1] ?? "";
}

const trimEnd = (s: string) => s.trim().replace(/[.!\s]+$/, "");
/** A complete sentence: capitalized, ending in punctuation. */
const sentence = (s: string) => {
  const t = s.trim();
  if (!t) return "";
  const cap = t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?]["')]?$/.test(cap) ? cap : `${cap}.`;
};
/** A film link only counts if it points at the athlete's own page, not a site's homepage. */
const realLink = (url: string) => {
  try {
    const u = new URL(url);
    return (u.pathname.length > 1 || !!u.search) ? url : "";
  } catch {
    return "";
  }
};
/** A phrase that continues a sentence: no trailing period, lower-case start unless it's "I" or a name-like word. */
const phrase = (s: string) => {
  const t = trimEnd(s);
  return /^(I\b|I'|[A-Z]{2,}|[A-Z][a-z]+\s[A-Z])/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1);
};
const article = (word: string) => (/^[aeiou]/i.test(word) ? "an" : "a");

/** How each position reads in a sentence: "a safety", "your safety room", "the other safeties". */
const POSITION_WORDS: Record<string, [lower: string, plural: string, room: string]> = {
  QB: ["quarterback", "quarterbacks", "quarterback"], RB: ["running back", "running backs", "running back"], FB: ["fullback", "fullbacks", "running back"],
  WR: ["wide receiver", "wide receivers", "receiver"], TE: ["tight end", "tight ends", "tight end"],
  OT: ["offensive tackle", "offensive linemen", "offensive line"], OG: ["offensive guard", "offensive linemen", "offensive line"], C: ["center", "offensive linemen", "offensive line"],
  DT: ["defensive tackle", "defensive linemen", "defensive line"], DE: ["defensive end", "defensive linemen", "defensive line"],
  ILB: ["inside linebacker", "linebackers", "linebacker"], OLB: ["outside linebacker", "linebackers", "linebacker"],
  CB: ["cornerback", "cornerbacks", "defensive back"], S: ["safety", "safeties", "defensive back"],
  K: ["kicker", "kickers", "specialist"], P: ["punter", "punters", "specialist"], LS: ["long snapper", "long snappers", "specialist"],
  ATH: ["athlete", "athletes", "skill"],
};

/** [lower, plural, room] for a position code, e.g. S → ["safety", "safeties", "defensive back"]. */
export function positionWords(code: string): [string, string, string] {
  return (code && POSITION_WORDS[code]) || ["", "", ""];
}

function measurementProse(k: (typeof MEASUREMENTS)[number]["key"], v: number): string {
  if (k === "forty") return `a ${v} 40-yard dash`;
  if (k === "shuttle") return `a ${v} pro shuttle`;
  if (k === "vertical") return `a ${v}-inch vertical`;
  return `a ${Math.floor(v / 12)}'${Math.round(v % 12)}" broad jump`;
}

export function buildVariables(i: RenderInput): Record<string, string> {
  const a = i.athlete;
  const today = i.today ?? todayISO();
  const ex = Object.fromEntries(Object.entries(i.extras).map(([k, v]) => [k, (v ?? "").trim()]));
  const name = `${a.basic.firstName} ${a.basic.lastName}`.trim();
  const code = a.basic.primaryPosition;
  const position = code ? positionLabel(code) : "";
  const [positionLower, positionPlural, positionRoom] = (code && POSITION_WORDS[code]) || ["", "", ""];
  const hIn = a.athletic.heightIn;
  const w = a.athletic.weightLb;
  const heightShort = hIn !== null ? `${Math.floor(hIn / 12)}'${hIn % 12}` : "";
  const heightWeightShort = [heightShort, w !== null ? `${w}` : ""].filter(Boolean).join(" ");
  const sizeSentence = hIn !== null && w !== null ? `I'm ${heightShort}" and ${w} pounds.` : hIn !== null ? `I'm ${heightShort}".` : w !== null ? `I weigh ${w} pounds.` : "";
  const verified = MEASUREMENTS.filter((m) => a.athletic[m.key].value !== null && a.athletic[m.key].source === "verified");
  const fmt = (k: (typeof MEASUREMENTS)[number]["key"]) => {
    const v = a.athletic[k].value!;
    return k === "forty" ? `${v} 40` : k === "shuttle" ? `${v} shuttle` : k === "vertical" ? `${v}" vertical` : `${Math.floor(v / 12)}'${Math.round(v % 12)}" broad`;
  };
  const best = verified[0] ? `${fmt(verified[0].key)} (verified)` : "";
  const bestNumber = verified[0] ? (verified[0].key === "forty" ? `${a.athletic.forty.value} verified 40` : `${fmt(verified[0].key)} verified`) : "";
  const verifiedProse = verified.map((m) => measurementProse(m.key, a.athletic[m.key].value!));
  const measurablesSentence = verifiedProse.length
    ? `My verified testing numbers include ${verifiedProse.length === 1 ? verifiedProse[0] : `${verifiedProse.slice(0, -1).join(", ")} and ${verifiedProse[verifiedProse.length - 1]}`}.`
    : "";
  const sizeParts = [
    hIn !== null && w !== null ? `${heightShort}", ${w} lb` : heightShort ? `${heightShort}"` : (w !== null ? `${w} lb` : ""),
    best,
  ].filter(Boolean);

  // Season stats, as a sentence ("This season I had 41 catches for 688 yards and 7 touchdowns.").
  const group = statGroupFor(code);
  const ss = a.athletic.seasonStats;
  const prose = ss ? statsProse(group, ss.values) : "";
  const when = ss && ss.season < currentSeason(today) ? `In ${ss.season},` : "This season";
  const stats = a.athletic.stats.trim();
  const statsSentence = prose
    ? `${when} I ${/^(completed|made|threw|ran|hit|averaged)/.test(prose) ? prose : `had ${prose}`}.`
    : stats ? `My stats: ${trimEnd(stats.replace(/^\d{4}:\s*/, ""))}.` : "";
  const line = ss ? statLine(group, ss.season, ss.values) : "";
  const statsShort = line || (stats.length > 60 ? stats.slice(0, 60).replace(/[\s,;:·-]+\S*$/, "") : stats);
  const awards = a.athletic.awards.trim();
  const awardsSentence = awards ? `My honors include ${phrase(awards)}.` : "";

  // Academics, only when the athlete chooses to include them.
  const scale = GPA_SCALES.find((s) => s.id === a.academic.gpaScale);
  const tests = [a.academic.sat ? `SAT ${a.academic.sat}` : "", a.academic.act ? `ACT ${a.academic.act}` : ""].filter(Boolean).join(" · ");
  const major = a.academic.intendedMajor.trim();
  const academicParts = i.includeAcademics ? [
    a.academic.gpa !== null ? `carry a ${a.academic.gpa} GPA${scale && scale.id !== "4.0" ? ` on a ${scale.id} scale` : ""}` : "",
    a.academic.sat ? `scored ${a.academic.sat} on the SAT` : "",
    a.academic.act ? `scored ${a.academic.act} on the ACT` : "",
    major ? `plan to study ${phrase(major)}` : "",
  ].filter(Boolean) : [];
  const academicSentence = academicParts.length
    ? `In the classroom, I ${academicParts.length === 1 ? academicParts[0] : `${academicParts.slice(0, -1).join(", ")}${academicParts.length > 2 ? "," : ""} and ${academicParts[academicParts.length - 1]}`}.`
    : "";

  // The closing ask fits where the athlete is in the process.
  const grade = athleteGrade(a, today);
  const pos = positionLower || "player";
  const hasFilm = !!(realLink(a.recruiting.highlightUrl) || realLink(a.recruiting.hudlUrl));
  const askSentence = grade !== null && grade <= 10
    ? `I know it's early in my process, so I'd value knowing what your staff looks for in ${article(pos)} ${pos}, and whether there's a camp where I could compete in front of you.`
    : grade === 12
      ? `If you're still looking at ${positionPlural || "players"} in my class, I'd love the chance to be considered, and I'd appreciate ${hasFilm ? "your honest evaluation of my film" : "the chance to send you my film"}.`
      : hasFilm
        ? `When you have a chance to watch my film, I'd value your honest evaluation, along with what you'd need to see from me to stay on your board and which camps your staff will be working this summer.`
        : `I'd value knowing what you'd need to see from me to stay on your board, and which camps your staff will be working this summer.`;

  const filmUrl = realLink(a.recruiting.highlightUrl) || realLink(a.recruiting.hudlUrl);
  // The best-play timestamp only makes sense next to a film link.
  const clipTime = filmUrl ? ex.clipTime ?? "" : "";
  const clipPlay = filmUrl && ex.clipPlay ? phrase(ex.clipPlay) : "";
  const hook = clipTime && clipPlay ? `${clipTime}: ${clipPlay}` : clipTime || clipPlay;
  const signature = [
    name,
    [[a.basic.gradYear, position].filter(Boolean).join(" "), `${branding.schoolName} (Sunnyvale, TX)`].filter(Boolean).join(" | "),
    [sizeParts.join(" | "), i.includeAcademics && a.academic.gpa !== null ? `${a.academic.gpa} GPA` : ""].filter(Boolean).join(" | "),
    filmUrl ? `Film: ${filmUrl}` : "",
    [i.athleteEmail, a.basic.phone ? `Cell: ${a.basic.phone}` : ""].filter(Boolean).join(" | "),
    i.coordinatorName ? `Sunnyvale HS recruiting coordinator: ${i.coordinatorName}${i.coordinatorEmail ? ` (${i.coordinatorEmail})` : ""}` : "",
  ].filter(Boolean).join("\n");
  return {
    athleteName: name,
    firstName: a.basic.firstName,
    gradYear: a.basic.gradYear ? String(a.basic.gradYear) : "",
    position,
    positionShort: code,
    positionLower,
    positionPlural,
    positionRoom,
    heightWeightShort,
    sizeLine: sizeParts.join(" · "),
    sizeSentence,
    bestNumber,
    stats,
    statsShort,
    statsSentence,
    awards,
    awardsSentence,
    measurements: verified.length ? `Verified: ${verified.map((m) => fmt(m.key)).join(" · ")}` : "",
    measurablesSentence,
    gpa: i.includeAcademics && a.academic.gpa !== null ? `${a.academic.gpa}${scale ? ` (${scale.id} scale)` : ""}` : "",
    testScores: i.includeAcademics ? tests : "",
    intendedMajor: i.includeAcademics ? major : "",
    academicSentence,
    askSentence,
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
    why: sentence(ex.why ?? ""),
    takeaway: sentence(ex.takeaway ?? ""),
    accomplishment: sentence(ex.accomplishment ?? ""),
    filmNote: sentence(ex.filmNote ?? ""),
    improving: ex.improving ? phrase(ex.improving) : "",
    visitDates: ex.visitDates ? phrase(ex.visitDates) : "",
    reason: ex.reason ? trimEnd(ex.reason) : "",
    clipTime,
    clipPlay,
    hook,
    campWhen: ex.campName ? `${ex.campName}${ex.campDate ? ` on ${ex.campDate}` : ""}` : "",
    signature,
  };
}

const VAR = /\{\{\s*([a-zA-Z]+)\s*\}\}/g;
/** An optional part: [[ … ]]. Left out when any detail inside it is missing. */
const OPTIONAL = /\[\[([^\]]*(?:\](?!\])[^\]]*)*)\]\]/g;

const filled = (vars: Record<string, string>, k: string) => (vars[k] ?? "").trim() !== "";

/** Tidy spacing and punctuation left behind by missing details. */
function tidyLine(line: string): string {
  return line
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +([.,;:!?])(?=\s|$)/g, "$1")
    .replace(/([.!?])\.(?=\s|$)/g, "$1")
    .replace(/\(\s*\)/g, "")
    .trim();
}

function fill(text: string, vars: Record<string, string>, dropEmptyLines: boolean): string {
  const out: string[] = [];
  for (const line of text.split("\n")) {
    // 1. Optional parts: keep only when every detail inside is filled in.
    const withParts = line.replace(OPTIONAL, (_, inner: string) => ([...inner.matchAll(VAR)].every((m) => filled(vars, m[1]!)) ? inner : ""));
    // 2. A line with a missing detail outside any optional part is left out.
    if (dropEmptyLines && [...withParts.matchAll(VAR)].some((m) => !filled(vars, m[1]!))) continue;
    const result = tidyLine(withParts.replace(VAR, (_, k: string) => vars[k] ?? ""));
    // 3. A line that only held optional parts disappears instead of leaving a gap.
    if (!result && line.trim()) continue;
    out.push(result);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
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
  const known = new Set([...VARIABLES.map((v) => v.key), ...extras.map((e) => e.key), "clipTime", "clipPlay", "improving"]);
  return [...new Set([...text.matchAll(VAR)].map((m) => m[1]!).filter((k) => !known.has(k)))];
}
