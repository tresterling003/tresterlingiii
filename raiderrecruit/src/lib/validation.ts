import { z } from "zod";
import { GPA_SCALES, MEASUREMENTS, POSITIONS } from "./domain";
import type {
  AidImportance, Athlete, AthleteAcademic, AthleteBasic, AthleteRecruiting, Division,
  EligibilityStatus, GpaScale, GradeLevel, PositionCode, TravelPreference,
} from "./types";

/**
 * Form values are strings (what inputs produce). Each section has a schema
 * that trims, range-checks and converts them into typed profile data. The
 * same schemas will validate server-side requests once a backend exists.
 */

type Issues = Record<string, string>;
export type ParseResult<T> = { ok: true; value: T } | { ok: false; errors: Issues };

function numberField(label: string, min: number, max: number, opts: { integer?: boolean; decimals?: number } = {}) {
  return z.string().trim().transform((v, ctx) => {
    if (v === "") return null;
    const n = Number(v);
    if (!Number.isFinite(n)) {
      ctx.addIssue({ code: "custom", message: `${label} must be a number.` });
      return z.NEVER;
    }
    if (opts.integer && !Number.isInteger(n)) {
      ctx.addIssue({ code: "custom", message: `${label} must be a whole number.` });
      return z.NEVER;
    }
    if (n < min || n > max) {
      ctx.addIssue({ code: "custom", message: `${label} should be between ${min} and ${max}.` });
      return z.NEVER;
    }
    return opts.decimals !== undefined ? Number(n.toFixed(opts.decimals)) : n;
  });
}

const text = (label: string, max: number) => z.string().trim().max(max, `${label} must be ${max} characters or fewer.`);

const name = (label: string) =>
  z.string().trim()
    .min(1, `${label} is required.`)
    .max(40, `${label} must be 40 characters or fewer.`)
    .regex(/^[\p{L}][\p{L}\p{M}' .-]*$/u, `${label} can use letters, spaces, apostrophes, periods and hyphens.`);

function urlField(label: string, opts: { host?: string } = {}) {
  return z.string().trim().max(300).transform((v, ctx) => {
    if (v === "") return "";
    let candidate = v;
    if (!/^https?:\/\//i.test(candidate)) candidate = `https://${candidate}`;
    let u: URL;
    try {
      u = new URL(candidate);
    } catch {
      ctx.addIssue({ code: "custom", message: `${label} must be a valid web address.` });
      return z.NEVER;
    }
    if (u.protocol !== "https:" && u.protocol !== "http:") {
      ctx.addIssue({ code: "custom", message: `${label} must start with https://` });
      return z.NEVER;
    }
    if (!u.hostname.includes(".")) {
      ctx.addIssue({ code: "custom", message: `${label} must be a valid web address.` });
      return z.NEVER;
    }
    if (opts.host && !(u.hostname === opts.host || u.hostname.endsWith(`.${opts.host}`))) {
      ctx.addIssue({ code: "custom", message: `${label} should be a ${opts.host} link.` });
      return z.NEVER;
    }
    if ((u.pathname === "/" || u.pathname === "") && !u.search) {
      ctx.addIssue({ code: "custom", message: `That's the ${u.hostname.replace(/^www\./, "")} homepage. Paste the link to your own profile or video.` });
      return z.NEVER;
    }
    return u.toString();
  });
}

const handle = (label: string) =>
  z.string().trim().max(60).transform((v, ctx) => {
    if (v === "") return "";
    const h = v.replace(/^https?:\/\/(www\.)?[^/]+\//i, "").replace(/^@/, "").replace(/\/$/, "");
    if (!/^[A-Za-z0-9_.]{1,30}$/.test(h)) {
      ctx.addIssue({ code: "custom", message: `${label} should be a handle like @yourname.` });
      return z.NEVER;
    }
    return h;
  });

const positionCodes = POSITIONS.map((p) => p.code) as [PositionCode, ...PositionCode[]];

// ---------------------------------------------------------------------------
// Basic
export interface BasicForm {
  firstName: string; lastName: string; gradYear: string; gradeLevel: string;
  primaryPosition: string; secondaryPosition: string; jerseyNumber: string; phone: string;
}

/** "(469) 555-0123" from any 10-digit US number; blank stays blank. */
export function formatPhone(raw: string): string {
  const d = raw.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : raw.trim();
}

const basicSchema = z.object({
  firstName: name("First name"),
  lastName: name("Last name"),
  gradYear: z.string().trim().min(1, "Graduation year is required.").transform((v, ctx) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 2025 || n > 2040) {
      ctx.addIssue({ code: "custom", message: "Choose your graduation year." });
      return z.NEVER;
    }
    return n;
  }),
  gradeLevel: z.string().trim().transform((v, ctx) => {
    if (v === "") return null;
    const n = Number(v);
    if (![9, 10, 11, 12].includes(n)) {
      ctx.addIssue({ code: "custom", message: "Grade must be 9 through 12." });
      return z.NEVER;
    }
    return n as GradeLevel;
  }),
  primaryPosition: z.union([z.enum(positionCodes), z.literal("")]),
  secondaryPosition: z.union([z.enum(positionCodes), z.literal("")]),
  jerseyNumber: z.string().trim().regex(/^(\d{1,2})?$/, "Jersey number must be 0–99."),
  phone: z.string().trim().max(20).transform((v, ctx) => {
    if (!v) return "";
    if (v.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "").length !== 10) {
      ctx.addIssue({ code: "custom", message: "Enter a 10-digit cell number." });
      return z.NEVER;
    }
    return formatPhone(v);
  }),
}).refine((v) => !v.secondaryPosition || v.secondaryPosition !== v.primaryPosition, {
  path: ["secondaryPosition"], message: "Secondary position should differ from your primary position.",
});

export function basicToForm(b: AthleteBasic): BasicForm {
  return {
    firstName: b.firstName, lastName: b.lastName,
    gradYear: b.gradYear ? String(b.gradYear) : "", gradeLevel: b.gradeLevel ? String(b.gradeLevel) : "",
    primaryPosition: b.primaryPosition, secondaryPosition: b.secondaryPosition, jerseyNumber: b.jerseyNumber, phone: b.phone ?? "",
  };
}

// ---------------------------------------------------------------------------
// Athletic
export interface AthleticForm {
  heightFt: string; heightIn: string; weightLb: string;
  forty: string; shuttle: string; vertical: string; broad: string;
  stats: string; awards: string; varsityYears: string; otherSports: string;
}

const m = Object.fromEntries(MEASUREMENTS.map((x) => [x.key, x])) as Record<(typeof MEASUREMENTS)[number]["key"], (typeof MEASUREMENTS)[number]>;

const athleticSchema = z.object({
  heightFt: numberField("Height (feet)", 4, 7, { integer: true }),
  heightIn: numberField("Height (inches)", 0, 11, { integer: true }),
  weightLb: numberField("Weight", 80, 400, { integer: true }),
  forty: numberField("40-yard dash", m.forty.min, m.forty.max, { decimals: 2 }),
  shuttle: numberField("Shuttle", m.shuttle.min, m.shuttle.max, { decimals: 2 }),
  vertical: numberField("Vertical jump", m.vertical.min, m.vertical.max, { decimals: 1 }),
  broad: numberField("Broad jump", m.broad.min, m.broad.max, { integer: true }),
  stats: text("Statistics", 1200),
  awards: text("Awards", 1200),
  varsityYears: numberField("Varsity seasons", 0, 4, { integer: true }),
  otherSports: text("Other sports", 200),
}).refine((v) => !(v.heightFt === null && v.heightIn !== null), {
  path: ["heightFt"], message: "Enter feet to go with the inches.",
});

export function athleticToForm(a: Athlete["athletic"]): AthleticForm {
  const str = (v: number | null) => (v === null ? "" : String(v));
  return {
    heightFt: a.heightIn === null ? "" : String(Math.floor(a.heightIn / 12)),
    heightIn: a.heightIn === null ? "" : String(a.heightIn % 12),
    weightLb: str(a.weightLb),
    forty: str(a.forty.value), shuttle: str(a.shuttle.value), vertical: str(a.vertical.value), broad: str(a.broad.value),
    stats: a.stats, awards: a.awards, varsityYears: str(a.varsityYears), otherSports: a.otherSports,
  };
}

export interface AthleticPatch {
  heightIn: number | null; weightLb: number | null;
  forty: number | null; shuttle: number | null; vertical: number | null; broad: number | null;
  stats: string; awards: string; varsityYears: number | null; otherSports: string;
}

// ---------------------------------------------------------------------------
// Academic
export interface AcademicForm {
  gpa: string; gpaScale: string; intendedMajor: string; academicInterests: string;
  sat: string; act: string; eligibilityStatus: string;
}

const academicSchema = z.object({
  gpa: numberField("GPA", 0, 100, { decimals: 2 }),
  gpaScale: z.enum(["4.0", "5.0", "6.0", "100"]),
  intendedMajor: text("Intended major", 80),
  academicInterests: text("Academic interests", 400),
  sat: numberField("SAT score", 400, 1600, { integer: true }),
  act: numberField("ACT score", 1, 36, { integer: true }),
  eligibilityStatus: z.enum(["", "not_started", "learning", "registered", "unsure"]),
}).superRefine((v, ctx) => {
  const max = GPA_SCALES.find((s) => s.id === v.gpaScale)!.max;
  if (v.gpa !== null && v.gpa > max) ctx.addIssue({ code: "custom", path: ["gpa"], message: `GPA can't be higher than ${max} on the ${v.gpaScale} scale.` });
});

export function academicToForm(a: AthleteAcademic): AcademicForm {
  return {
    gpa: a.gpa === null ? "" : String(a.gpa), gpaScale: a.gpaScale,
    intendedMajor: a.intendedMajor, academicInterests: a.academicInterests,
    sat: a.sat === null ? "" : String(a.sat), act: a.act === null ? "" : String(a.act),
    eligibilityStatus: a.eligibilityStatus,
  };
}

// ---------------------------------------------------------------------------
// Recruiting
export interface RecruitingForm {
  hudlUrl: string; highlightUrl: string; socialX: string; socialInstagram: string; socialOther: string;
  schoolsContacted: string; existingInterest: string; offers: string; goals: string;
  preferredLocations: string; travelPreference: string; preferredDivisions: Division[];
  aidImportance: string; financialNotes: string;
}

const recruitingSchema = z.object({
  hudlUrl: urlField("Hudl profile", { host: "hudl.com" }),
  highlightUrl: urlField("Highlight film link"),
  socialX: handle("X handle"),
  socialInstagram: handle("Instagram handle"),
  socialOther: urlField("Other profile link"),
  schoolsContacted: text("Schools already contacted", 1000),
  existingInterest: text("Existing recruiting interest", 1000),
  offers: text("Offers", 600),
  goals: text("Recruiting goals", 1000),
  preferredLocations: text("Preferred locations", 300),
  travelPreference: z.enum(["", "close_to_home", "in_state", "regional", "anywhere", "unsure"]),
  preferredDivisions: z.array(z.enum(["FBS", "FCS", "D2", "D3", "NAIA", "JUCO"])).max(6),
  aidImportance: z.enum(["", "essential", "important", "somewhat", "unsure"]),
  financialNotes: text("Financial considerations", 600),
});

export function recruitingToForm(r: AthleteRecruiting): RecruitingForm {
  return { ...r, preferredDivisions: [...r.preferredDivisions] };
}

// ---------------------------------------------------------------------------

function run<T>(schema: z.ZodType<T>, input: unknown): ParseResult<T> {
  const r = schema.safeParse(input);
  if (r.success) return { ok: true, value: r.data };
  const errors: Issues = {};
  for (const issue of r.error.issues) {
    const key = String(issue.path[0] ?? "_form");
    if (!errors[key]) errors[key] = issue.message;
  }
  return { ok: false, errors };
}

export function parseBasic(f: BasicForm): ParseResult<AthleteBasic> {
  return run(basicSchema, f) as ParseResult<AthleteBasic>;
}

export function parseAthletic(f: AthleticForm): ParseResult<AthleticPatch> {
  const r = run(athleticSchema, f);
  if (!r.ok) return r;
  const v = r.value;
  return {
    ok: true,
    value: {
      heightIn: v.heightFt === null ? null : v.heightFt * 12 + (v.heightIn ?? 0),
      weightLb: v.weightLb, forty: v.forty, shuttle: v.shuttle, vertical: v.vertical, broad: v.broad,
      stats: v.stats, awards: v.awards, varsityYears: v.varsityYears, otherSports: v.otherSports,
    },
  };
}

export function parseAcademic(f: AcademicForm): ParseResult<AthleteAcademic> {
  const r = run(academicSchema, f);
  if (!r.ok) return r;
  return { ok: true, value: { ...r.value, gpaScale: r.value.gpaScale as GpaScale, eligibilityStatus: r.value.eligibilityStatus as EligibilityStatus } };
}

export function parseRecruiting(f: RecruitingForm): ParseResult<AthleteRecruiting> {
  const r = run(recruitingSchema, f);
  if (!r.ok) return r;
  return {
    ok: true,
    value: {
      ...r.value,
      travelPreference: r.value.travelPreference as TravelPreference,
      aidImportance: r.value.aidImportance as AidImportance,
    },
  };
}
