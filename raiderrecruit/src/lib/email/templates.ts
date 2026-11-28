/**
 * Recruiting email templates and the rendering engine.
 *
 * Templates are plain text with {{variables}}. Rendering rules:
 *   • Any line that references an empty variable is removed, so optional
 *     details (GPA, test scores, film…) simply disappear when not available.
 *   • Required variables that are missing are reported as blocking issues;
 *     recommended ones as warnings.
 *   • Academic details (GPA, test scores, intended major) are included only
 *     when the athlete explicitly opts in for that batch — they're private by
 *     default.
 * No AI service is involved: copy is generated from structured templates.
 */
import { branding } from "@/config/branding";
import { formatDate } from "@/lib/dates";
import { GPA_SCALES, MEASUREMENTS, formatHeight, positionLabel } from "@/lib/domain";
import type { Athlete, ContactRecord, EmailTemplateId, TemplateOverride } from "@/lib/types";

export type TemplateCategory = "Outreach" | "Updates" | "Camps & visits" | "Relationship";

export interface ExtraField {
  key: string;
  label: string;
  placeholder: string;
  required?: boolean;
  multiline?: boolean;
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

export const TEMPLATES: EmailTemplate[] = [
  {
    id: "intro",
    title: "Initial recruiting introduction",
    category: "Outreach",
    when: "First contact with a program you haven't emailed before.",
    audience: "new",
    subject: "{{gradYear}} {{positionShort}} | {{athleteName}} | {{highSchool}}, TX",
    body: `Coach {{coachLastName}},

My name is {{athleteName}}, and I'm a Class of {{gradYear}} {{position}} at {{highSchool}} in Sunnyvale, Texas. I'm very interested in {{schoolName}}, and I'd like to introduce myself as a prospect for your program.

Height / weight: {{heightWeight}}
{{stats}}
{{measurements}}
GPA: {{gpa}}
Test scores: {{testScores}}
Intended major: {{intendedMajor}}
Film: {{filmUrl}}

I'd appreciate the chance to learn more about your program and what you look for in a {{position}}. Please let me know if there's anything else you need from me.

Thank you for your time,

${SIGN_OFF}`,
    requires: ["gradYear", "position", "coachLastName"],
    recommends: ["filmUrl", "heightWeight"],
    extras: [],
  },
  {
    id: "follow_up",
    title: "Follow-up email",
    category: "Outreach",
    when: "You haven't heard back after about two weeks.",
    audience: "contacted",
    subject: "Following up: {{athleteName}}, {{gradYear}} {{positionShort}}, {{highSchool}}",
    body: `Coach {{coachLastName}},

I wanted to follow up on {{lastContactPhrase}}. I'm still very interested in {{schoolName}} and would love to know whether you've had a chance to look at my film.

Film: {{filmUrl}}
{{stats}}

If there's a camp, questionnaire, or anything else that would help you evaluate me, please let me know.

Thank you,

${SIGN_OFF}`,
    requires: ["coachLastName"],
    recommends: ["filmUrl"],
    extras: [],
  },
  {
    id: "film_update",
    title: "Updated highlight film",
    category: "Updates",
    when: "You've posted new or improved highlights.",
    audience: "any",
    subject: "Updated film: {{athleteName}}, {{gradYear}} {{positionShort}}",
    body: `Coach {{coachLastName}},

I've updated my highlight film and wanted to share it with you and the {{schoolName}} staff.

Updated film: {{filmUrl}}
What's new: {{filmNote}}
{{stats}}

I'm still very interested in {{schoolName}}. Thank you for taking a look.

${SIGN_OFF}`,
    requires: ["filmUrl", "coachLastName"],
    recommends: [],
    extras: [{ key: "filmNote", label: "What's new in this film", placeholder: "e.g. Added my two touchdowns from the playoff game" }],
  },
  {
    id: "stats_update",
    title: "Season statistics update",
    category: "Updates",
    when: "Your season ends or you have a strong stretch of games.",
    audience: "any",
    subject: "Season update: {{athleteName}}, {{gradYear}} {{positionShort}}, {{highSchool}}",
    body: `Coach {{coachLastName}},

I wanted to update you on my season at {{highSchool}}.

{{stats}}
{{awards}}
{{measurements}}
Film: {{filmUrl}}

I'm continuing to work on my game and remain very interested in {{schoolName}}.

Thank you,

${SIGN_OFF}`,
    requires: ["stats", "coachLastName"],
    recommends: ["filmUrl"],
    extras: [],
  },
  {
    id: "camp_intro",
    title: "Camp introduction",
    category: "Camps & visits",
    when: "A week or two before you attend a program's camp.",
    audience: "any",
    subject: "Attending {{campName}}: {{athleteName}}, {{gradYear}} {{positionShort}}",
    body: `Coach {{coachLastName}},

I'm planning to attend {{campName}} and wanted to introduce myself before camp.
Camp date: {{campDate}}

I'm a Class of {{gradYear}} {{position}} at {{highSchool}} in Sunnyvale, Texas.
Height / weight: {{heightWeight}}
{{measurements}}
Film: {{filmUrl}}

I'm looking forward to competing and learning from your staff.

Thank you,

${SIGN_OFF}`,
    requires: ["campName", "coachLastName"],
    recommends: ["filmUrl"],
    extras: [
      { key: "campName", label: "Camp name", placeholder: "e.g. Winter Prospect Camp", required: true },
      { key: "campDate", label: "Camp date", placeholder: "e.g. Saturday, January 9" },
    ],
  },
  {
    id: "camp_thanks",
    title: "Post-camp thank-you",
    category: "Camps & visits",
    when: "Within two or three days after a camp.",
    audience: "any",
    subject: "Thank you: {{campName}}, {{athleteName}}",
    body: `Coach {{coachLastName}},

Thank you for the opportunity to compete at {{campName}}. I appreciated the coaching and the chance to learn more about {{schoolName}}.

{{takeaway}}

I'm very interested in your program and would welcome any feedback on how I performed.
Film: {{filmUrl}}

Thank you again,

${SIGN_OFF}`,
    requires: ["campName", "coachLastName"],
    recommends: [],
    extras: [
      { key: "campName", label: "Camp name", placeholder: "e.g. Winter Prospect Camp", required: true },
      { key: "takeaway", label: "Something specific you learned or enjoyed", placeholder: "e.g. The release drills with your receivers coach helped my route running.", multiline: true },
    ],
  },
  {
    id: "visit_request",
    title: "College visit request",
    category: "Camps & visits",
    when: "You want to see campus and meet the staff.",
    audience: "contacted",
    subject: "Visit request: {{athleteName}}, {{gradYear}} {{positionShort}}",
    body: `Coach {{coachLastName}},

I'm very interested in {{schoolName}} and would like to visit campus to learn more about the football program and academics.

Dates that work for my family: {{visitDates}}

Please let me know if an unofficial visit would be possible and who I should coordinate with.

Thank you,

${SIGN_OFF}`,
    requires: ["coachLastName"],
    recommends: ["visitDates"],
    extras: [{ key: "visitDates", label: "Dates that work for you", placeholder: "e.g. Any Saturday in February" }],
  },
  {
    id: "academic",
    title: "Academic accomplishment",
    category: "Updates",
    when: "Honor roll, a strong test score, or an academic award.",
    audience: "contacted",
    academicDefault: true,
    subject: "Academic update: {{athleteName}}, {{gradYear}} {{positionShort}}",
    body: `Coach {{coachLastName}},

I wanted to share an academic update: {{accomplishment}}

GPA: {{gpa}}
Test scores: {{testScores}}
Intended major: {{intendedMajor}}

Academics are important to me, and {{schoolName}} remains one of the programs I'm most interested in.

Thank you,

${SIGN_OFF}`,
    requires: ["accomplishment", "coachLastName"],
    recommends: [],
    extras: [{ key: "accomplishment", label: "Your accomplishment", placeholder: "e.g. I made the A honor roll for the fall semester.", required: true, multiline: true }],
  },
  {
    id: "athletic",
    title: "Athletic accomplishment",
    category: "Updates",
    when: "All-district honors, a record, or a big performance.",
    audience: "any",
    subject: "Update: {{athleteName}}, {{gradYear}} {{positionShort}}, {{highSchool}}",
    body: `Coach {{coachLastName}},

I wanted to share some recent news: {{accomplishment}}

{{stats}}
{{measurements}}
Film: {{filmUrl}}

I'm still very interested in {{schoolName}} and would appreciate any feedback.

Thank you,

${SIGN_OFF}`,
    requires: ["accomplishment", "coachLastName"],
    recommends: ["filmUrl"],
    extras: [{ key: "accomplishment", label: "Your accomplishment", placeholder: "e.g. I was named first-team all-district at wide receiver.", required: true, multiline: true }],
  },
  {
    id: "continued_interest",
    title: "Continued recruiting interest",
    category: "Relationship",
    when: "Every month or two with programs you're serious about.",
    audience: "contacted",
    subject: "Still interested in {{schoolName}}: {{athleteName}}, {{gradYear}} {{positionShort}}",
    body: `Coach {{coachLastName}},

I wanted to check in and let you know {{schoolName}} is still one of my top choices. I've been working hard on and off the field.

{{stats}}
Film: {{filmUrl}}

Is there anything else you need from me, or any upcoming camps or visit days you'd recommend?

Thank you,

${SIGN_OFF}`,
    requires: ["coachLastName"],
    recommends: ["filmUrl"],
    extras: [],
  },
  {
    id: "thank_you",
    title: "Thank-you email",
    category: "Relationship",
    when: "After a call, a visit, a letter, or an offer.",
    audience: "contacted",
    subject: "Thank you, Coach {{coachLastName}}",
    body: `Coach {{coachLastName}},

Thank you for {{reason}}. I really appreciate your time and interest.

I'm excited to keep learning about {{schoolName}} and look forward to staying in touch.

Thank you,

${SIGN_OFF}`,
    requires: ["reason", "coachLastName"],
    recommends: [],
    extras: [{ key: "reason", label: "What you're thanking them for", placeholder: "e.g. taking the time to talk with me on the phone Tuesday", required: true }],
  },
  {
    id: "commitment",
    title: "Commitment communication",
    category: "Relationship",
    when: "After you commit — let other programs know, respectfully.",
    audience: "contacted",
    subject: "Commitment update: {{athleteName}}",
    body: `Coach {{coachLastName}},

I wanted to let you know personally that I have committed to {{committedSchool}}.

Thank you for your time, your interest, and the way you and your staff treated me during the recruiting process. I have a lot of respect for {{schoolName}} and wish your program the best.

Sincerely,

${SIGN_OFF}`,
    requires: ["committedSchool", "coachLastName"],
    recommends: [],
    extras: [{ key: "committedSchool", label: "School you committed to", placeholder: "e.g. Northgate State University", required: true }],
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
  { key: "heightWeight", label: "Height and weight" },
  { key: "stats", label: "Athletic statistics" },
  { key: "awards", label: "Awards" },
  { key: "measurements", label: "Verified measurements only" },
  { key: "gpa", label: "GPA (only if the athlete includes academics)" },
  { key: "testScores", label: "SAT/ACT (only if included)" },
  { key: "intendedMajor", label: "Intended major (only if included)" },
  { key: "filmUrl", label: "Highlight film, or Hudl profile" },
  { key: "hudlUrl", label: "Hudl profile" },
  { key: "highSchool", label: "High school" },
  { key: "schoolName", label: "College name" },
  { key: "coachName", label: "Coach's full name" },
  { key: "coachLastName", label: "Coach's last name" },
  { key: "coachTitle", label: "Coach's title" },
  { key: "lastContactPhrase", label: "\"my email from Nov 12\"" },
  { key: "signature", label: "Athlete signature block" },
];

const LABELS: Record<string, string> = {
  filmUrl: "Highlight film or Hudl link (add it in My Profile)",
  heightWeight: "Height and weight (add them in My Profile)",
  stats: "Athletic statistics (add them in My Profile)",
  gradYear: "Graduation year",
  position: "Primary position",
  coachLastName: "Coach name",
  campName: "Camp name",
  accomplishment: "Your accomplishment",
  reason: "What you're thanking them for",
  committedSchool: "School you committed to",
  visitDates: "Dates that work for you",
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

export function buildVariables(i: RenderInput): Record<string, string> {
  const a = i.athlete;
  const name = `${a.basic.firstName} ${a.basic.lastName}`.trim();
  const position = a.basic.primaryPosition ? positionLabel(a.basic.primaryPosition) : "";
  const hw = [a.athletic.heightIn !== null ? formatHeight(a.athletic.heightIn) : "", a.athletic.weightLb !== null ? `${a.athletic.weightLb} lb` : ""].filter(Boolean).join(", ");
  const verified = MEASUREMENTS.filter((m) => a.athletic[m.key].value !== null && a.athletic[m.key].source === "verified")
    .map((m) => `${m.label} ${a.athletic[m.key].value}${m.unit === "sec" ? "s" : ` ${m.unit}`}`);
  const scale = GPA_SCALES.find((s) => s.id === a.academic.gpaScale);
  const tests = [a.academic.sat ? `SAT ${a.academic.sat}` : "", a.academic.act ? `ACT ${a.academic.act}` : ""].filter(Boolean).join(", ");
  const identity = [position, a.basic.gradYear ? `Class of ${a.basic.gradYear}` : "", a.basic.jerseyNumber ? `#${a.basic.jerseyNumber}` : ""].filter(Boolean).join(" · ");
  const signature = [name, identity, `${branding.schoolName} · Sunnyvale, TX`, i.athleteEmail, i.coordinatorName ? `Recruiting coordinator: ${i.coordinatorName}` : ""].filter(Boolean).join("\n");
  const ex = Object.fromEntries(Object.entries(i.extras).map(([k, v]) => [k, v.trim()]));
  return {
    athleteName: name,
    firstName: a.basic.firstName,
    gradYear: a.basic.gradYear ? String(a.basic.gradYear) : "",
    position,
    positionShort: a.basic.primaryPosition,
    heightWeight: hw,
    stats: a.athletic.stats.trim(),
    awards: a.athletic.awards.trim(),
    measurements: verified.length ? `Verified: ${verified.join(" · ")}` : "",
    gpa: i.includeAcademics && a.academic.gpa !== null ? `${a.academic.gpa}${scale ? ` (${scale.id} scale)` : ""}` : "",
    testScores: i.includeAcademics ? tests : "",
    intendedMajor: i.includeAcademics ? a.academic.intendedMajor.trim() : "",
    filmUrl: a.recruiting.highlightUrl || a.recruiting.hudlUrl,
    hudlUrl: a.recruiting.hudlUrl,
    highSchool: branding.schoolName,
    schoolName: i.contact.schoolName,
    coachName: i.contact.coachName,
    coachLastName: coachLastName(i.contact.coachName),
    coachTitle: i.contact.coachPosition,
    lastContactPhrase: i.contact.lastContactedOn ? `my email from ${formatDate(i.contact.lastContactedOn)}` : "my earlier message",
    signature,
    ...ex,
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
  return {
    subject: fill(t.subject, vars, false).replace(/\s+\|\s+\|/g, " |").replace(/\s{2,}/g, " ").trim(),
    body: fill(t.body, vars, true),
    missingRequired: missing(t.requires),
    missingRecommended: missing(t.recommends),
  };
}

/** Variables used in a template body or subject that the engine doesn't know. */
export function unknownVariables(text: string, extras: ExtraField[] = []): string[] {
  const known = new Set([...VARIABLES.map((v) => v.key), ...extras.map((e) => e.key)]);
  return [...new Set([...text.matchAll(VAR)].map((m) => m[1]!).filter((k) => !known.has(k)))];
}
