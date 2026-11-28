import type {
  AidImportance, Channel, Division, EligibilityStatus, GpaScale, NotificationCategory,
  PositionCode, PositionGroup, PublicFieldKey, RecruitingStatus, TravelPreference,
} from "./types";

export const POSITIONS: { code: PositionCode; label: string; group: PositionGroup; side: "Offense" | "Defense" | "Special Teams" | "Multiple" }[] = [
  { code: "QB", label: "Quarterback", group: "QB", side: "Offense" },
  { code: "RB", label: "Running Back", group: "RB", side: "Offense" },
  { code: "FB", label: "Fullback", group: "RB", side: "Offense" },
  { code: "WR", label: "Wide Receiver", group: "WR", side: "Offense" },
  { code: "TE", label: "Tight End", group: "TE", side: "Offense" },
  { code: "OT", label: "Offensive Tackle", group: "OL", side: "Offense" },
  { code: "OG", label: "Offensive Guard", group: "OL", side: "Offense" },
  { code: "C", label: "Center", group: "OL", side: "Offense" },
  { code: "DT", label: "Defensive Tackle", group: "DL", side: "Defense" },
  { code: "DE", label: "Defensive End", group: "DL", side: "Defense" },
  { code: "ILB", label: "Inside Linebacker", group: "LB", side: "Defense" },
  { code: "OLB", label: "Outside Linebacker", group: "LB", side: "Defense" },
  { code: "CB", label: "Cornerback", group: "CB", side: "Defense" },
  { code: "S", label: "Safety", group: "S", side: "Defense" },
  { code: "K", label: "Kicker", group: "SPEC", side: "Special Teams" },
  { code: "P", label: "Punter", group: "SPEC", side: "Special Teams" },
  { code: "LS", label: "Long Snapper", group: "SPEC", side: "Special Teams" },
  { code: "ATH", label: "Athlete (multiple)", group: "ATH", side: "Multiple" },
];

export const POSITION_GROUPS: { id: PositionGroup; label: string }[] = [
  { id: "QB", label: "Quarterbacks" },
  { id: "RB", label: "Running Backs" },
  { id: "WR", label: "Wide Receivers" },
  { id: "TE", label: "Tight Ends" },
  { id: "OL", label: "Offensive Line" },
  { id: "DL", label: "Defensive Line" },
  { id: "LB", label: "Linebackers" },
  { id: "CB", label: "Cornerbacks" },
  { id: "S", label: "Safeties" },
  { id: "SPEC", label: "Specialists" },
  { id: "ATH", label: "Athletes" },
];

export function positionLabel(code: string): string {
  return POSITIONS.find((p) => p.code === code)?.label ?? code;
}
export function positionGroupOf(code: string): PositionGroup | null {
  return POSITIONS.find((p) => p.code === code)?.group ?? null;
}

export const DIVISIONS: { id: Division; label: string; short: string }[] = [
  { id: "FBS", label: "NCAA Division I FBS", short: "D1 FBS" },
  { id: "FCS", label: "NCAA Division I FCS", short: "D1 FCS" },
  { id: "D2", label: "NCAA Division II", short: "D2" },
  { id: "D3", label: "NCAA Division III", short: "D3" },
  { id: "NAIA", label: "NAIA", short: "NAIA" },
  { id: "JUCO", label: "Junior College", short: "JUCO" },
];
export function divisionShort(id: Division): string {
  return DIVISIONS.find((d) => d.id === id)?.short ?? id;
}

export type Tone = "neutral" | "primary" | "success" | "warning" | "danger" | "muted";

/** The 12 recruiting statuses, in pipeline order, grouped into five lanes. */
export const RECRUITING_STATUSES: { id: RecruitingStatus; label: string; lane: PipelineLane; tone: Tone }[] = [
  { id: "interested", label: "Interested in school", lane: "research", tone: "neutral" },
  { id: "not_contacted", label: "Not contacted", lane: "research", tone: "neutral" },
  { id: "contacted", label: "Contacted", lane: "outreach", tone: "primary" },
  { id: "awaiting_response", label: "Awaiting response", lane: "outreach", tone: "primary" },
  { id: "follow_up_due", label: "Follow-up due", lane: "outreach", tone: "warning" },
  { id: "coach_responded", label: "Coach responded", lane: "engaged", tone: "success" },
  { id: "active_communication", label: "Active communication", lane: "engaged", tone: "success" },
  { id: "recruiting_interest", label: "Recruiting interest", lane: "engaged", tone: "success" },
  { id: "visit_scheduled", label: "Visit scheduled", lane: "advanced", tone: "primary" },
  { id: "offer_received", label: "Offer received", lane: "advanced", tone: "success" },
  { id: "committed", label: "Committed", lane: "advanced", tone: "success" },
  { id: "no_longer_pursuing", label: "No longer pursuing", lane: "closed", tone: "muted" },
];

export type PipelineLane = "research" | "outreach" | "engaged" | "advanced" | "closed";
export const PIPELINE_LANES: { id: PipelineLane; label: string; description: string }[] = [
  { id: "research", label: "Researching", description: "Schools you are considering" },
  { id: "outreach", label: "Outreach", description: "Contacted, waiting, or due for follow-up" },
  { id: "engaged", label: "Engaged", description: "Coaches are communicating with you" },
  { id: "advanced", label: "Advanced", description: "Visits, offers, and commitments" },
  { id: "closed", label: "Closed", description: "No longer pursuing" },
];

export function statusMeta(id: RecruitingStatus) {
  return RECRUITING_STATUSES.find((s) => s.id === id)!;
}

/** Statuses where outreach has actually happened. */
export const CONTACTED_STATUSES: RecruitingStatus[] = RECRUITING_STATUSES
  .filter((s) => s.lane !== "research")
  .map((s) => s.id)
  .filter((s) => s !== "no_longer_pursuing");

/** Statuses that represent recruiting interest from the college side. */
export const INTEREST_STATUSES: RecruitingStatus[] = ["recruiting_interest", "visit_scheduled", "offer_received", "committed"];

export const INACTIVE_STATUSES: RecruitingStatus[] = ["no_longer_pursuing", "committed"];

export const CHANNELS: { id: Channel; label: string }[] = [
  { id: "email", label: "Email" },
  { id: "social_dm", label: "Social media message" },
  { id: "phone", label: "Phone call" },
  { id: "text", label: "Text message" },
  { id: "in_person", label: "In person" },
  { id: "camp", label: "Camp" },
  { id: "questionnaire", label: "Questionnaire" },
  { id: "other", label: "Other" },
];
export function channelLabel(id: Channel | null): string {
  return CHANNELS.find((c) => c.id === id)?.label ?? "—";
}

export const NOTIFICATION_CATEGORIES: Record<NotificationCategory, string> = {
  assignment: "Assignment",
  deadline: "Deadline",
  camp: "Camp",
  follow_up: "Follow-up",
  announcement: "Announcement",
  profile: "Profile",
  system: "System",
  roster: "Roster",
};

export const GPA_SCALES: { id: GpaScale; label: string; max: number }[] = [
  { id: "4.0", label: "4.0 scale", max: 4 },
  { id: "5.0", label: "5.0 scale (weighted)", max: 5 },
  { id: "6.0", label: "6.0 scale (weighted)", max: 6 },
  { id: "100", label: "100-point scale", max: 100 },
];

export const ELIGIBILITY_OPTIONS: { id: EligibilityStatus; label: string }[] = [
  { id: "not_started", label: "Not started" },
  { id: "learning", label: "Learning the requirements" },
  { id: "registered", label: "Registered with an eligibility center" },
  { id: "unsure", label: "Not sure" },
];

export const TRAVEL_OPTIONS: { id: TravelPreference; label: string }[] = [
  { id: "close_to_home", label: "Close to home (within ~2 hours)" },
  { id: "in_state", label: "Anywhere in Texas" },
  { id: "regional", label: "Texas and nearby states" },
  { id: "anywhere", label: "Anywhere in the country" },
  { id: "unsure", label: "Not sure yet" },
];

export const AID_OPTIONS: { id: AidImportance; label: string }[] = [
  { id: "essential", label: "Financial aid or scholarship is essential" },
  { id: "important", label: "Very important" },
  { id: "somewhat", label: "Somewhat important" },
  { id: "unsure", label: "Not sure yet" },
];

/** Fields an athlete may opt in to show on a future public recruiting page. */
export const PUBLIC_FIELDS: { key: PublicFieldKey; label: string; sensitive?: boolean }[] = [
  { key: "name", label: "Name" },
  { key: "gradYear", label: "Graduation year" },
  { key: "positions", label: "Positions" },
  { key: "jerseyNumber", label: "Jersey number" },
  { key: "heightWeight", label: "Height and weight" },
  { key: "measurements", label: "Verified measurements" },
  { key: "stats", label: "Athletic statistics" },
  { key: "awards", label: "Awards and accomplishments" },
  { key: "hudlUrl", label: "Hudl profile link" },
  { key: "highlightUrl", label: "Highlight film link" },
  { key: "socials", label: "Recruiting social accounts" },
  { key: "gpa", label: "GPA", sensitive: true },
  { key: "testScores", label: "SAT / ACT scores", sensitive: true },
  { key: "intendedMajor", label: "Intended major", sensitive: true },
];

export const MEASUREMENTS: { key: "forty" | "shuttle" | "vertical" | "broad"; label: string; unit: string; hint: string; min: number; max: number; decimals: number }[] = [
  { key: "forty", label: "40-yard dash", unit: "sec", hint: "Electronic or hand-timed, e.g. 4.72", min: 3.8, max: 8, decimals: 2 },
  { key: "shuttle", label: "Shuttle (5-10-5)", unit: "sec", hint: "Pro agility shuttle, e.g. 4.38", min: 3.5, max: 7, decimals: 2 },
  { key: "vertical", label: "Vertical jump", unit: "in", hint: "Inches, e.g. 30.5", min: 8, max: 50, decimals: 1 },
  { key: "broad", label: "Broad jump", unit: "in", hint: "Inches, e.g. 112 (9 ft 4 in)", min: 48, max: 160, decimals: 0 },
];

export function formatHeight(inches: number | null): string {
  if (inches == null) return "—";
  return `${Math.floor(inches / 12)}′${inches % 12}″`;
}

export function formatInchesAsFeet(inches: number | null): string {
  if (inches == null) return "";
  return `${Math.floor(inches / 12)} ft ${Math.round(inches % 12)} in`;
}
