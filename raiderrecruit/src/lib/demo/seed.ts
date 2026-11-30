/**
 * FICTIONAL DEMONSTRATION DATA.
 *
 * Every athlete, coach, school, camp and statistic below is invented for
 * demonstration. School names are fictional and flagged `isSample`. Email
 * addresses use the reserved `.example` top-level domain, so they can never
 * reach a real inbox. Nothing here describes a real Sunnyvale student or a
 * real college program.
 *
 * Dates are generated relative to "today" so the demo always looks current.
 */
import { addDays, todayISO } from "@/lib/dates";
import { ROADMAP } from "@/config/roadmap";
import { positionGroupOf } from "@/lib/domain";
import { seniorClassYear } from "@/lib/logic/stage";
import { DEFAULT_EMAIL_SETTINGS } from "@/lib/email/rules";
import { getTemplate, renderTemplate } from "@/lib/email/templates";
import type {
  Resource,
  ActivityEvent, Announcement, AppNotification, Assignment, Athlete, Camp, ContactRecord, DemoState, DemoUser, EmailMessage, EmailTemplateId,
  Deadline, Division, GradeLevel, Interaction, Measurement, PositionCode, RecruitingStatus, WeeklyGoal,
} from "@/lib/types";

export const DEMO_VERSION = 5;

export const DEMO_IDS = {
  athleteUser: "u_demo_athlete",
  athlete: "a_demo_marcus",
  newAthleteUser: "u_demo_new_athlete",
  newAthlete: "a_demo_new",
  coordinator: "u_demo_coordinator",
} as const;

// --- deterministic randomness ------------------------------------------------
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const emptyMeasurement = (): Measurement => ({ value: null, source: "self_reported" });

export function emptyAthlete(id: string, userId: string, nowIso: string): Athlete {
  return {
    id,
    userId,
    basic: { firstName: "", lastName: "", gradYear: null, gradeLevel: null, primaryPosition: "", secondaryPosition: "", jerseyNumber: "" },
    athletic: {
      heightIn: null, weightLb: null,
      forty: emptyMeasurement(), shuttle: emptyMeasurement(), vertical: emptyMeasurement(), broad: emptyMeasurement(),
      stats: "", awards: "", varsityYears: null, otherSports: "",
    },
    academic: { gpa: null, gpaScale: "4.0", intendedMajor: "", academicInterests: "", sat: null, act: null, eligibilityStatus: "" },
    recruiting: {
      hudlUrl: "", highlightUrl: "", socialX: "", socialInstagram: "", socialOther: "",
      schoolsContacted: "", existingInterest: "", offers: "", goals: "", preferredLocations: "",
      travelPreference: "", preferredDivisions: [], aidImportance: "", financialNotes: "",
    },
    publicFields: [],
    onboarding: { status: "not_started", step: 0 },
    createdAt: nowIso,
    updatedAt: nowIso,
    lastActiveAt: nowIso,
  };
}

// --- fictional reference pools --------------------------------------------------
interface SampleSchool { name: string; slug: string; division: Division; city: string; state: string }
export const SAMPLE_SCHOOLS: SampleSchool[] = [
  { name: "Northgate State University", slug: "northgate-state", division: "FCS", city: "Northgate", state: "TX" },
  { name: "Prairie Ridge University", slug: "prairie-ridge", division: "D2", city: "Prairie Ridge", state: "OK" },
  { name: "Lakemont College", slug: "lakemont", division: "D3", city: "Lakemont", state: "TX" },
  { name: "Cedar Plains College", slug: "cedar-plains", division: "NAIA", city: "Cedar Plains", state: "KS" },
  { name: "Ironwood State University", slug: "ironwood-state", division: "D2", city: "Ironwood", state: "TX" },
  { name: "Harbor Point University", slug: "harbor-point", division: "D3", city: "Harbor Point", state: "LA" },
  { name: "Summit Valley University", slug: "summit-valley", division: "FBS", city: "Summit Valley", state: "CO" },
  { name: "Bluewater Community College", slug: "bluewater-cc", division: "JUCO", city: "Bluewater", state: "TX" },
  { name: "Kestrel Bay University", slug: "kestrel-bay", division: "FCS", city: "Kestrel Bay", state: "LA" },
  { name: "Copperline State University", slug: "copperline-state", division: "FBS", city: "Copperline", state: "AZ" },
  { name: "Silverbrook College", slug: "silverbrook", division: "D3", city: "Silverbrook", state: "AR" },
  { name: "Oakhaven University", slug: "oakhaven", division: "NAIA", city: "Oakhaven", state: "TX" },
  { name: "Stonebridge State University", slug: "stonebridge-state", division: "D2", city: "Stonebridge", state: "NM" },
  { name: "Pinecrest Community College", slug: "pinecrest-cc", division: "JUCO", city: "Pinecrest", state: "TX" },
  { name: "Highmark College", slug: "highmark", division: "NAIA", city: "Highmark", state: "OK" },
  { name: "Granite Hollow University", slug: "granite-hollow", division: "FCS", city: "Granite Hollow", state: "AR" },
];

const COACH_FIRST = ["Daniel", "Lena", "Robert", "Chris", "Andre", "Megan", "Tom", "Victor", "Greg", "Hector", "Paul", "Derek", "Sean", "Luis", "Terrence", "Nolan"];
const COACH_LAST = ["Pryor", "Whitfield", "Okafor", "Brennan", "Castellan", "Holloway", "Kimura", "Dunham", "Lowery", "Marsh", "Ferris", "Galloway", "Hale", "Navarro", "Ruiz", "Sloan"];

const ATHLETE_FIRST = ["Aiden", "Brandon", "Caleb", "Darius", "Elijah", "Gavin", "Isaiah", "Jaden", "Kendrick", "Landon", "Mason", "Nathan", "Omar", "Preston", "Quinton", "Roman", "Samuel", "Tristan", "Uriel", "Wesley", "Xavier", "Zion"];
const ATHLETE_LAST = ["Alvarez", "Bennett", "Coleman", "Dawson", "Ellison", "Foster", "Garrison", "Hayes", "Ingram", "Jennings", "Keller", "Lawson", "Monroe", "Nash", "Ortega", "Pierce", "Quintero", "Ramsey", "Sutton", "Tate", "Underwood", "Whitaker"];

const GROUP_COACH: Record<string, string> = {
  QB: "Quarterbacks Coach", RB: "Running Backs Coach", WR: "Wide Receivers Coach", TE: "Tight Ends Coach",
  OL: "Offensive Line Coach", DL: "Defensive Line Coach", LB: "Linebackers Coach", CB: "Defensive Backs Coach",
  S: "Defensive Backs Coach", SPEC: "Special Teams Coordinator", ATH: "Recruiting Coordinator",
};

function coachEmail(first: string, last: string, slug: string) {
  return `${first[0]!.toLowerCase()}${last.toLowerCase()}@${slug}.example`;
}

// --- builder -------------------------------------------------------------------
export function createSeedState(now: Date = new Date()): DemoState {
  const today = todayISO(now);
  const nowIso = now.toISOString();
  const ts = (daysAgo: number, hours = 0) => new Date(now.getTime() - daysAgo * 86_400_000 - hours * 3_600_000).toISOString();
  const day = (offset: number) => addDays(today, offset);
  const senior = seniorClassYear(today);
  const gradYearFor = (g: GradeLevel) => senior + (12 - g);
  const rand = mulberry32(20261128);
  const int = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
  const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)]!;
  let seq = 0;
  const id = (p: string) => `${p}_${(++seq).toString(36).padStart(4, "0")}`;

  const users: DemoUser[] = [
    { id: DEMO_IDS.athleteUser, role: "athlete", displayName: "Marcus Reed", email: "marcus.reed@demo.raiderrecruit.example", athleteId: DEMO_IDS.athlete, createdAt: ts(240), lastActiveAt: ts(0, 2) },
    { id: DEMO_IDS.newAthleteUser, role: "athlete", displayName: "New Athlete", email: "new.athlete@demo.raiderrecruit.example", athleteId: DEMO_IDS.newAthlete, createdAt: ts(0, 1), lastActiveAt: ts(0, 1) },
    { id: DEMO_IDS.coordinator, role: "coordinator", displayName: "Demo Coordinator", title: "Recruiting Coordinator", email: "coordinator@demo.raiderrecruit.example", createdAt: ts(400), lastActiveAt: ts(0, 1) },
  ];

  // --- The primary demo athlete: Marcus Reed, junior wide receiver ------------
  const marcus = emptyAthlete(DEMO_IDS.athlete, DEMO_IDS.athleteUser, ts(240));
  marcus.basic = { firstName: "Marcus", lastName: "Reed", gradYear: gradYearFor(11), gradeLevel: null, primaryPosition: "WR", secondaryPosition: "CB", jerseyNumber: "7" };
  marcus.athletic = {
    heightIn: 73, weightLb: 178,
    forty: { value: 4.62, source: "verified", verifiedBy: "Demo Coordinator", verifiedOn: day(-190) },
    shuttle: { value: 4.31, source: "self_reported" },
    vertical: { value: 31.5, source: "verified", verifiedBy: "Demo Coordinator", verifiedOn: day(-190) },
    broad: { value: 114, source: "self_reported" },
    stats: "Junior season (sample): 41 receptions, 688 yards, 7 TD. 2 interceptions on defense.",
    awards: "Second Team All-District WR (sample award)",
    varsityYears: 2,
    otherSports: "Track and field (100m, 4x100)",
  };
  marcus.academic = { gpa: 3.6, gpaScale: "4.0", intendedMajor: "Kinesiology", academicInterests: "Sports medicine, exercise science", sat: null, act: null, eligibilityStatus: "learning" };
  marcus.recruiting = {
    hudlUrl: "", highlightUrl: "", socialX: "mreed_demo", socialInstagram: "", socialOther: "",
    schoolsContacted: "", existingInterest: "Cedar Plains College staff invited me to a junior day (sample).",
    offers: "", goals: "Play college football at a program with a strong kinesiology department.",
    preferredLocations: "Texas, Oklahoma, Louisiana", travelPreference: "regional",
    preferredDivisions: ["FCS", "D2", "NAIA"], aidImportance: "important", financialNotes: "",
  };
  marcus.publicFields = ["name", "gradYear", "positions", "heightWeight", "measurements"];
  marcus.onboarding = { status: "complete", step: 4, completedAt: ts(230) };
  marcus.updatedAt = ts(3);
  marcus.lastActiveAt = ts(0, 2);

  const newAthlete = emptyAthlete(DEMO_IDS.newAthlete, DEMO_IDS.newAthleteUser, ts(0, 1));

  const contacts: ContactRecord[] = [];
  const mk = (athleteId: string, school: SampleSchool, fields: Partial<ContactRecord> & { status: RecruitingStatus }, coach?: { first: string; last: string; title: string }): ContactRecord => {
    const c = coach ?? { first: pick(COACH_FIRST), last: pick(COACH_LAST), title: "Recruiting Coordinator" };
    return {
      id: id("c"), athleteId, schoolName: school.name, division: school.division, city: school.city, state: school.state, isSample: true,
      coachName: `Coach ${c.first} ${c.last}`, coachPosition: c.title, coachEmail: coachEmail(c.first, c.last, school.slug), contactVerified: false,
      firstContactedOn: null, lastContactedOn: null, method: null, followUpOn: null, questionnaire: "not_started", campAttended: false,
      visit: "none", interestLevel: "none", offer: false, notes: "", nextAction: "", interactions: [], ...fields,
    };
  };
  const ix = (on: string, channel: Interaction["channel"], direction: Interaction["direction"], summary: string): Interaction => ({ id: id("i"), on, channel, direction, summary });
  const S = (name: string) => SAMPLE_SCHOOLS.find((s) => s.name === name)!;

  contacts.push(
    mk(DEMO_IDS.athlete, S("Northgate State University"), {
      status: "active_communication", firstContactedOn: day(-48), lastContactedOn: day(-5), method: "email", followUpOn: day(9),
      questionnaire: "submitted", interestLevel: "medium", nextAction: "Send updated junior-season stats after the playoffs.",
      notes: "Coach asked for full-game film from the district game.",
      interactions: [
        ix(day(-48), "email", "outbound", "Introduction email with junior-season highlights."),
        ix(day(-41), "email", "inbound", "Coach replied and asked for the recruiting questionnaire."),
        ix(day(-40), "questionnaire", "outbound", "Completed the online recruiting questionnaire."),
        ix(day(-5), "email", "outbound", "Sent full-game film link as requested."),
      ],
    }, { first: "Daniel", last: "Pryor", title: "Wide Receivers Coach" }),
    mk(DEMO_IDS.athlete, S("Prairie Ridge University"), {
      status: "follow_up_due", firstContactedOn: day(-30), lastContactedOn: day(-16), method: "email", followUpOn: day(-2),
      interestLevel: "low", nextAction: "Send a short follow-up with your latest game film.",
      interactions: [
        ix(day(-30), "email", "outbound", "Introduction email."),
        ix(day(-16), "social_dm", "outbound", "Followed up by direct message with a highlight clip."),
      ],
    }, { first: "Lena", last: "Whitfield", title: "Recruiting Coordinator" }),
    mk(DEMO_IDS.athlete, S("Lakemont College"), {
      status: "awaiting_response", firstContactedOn: day(-6), lastContactedOn: day(-6), method: "email", followUpOn: day(4),
      nextAction: "Wait for a reply; follow up if you haven't heard back by the follow-up date.",
      interactions: [ix(day(-6), "email", "outbound", "Introduction email with academic interests.")],
    }, { first: "Robert", last: "Okafor", title: "Offensive Coordinator" }),
    mk(DEMO_IDS.athlete, S("Cedar Plains College"), {
      status: "recruiting_interest", firstContactedOn: day(-62), lastContactedOn: day(-9), method: "phone", followUpOn: day(12),
      questionnaire: "submitted", interestLevel: "high", visit: "requested",
      nextAction: "Confirm a date for the junior day visit.",
      notes: "Coach invited me to a junior day in the spring (sample).",
      interactions: [
        ix(day(-62), "email", "outbound", "Introduction email."),
        ix(day(-55), "email", "inbound", "Coach responded with interest and a questionnaire link."),
        ix(day(-54), "questionnaire", "outbound", "Questionnaire submitted."),
        ix(day(-9), "phone", "inbound", "Phone call with the coach about a junior day visit."),
      ],
    }, { first: "Andre", last: "Holloway", title: "Head Coach" }),
    mk(DEMO_IDS.athlete, S("Ironwood State University"), {
      status: "contacted", firstContactedOn: day(-2), lastContactedOn: day(-2), method: "email", followUpOn: day(12),
      nextAction: "Give the staff about two weeks to respond.",
      interactions: [ix(day(-2), "email", "outbound", "Introduction email with highlights.")],
    }, { first: "Megan", last: "Brennan", title: "Recruiting Coordinator" }),
    mk(DEMO_IDS.athlete, S("Harbor Point University"), {
      status: "interested", nextAction: "Research the program and kinesiology department, then send an introduction.",
    }, { first: "Tom", last: "Dunham", title: "Wide Receivers Coach" }),
    mk(DEMO_IDS.athlete, S("Summit Valley University"), {
      status: "not_contacted", nextAction: "Complete the program's official recruiting questionnaire.",
      notes: "Reach school. Keep realistic options on the list too.",
    }, { first: "Victor", last: "Lowery", title: "Area Recruiter" }),
    mk(DEMO_IDS.athlete, S("Bluewater Community College"), {
      status: "coach_responded", firstContactedOn: day(-20), lastContactedOn: day(-1), method: "email", followUpOn: day(0),
      interestLevel: "medium", nextAction: "Reply to the coach's questions about your track times.",
      interactions: [
        ix(day(-20), "email", "outbound", "Introduction email."),
        ix(day(-1), "email", "inbound", "Coach responded and asked about 100m times."),
      ],
    }, { first: "Greg", last: "Marsh", title: "Head Coach" }),
    mk(DEMO_IDS.athlete, S("Silverbrook College"), {
      status: "no_longer_pursuing", firstContactedOn: day(-90), lastContactedOn: day(-70), method: "email",
      notes: "Program does not offer my intended major.",
      interactions: [ix(day(-90), "email", "outbound", "Introduction email."), ix(day(-70), "email", "inbound", "Coach replied with general information.")],
    }, { first: "Hector", last: "Ferris", title: "Recruiting Coordinator" }),
  );

  // --- Generated roster of fictional athletes ----------------------------------
  const positionsByGrade: PositionCode[] = ["QB", "RB", "WR", "WR", "TE", "OT", "OG", "C", "DT", "DE", "DE", "ILB", "OLB", "CB", "CB", "S", "S", "K", "RB", "WR", "OLB", "ATH"];
  const grades: GradeLevel[] = [12, 12, 12, 12, 12, 12, 11, 11, 11, 11, 11, 11, 10, 10, 10, 10, 10, 9, 9, 9, 9, 9];
  const majors = ["Business", "Engineering", "Criminal Justice", "Kinesiology", "Undecided", "Computer Science", "Education", "Communications", "Nursing", "Agriculture"];
  const athletes: Athlete[] = [marcus, newAthlete];
  const activity: ActivityEvent[] = [];
  const roadmapProgress: Record<string, string[]> = {};
  const statLine = (group: string | null) => {
    switch (group) {
      case "QB": return `Sample season: ${int(90, 180)}/${int(190, 290)} passing, ${int(1400, 2900)} yds, ${int(10, 28)} TD.`;
      case "RB": return `Sample season: ${int(90, 210)} carries, ${int(500, 1400)} yds, ${int(4, 16)} TD.`;
      case "WR": case "TE": return `Sample season: ${int(18, 60)} rec, ${int(250, 900)} yds, ${int(2, 10)} TD.`;
      case "OL": return `Sample season: ${int(8, 12)} starts, ${int(10, 40)} pancake blocks.`;
      case "DL": case "LB": return `Sample season: ${int(30, 95)} tackles, ${int(3, 15)} TFL, ${int(1, 8)} sacks.`;
      case "CB": case "S": return `Sample season: ${int(20, 60)} tackles, ${int(1, 5)} INT, ${int(3, 12)} PBU.`;
      case "SPEC": return `Sample season: ${int(20, 45)}/${int(25, 48)} PAT, long FG ${int(32, 47)} yds.`;
      default: return `Sample season: ${int(20, 60)} total touches, ${int(200, 700)} yds.`;
    }
  };

  grades.forEach((g, i) => {
    const first = ATHLETE_FIRST[i]!;
    const last = ATHLETE_LAST[(i * 7) % ATHLETE_LAST.length]!;
    const userId = `u_demo_roster_${i}`;
    const aid = `a_demo_roster_${i}`;
    const pos = positionsByGrade[i]!;
    const group = positionGroupOf(pos);
    const createdDaysAgo = int(30, 300);
    const a = emptyAthlete(aid, userId, ts(createdDaysAgo));
    users.push({ id: userId, role: "athlete", displayName: `${first} ${last}`, email: `${first}.${last}@demo.raiderrecruit.example`.toLowerCase(), athleteId: aid, createdAt: ts(createdDaysAgo), lastActiveAt: ts(0) });

    // Completeness varies; a few athletes haven't finished onboarding.
    const level = i === 10 || i === 16 ? 0 : i === 20 || i === 4 ? 1 : g >= 11 ? int(2, 4) : int(1, 3);
    a.basic = { firstName: first, lastName: last, gradYear: gradYearFor(g), gradeLevel: null, primaryPosition: pos, secondaryPosition: "", jerseyNumber: String(int(1, 99)) };
    if (level >= 1) {
      a.athletic.heightIn = int(68, 77);
      a.athletic.weightLb = group === "OL" || group === "DL" ? int(240, 300) : int(160, 225);
      a.academic.gpa = Number((2.6 + rand() * 1.3).toFixed(2));
    }
    if (level >= 2) {
      const forty = Number((4.5 + rand() * 0.8).toFixed(2));
      a.athletic.forty = rand() > 0.4 ? { value: forty, source: "verified", verifiedBy: "Demo Coordinator", verifiedOn: day(-int(60, 200)) } : { value: forty, source: "self_reported" };
      a.athletic.stats = statLine(group);
      a.academic.intendedMajor = pick(majors);
      a.academic.eligibilityStatus = g >= 11 ? pick(["learning", "registered"] as const) : pick(["not_started", "learning"] as const);
      a.recruiting.goals = "Earn a roster spot at a program that fits academically (sample).";
      a.recruiting.preferredDivisions = [pick(["FCS", "D2", "D3", "NAIA"] as const)];
      a.recruiting.travelPreference = pick(["in_state", "regional", "anywhere", "unsure"] as const);
    }
    if (level >= 3) {
      a.recruiting.hudlUrl = `https://www.hudl.com/profile/DEMO-${1000 + i}`;
      a.recruiting.highlightUrl = `https://www.hudl.com/video/DEMO-${2000 + i}`;
      a.athletic.varsityYears = Math.max(0, g - 9);
    }
    if (level >= 4) {
      a.athletic.shuttle = { value: Number((4.1 + rand() * 0.6).toFixed(2)), source: "self_reported" };
      a.athletic.vertical = { value: int(24, 36), source: "self_reported" };
    }
    a.onboarding = level === 0 ? { status: i === 10 ? "in_progress" : "not_started", step: i === 10 ? 1 : 0 } : { status: "complete", step: 4, completedAt: ts(createdDaysAgo - 1) };

    // Activity recency: a handful of athletes have gone quiet.
    const inactive = [3, 9, 14, 19].includes(i);
    a.lastActiveAt = inactive ? ts(int(22, 45)) : ts(int(0, 12), int(0, 10));
    a.updatedAt = a.lastActiveAt;
    users[users.length - 1]!.lastActiveAt = a.lastActiveAt;

    // Roadmap progress: earlier stages mostly done, current stage partial.
    const done: string[] = [];
    for (const stage of ROADMAP) {
      if (stage.grade < g) stage.milestones.forEach((m) => rand() < 0.85 && done.push(m.id));
      if (stage.grade === g) stage.milestones.forEach((m) => rand() < (level >= 3 ? 0.45 : 0.2) && done.push(m.id));
    }
    roadmapProgress[aid] = done;
    athletes.push(a);

    // Recruiting contacts.
    if (level >= 1) {
      const count = g === 12 ? int(4, 9) : g === 11 ? int(2, 6) : g === 10 ? int(0, 2) : int(0, 1);
      const schools = [...SAMPLE_SCHOOLS].sort(() => rand() - 0.5).slice(0, count);
      schools.forEach((school, k) => {
        const roll = rand();
        let status: RecruitingStatus;
        if (g === 12) status = roll < 0.15 ? "follow_up_due" : roll < 0.35 ? "awaiting_response" : roll < 0.55 ? "active_communication" : roll < 0.7 ? "recruiting_interest" : roll < 0.8 ? "visit_scheduled" : roll < 0.9 ? "coach_responded" : "contacted";
        else if (g === 11) status = roll < 0.2 ? "follow_up_due" : roll < 0.45 ? "awaiting_response" : roll < 0.6 ? "contacted" : roll < 0.75 ? "coach_responded" : roll < 0.85 ? "interested" : "active_communication";
        else status = roll < 0.6 ? "interested" : "contacted";
        const firstDays = int(14, 90);
        const lastDays = Math.max(1, firstDays - int(0, firstDays - 1));
        const contacted = status !== "interested";
        const responded = ["coach_responded", "active_communication", "recruiting_interest", "visit_scheduled"].includes(status);
        const interactions: Interaction[] = contacted ? [ix(day(-firstDays), "email", "outbound", "Introduction email.")] : [];
        if (responded) interactions.push(ix(day(-lastDays), pick(["email", "phone", "social_dm"] as const), "inbound", "Coach responded."));
        contacts.push(mk(aid, school, {
          status,
          firstContactedOn: contacted ? day(-firstDays) : null,
          lastContactedOn: contacted ? day(-lastDays) : null,
          method: contacted ? "email" : null,
          followUpOn: status === "follow_up_due" ? day(-int(1, 8)) : contacted ? day(int(1, 20)) : null,
          interestLevel: status === "recruiting_interest" || status === "visit_scheduled" ? "high" : responded ? "medium" : "none",
          visit: status === "visit_scheduled" ? "scheduled" : "none",
          questionnaire: responded ? "submitted" : "not_started",
          interactions,
        }, { first: pick(COACH_FIRST), last: pick(COACH_LAST), title: k === 0 ? "Recruiting Coordinator" : GROUP_COACH[group ?? "ATH"]! }));
        if (responded && rand() < 0.5) {
          activity.push({ id: id("ev"), athleteId: aid, type: "coach_response", summary: `${first} ${last} logged a coach response from ${school.name} (sample)`, at: ts(lastDays, int(0, 8)) });
        }
      });
    }
  });

  // Two seniors with offers, one of whom has committed (all fictional).
  const nameOf = (aid: string) => {
    const a = athletes.find((x) => x.id === aid)!;
    return `${a.basic.firstName} ${a.basic.lastName}`;
  };
  const offerA = contacts.find((c) => c.athleteId === "a_demo_roster_0" && c.status !== "interested");
  if (offerA) {
    offerA.status = "committed"; offerA.offer = true; offerA.interestLevel = "high"; offerA.visit = "completed";
    offerA.interactions.push(ix(day(-12), "phone", "inbound", "Offer extended by the head coach (sample)."), ix(day(-3), "in_person", "outbound", "Verbal commitment (sample)."));
    activity.push({ id: id("ev"), athleteId: "a_demo_roster_0", type: "commitment", summary: `${nameOf("a_demo_roster_0")} committed to ${offerA.schoolName} (sample)`, at: ts(3, 2) });
  }
  const offerB = contacts.filter((c) => c.athleteId === "a_demo_roster_2" && c.status !== "interested").slice(0, 2);
  offerB.forEach((c, k) => {
    c.status = "offer_received"; c.offer = true; c.interestLevel = "high";
    c.interactions.push(ix(day(-(6 + k * 9)), "phone", "inbound", "Offer extended (sample)."));
    activity.push({ id: id("ev"), athleteId: "a_demo_roster_2", type: "offer", summary: `${nameOf("a_demo_roster_2")} received an offer from ${c.schoolName} (sample)`, at: ts(6 + k * 9, 1) });
  });

  // Marcus's roadmap progress
  roadmapProgress[DEMO_IDS.athlete] = [
    "fr-understand", "fr-academics", "fr-eligibility", "fr-film", "fr-development", "fr-divisions",
    "so-profile", "so-social", "so-highlights", "so-research", "so-communication", "so-measurements",
    "jr-contact", "jr-questionnaires", "jr-eligibility",
  ];
  roadmapProgress[DEMO_IDS.newAthlete] = [];

  activity.push(
    { id: id("ev"), athleteId: DEMO_IDS.athlete, type: "coach_response", summary: "Marcus Reed logged a coach response from Bluewater Community College (sample)", at: ts(1, 3) },
    { id: id("ev"), athleteId: DEMO_IDS.athlete, type: "contact_logged", summary: "Marcus Reed contacted Ironwood State University (sample)", at: ts(2, 5) },
    { id: id("ev"), athleteId: DEMO_IDS.athlete, type: "profile_updated", summary: "Marcus Reed updated athletic statistics", at: ts(3, 1) },
  );

  // --- Assignments, deadlines, camps, goals, announcements ----------------------
  const rosterIds = grades.map((_, i) => `a_demo_roster_${i}`);
  const assignments: Assignment[] = [
    {
      id: "as_stats", title: "Update your season statistics", href: "/athlete/stats", description: "Add your final regular-season stats to your profile so coaches see current numbers.",
      dueOn: day(6), gradeLevels: null, createdAt: ts(4),
      completedBy: rosterIds.filter((_, i) => i % 5 === 0 || i % 7 === 1),
    },
    {
      id: "as_profile", title: "Complete your recruiting profile", href: "/athlete/profile", description: "Fill in every key field on your profile. Skip anything you don't have yet and add it later.",
      dueOn: day(13), gradeLevels: null, createdAt: ts(10),
      completedBy: [DEMO_IDS.athlete, ...rosterIds.filter((_, i) => ![4, 10, 16, 20].includes(i) && i % 3 !== 2)],
    },
    {
      id: "as_targets", title: "Juniors: build a 15-school target list", href: "/athlete/tracker?add=1", description: "List 15 programs across at least three divisions in your recruiting tracker. Balance reach, target and likely schools.",
      dueOn: day(20), gradeLevels: [11], createdAt: ts(2),
      completedBy: rosterIds.filter((_, i) => grades[i] === 11 && i % 2 === 0),
    },
  ];

  const deadlines: Deadline[] = [
    { id: "dl_stats", athleteId: null, gradeLevels: null, title: "Update your season statistics", dueOn: day(6), category: "assignment", href: "/athlete/stats" },
    { id: "dl_camp", athleteId: null, gradeLevels: [10, 11, 12], title: "Northgate State Winter Prospect Camp registration (sample)", dueOn: day(10), category: "camp", href: "/athlete/camps" },
    { id: "dl_questionnaire", athleteId: DEMO_IDS.athlete, gradeLevels: null, title: "Submit questionnaire: Summit Valley University (sample)", dueOn: day(14), category: "questionnaire", href: "/athlete/tracker" },
    { id: "dl_testing", athleteId: null, gradeLevels: null, title: "Winter testing day — 40, shuttle, vertical, broad", dueOn: day(20), category: "testing", href: "/athlete/calendar" },
    { id: "dl_grades", athleteId: null, gradeLevels: null, title: "Fall semester grade check with your counselor", dueOn: day(24), category: "academic", href: "/athlete/eligibility" },
  ];

  const camps: Camp[] = [
    { id: "camp_1", name: "Northgate State Winter Prospect Camp", host: "Northgate State University", division: "FCS", city: "Northgate", state: "TX", startsOn: day(38), registrationDeadline: day(10), cost: 60, positions: "All positions", isSample: true },
    { id: "camp_2", name: "Cedar Plains Junior Day", host: "Cedar Plains College", division: "NAIA", city: "Cedar Plains", state: "KS", startsOn: day(52), registrationDeadline: day(30), cost: 0, positions: "Invited juniors", isSample: true },
    { id: "camp_3", name: "Ironwood State Skills Clinic", host: "Ironwood State University", division: "D2", city: "Ironwood", state: "TX", startsOn: day(66), registrationDeadline: day(45), cost: 45, positions: "WR, DB, RB", isSample: true },
    { id: "camp_4", name: "Bluewater Prospect Day", host: "Bluewater Community College", division: "JUCO", city: "Bluewater", state: "TX", startsOn: day(80), registrationDeadline: day(60), cost: 0, positions: "All positions", isSample: true },
  ];

  const weeklyGoals: WeeklyGoal[] = [
    { id: "wg_1", athleteId: DEMO_IDS.athlete, label: "Contact new programs", target: 3, current: 1 },
    { id: "wg_2", athleteId: DEMO_IDS.athlete, label: "Follow up with coaches", target: 2, current: 0 },
    { id: "wg_3", athleteId: DEMO_IDS.athlete, label: "Complete recruiting questionnaires", target: 1, current: 1 },
  ];

  const announcements: Announcement[] = [
    { id: "an_1", title: "Junior recruiting meeting", body: "All juniors: meet in the field house after practice on Tuesday. Bring a list of 10 programs you're interested in.", author: "Demo Coordinator", audienceLabel: "Juniors", gradeLevels: [11], createdAt: ts(1, 4), priority: "high" },
    { id: "an_2", title: "Season stats due next week", body: "Update your final regular-season stats in your profile. Accurate numbers make every recruiting email stronger.", author: "Demo Coordinator", audienceLabel: "All athletes", createdAt: ts(4, 2), priority: "normal" },
    { id: "an_3", title: "Winter testing day is on the calendar", body: "We'll record verified 40, shuttle, vertical and broad jump numbers. Verified numbers replace self-reported ones on your profile.", author: "Demo Coordinator", audienceLabel: "All athletes", createdAt: ts(8, 6), priority: "normal" },
  ];

  const n = (recipientUserId: string, daysAgo: number, hours: number, read: boolean, x: Omit<AppNotification, "id" | "recipientUserId" | "createdAt" | "readAt" | "demo">): AppNotification => ({
    id: id("n"), recipientUserId, createdAt: ts(daysAgo, hours), readAt: read ? ts(daysAgo, hours - 1) : null, demo: true, ...x,
  });
  const notifications: AppNotification[] = [
    n(DEMO_IDS.athleteUser, 0, 3, false, { title: "Follow-up overdue: Prairie Ridge University", body: "Your follow-up with Coach Lena Whitfield was due 2 days ago.", category: "follow_up", priority: "high", href: "/athlete/tracker" }),
    n(DEMO_IDS.athleteUser, 0, 6, false, { title: "New assignment: Update your season statistics", body: "Due in 6 days. Assigned by Demo Coordinator.", category: "assignment", priority: "normal", href: "/athlete/stats" }),
    n(DEMO_IDS.athleteUser, 1, 2, false, { title: "Camp registration closes soon", body: "Northgate State Winter Prospect Camp (sample) registration closes in 10 days. $60 external expense.", category: "camp", priority: "normal", href: "/athlete/camps" }),
    n(DEMO_IDS.athleteUser, 1, 4, false, { title: "Announcement: Junior recruiting meeting", body: "Meet in the field house after practice on Tuesday.", category: "announcement", priority: "high", href: "/athlete" }),
    n(DEMO_IDS.athleteUser, 2, 1, true, { title: "Add your Hudl profile link", body: "Coaches look for film first. Add your Hudl link to your profile.", category: "profile", priority: "normal", href: "/athlete/profile#recruiting" }),
    n(DEMO_IDS.athleteUser, 1, 8, true, { title: "Coach response logged", body: "Bluewater Community College (sample) replied to your email.", category: "follow_up", priority: "normal", href: "/athlete/tracker" }),
    n(DEMO_IDS.athleteUser, 9, 3, true, { title: "Measurements verified", body: "Your 40-yard dash and vertical jump were verified by Demo Coordinator.", category: "system", priority: "normal", href: "/athlete/profile#athletic" }),
    n(DEMO_IDS.athleteUser, 30, 2, true, { title: "Welcome to RaiderRecruit", body: "Your recruiting home base. Check What You Need To Do Next every time you log in.", category: "system", priority: "normal", href: "/athlete" }),

    n(DEMO_IDS.newAthleteUser, 0, 1, false, { title: "Welcome to RaiderRecruit", body: "Start by setting up your recruiting profile. You can skip anything you don't have yet.", category: "system", priority: "high", href: "/onboarding" }),
    n(DEMO_IDS.newAthleteUser, 1, 4, false, { title: "Announcement: Junior recruiting meeting", body: "Meet in the field house after practice on Tuesday.", category: "announcement", priority: "normal", href: "/athlete" }),

    n(DEMO_IDS.coordinator, 0, 2, false, { title: "Overdue follow-ups across the roster", body: "Several athletes have follow-ups past due. Review the athletes list.", category: "follow_up", priority: "high", href: "/coordinator/athletes?filter=follow_ups" }),
    n(DEMO_IDS.coordinator, 0, 5, false, { title: "Assignment progress: Update your season statistics", body: "Completion is still low with 6 days to go.", category: "assignment", priority: "normal", href: "/coordinator/assignments" }),
    n(DEMO_IDS.coordinator, 1, 3, false, { title: "Inactive athletes", body: "4 athletes haven't signed in for 3+ weeks.", category: "roster", priority: "normal", href: "/coordinator/athletes?filter=inactive" }),
    n(DEMO_IDS.coordinator, 3, 2, true, { title: "Commitment recorded", body: "A senior logged a verbal commitment (sample).", category: "roster", priority: "normal", href: "/coordinator/athletes" }),
    n(DEMO_IDS.coordinator, 6, 1, true, { title: "Offer recorded", body: "A senior logged a new offer (sample).", category: "roster", priority: "normal", href: "/coordinator/athletes" }),
  ];

  // --- Email Center history (sandbox: these were "sent" by the athlete from
  // their own email and logged; RaiderRecruit itself never sends) --------------
  const emails: EmailMessage[] = [];
  const email = (athleteId: string, contact: ContactRecord, templateId: EmailTemplateId, status: EmailMessage["status"], daysAgo: number, extras: Record<string, string> = {}, batch = id("b")) => {
    const a = athletes.find((x) => x.id === athleteId)!;
    const u = users.find((x) => x.id === a.userId)!;
    const r = renderTemplate(getTemplate(templateId), { athlete: a, contact, athleteEmail: u.email, coordinatorName: "Demo Coordinator", includeAcademics: false, extras });
    const at = ts(daysAgo, 1);
    emails.push({
      id: id("em"), athleteId, contactId: contact.id, templateId, batchId: batch,
      to: { name: contact.coachName, email: contact.coachEmail, school: contact.schoolName },
      subject: r.subject, body: r.body, status, createdAt: at, updatedAt: at,
      ...(status === "sent_manual" ? { sentAt: at, followUpOn: addDays(at.slice(0, 10), DEFAULT_EMAIL_SETTINGS.followUpDays) } : {}),
      ...(status === "ready" && templateId === "intro" ? { reviewedBy: DEMO_IDS.coordinator, reviewedAt: at } : {}),
    });
  };
  const mc = (name: string) => contacts.find((c) => c.athleteId === DEMO_IDS.athlete && c.schoolName === name)!;
  email(DEMO_IDS.athlete, mc("Cedar Plains College"), "intro", "sent_manual", 62);
  email(DEMO_IDS.athlete, mc("Northgate State University"), "intro", "sent_manual", 48);
  email(DEMO_IDS.athlete, mc("Prairie Ridge University"), "intro", "sent_manual", 30);
  email(DEMO_IDS.athlete, mc("Bluewater Community College"), "intro", "sent_manual", 20);
  email(DEMO_IDS.athlete, mc("Lakemont College"), "intro", "sent_manual", 6);
  email(DEMO_IDS.athlete, mc("Northgate State University"), "continued_interest", "sent_manual", 5);
  email(DEMO_IDS.athlete, mc("Ironwood State University"), "intro", "sent_manual", 2);
  email(DEMO_IDS.athlete, mc("Cedar Plains College"), "thank_you", "ready", 1, { reason: "calling me last week about your junior day" });

  // Two introductions from other athletes waiting for coordinator approval.
  const pendingFrom = ["a_demo_roster_7", "a_demo_roster_1"];
  for (const aid of pendingFrom) {
    const a = athletes.find((x) => x.id === aid);
    const target = contacts.find((c) => c.athleteId === aid && !c.firstContactedOn);
    if (a && a.onboarding.status === "complete" && target) email(aid, target, "intro", "pending_approval", 0);
  }
  const pendingCount = emails.filter((e) => e.status === "pending_approval").length;
  if (pendingCount) {
    notifications.unshift({
      id: id("n"), recipientUserId: DEMO_IDS.coordinator, createdAt: ts(0, 1), readAt: null, demo: true,
      title: `${pendingCount} recruiting email${pendingCount === 1 ? "" : "s"} waiting for your approval`,
      body: "Introductions from athletes need your review before they can be sent.", category: "follow_up", priority: "high", href: "/coordinator/email",
    });
  }

  return {
    version: DEMO_VERSION,
    seededAt: nowIso,
    users,
    athletes,
    contacts,
    notifications,
    announcements,
    deadlines,
    assignments,
    camps,
    weeklyGoals,
    roadmapProgress,
    activity: activity.sort((a, b) => b.at.localeCompare(a.at)),
    audit: [{ id: id("au"), actorUserId: "system", action: "demo.seeded", targetAthleteId: null, detail: "Demonstration data initialized in this browser.", at: nowIso }],
    emails,
    emailSettings: { ...DEFAULT_EMAIL_SETTINGS },
    templateOverrides: {},
    accounts: [],
    colleges: [],
    resources: starterResources(ts(0)),
    filmReviews: [],
    campRsvps: [],
    collegeOutreach: [],
  };
}

/**
 * Official starting points every program gets (homepages of the governing and
 * aid organizations only, so nothing here can go stale or be wrong).
 */
export function starterResources(at: string): Resource[] {
  const r = (id: string, title: string, url: string, description: string, category: Resource["category"]): Resource => ({ id, title, url, description, category, addedBy: "RaiderRecruit", addedAt: at, builtIn: true });
  return [
    r("res_ncaa_ec", "NCAA Eligibility Center", "https://www.eligibilitycenter.org", "Register here to play NCAA Division I or II. Check what your account needs.", "Eligibility"),
    r("res_naia_ec", "NAIA Eligibility Center (PlayNAIA)", "https://play.mynaia.org", "Register here to play at an NAIA school.", "Eligibility"),
    r("res_njcaa", "NJCAA", "https://www.njcaa.org", "The national association for junior college athletics.", "Eligibility"),
    r("res_fafsa", "FAFSA (Federal Student Aid)", "https://studentaid.gov", "Apply for federal financial aid for college.", "Paying for college"),
  ];
}
