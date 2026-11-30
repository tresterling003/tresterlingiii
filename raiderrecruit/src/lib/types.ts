/**
 * RaiderRecruit domain types.
 *
 * These mirror the proposed PostgreSQL schema in db/migrations (camelCase here,
 * snake_case in SQL). The demo store and the future database-backed
 * repository both speak these types, so pages do not change when real
 * infrastructure is connected.
 */

export type Role = "athlete" | "coordinator" | "assistant_coach" | "parent";

export type GradeLevel = 9 | 10 | 11 | 12;

export type PositionCode =
  | "QB" | "RB" | "FB" | "WR" | "TE" | "OT" | "OG" | "C"
  | "DT" | "DE" | "ILB" | "OLB" | "CB" | "S" | "K" | "P" | "LS" | "ATH";

export type PositionGroup =
  | "QB" | "RB" | "WR" | "TE" | "OL" | "DL" | "LB" | "CB" | "S" | "SPEC" | "ATH";

export type Division = "FBS" | "FCS" | "D2" | "D3" | "NAIA" | "JUCO";

export interface DemoUser {
  id: string;
  role: Role;
  displayName: string;
  /** Sign-in email. Demo accounts use the reserved .example domain. */
  email: string;
  title?: string;
  athleteId?: string;
  createdAt: string;
  lastActiveAt: string;
  /** Live mode: the coordinator who set up the program. */
  isOwner?: boolean;
  /** Live mode: a player added by a coordinator who hasn't joined yet has a personal invite code. */
  inviteCode?: string;
  /** Live mode: false until the person creates their sign-in. */
  joined?: boolean;
}

/**
 * A performance measurement. Athletes may enter a value, but only a
 * coordinator can mark it verified. Changing the value clears verification.
 */
export interface Measurement {
  value: number | null;
  source: "self_reported" | "verified";
  verifiedBy?: string;
  verifiedOn?: string;
}

export type MeasurementKey = "forty" | "shuttle" | "vertical" | "broad";

export interface AthleteBasic {
  firstName: string;
  lastName: string;
  gradYear: number | null;
  gradeLevel: GradeLevel | null;
  primaryPosition: PositionCode | "";
  secondaryPosition: PositionCode | "";
  jerseyNumber: string;
  /** Cell number, shown in the athlete's own recruiting emails if they add it. */
  phone?: string;
}

export interface AthleteAthletic {
  heightIn: number | null;
  weightLb: number | null;
  forty: Measurement;
  shuttle: Measurement;
  vertical: Measurement;
  broad: Measurement;
  stats: string;
  awards: string;
  varsityYears: number | null;
  otherSports: string;
  /** Structured season stats (position-specific boxes). */
  seasonStats?: { season: number; values: Record<string, number>; updatedAt: string };
}

export type GpaScale = "4.0" | "5.0" | "6.0" | "100";
export type EligibilityStatus = "" | "not_started" | "learning" | "registered" | "unsure";

/** PRIVATE by default. Visible only to the athlete and authorized staff. */
export interface AthleteAcademic {
  gpa: number | null;
  gpaScale: GpaScale;
  intendedMajor: string;
  academicInterests: string;
  sat: number | null;
  act: number | null;
  eligibilityStatus: EligibilityStatus;
}

export type TravelPreference = "" | "close_to_home" | "in_state" | "regional" | "anywhere" | "unsure";
export type AidImportance = "" | "essential" | "important" | "somewhat" | "unsure";

export interface AthleteRecruiting {
  hudlUrl: string;
  highlightUrl: string;
  socialX: string;
  socialInstagram: string;
  socialOther: string;
  schoolsContacted: string;
  existingInterest: string;
  offers: string;
  goals: string;
  preferredLocations: string;
  travelPreference: TravelPreference;
  preferredDivisions: Division[];
  aidImportance: AidImportance;
  financialNotes: string;
}

export type ProfileSection = "basic" | "athletic" | "academic" | "recruiting";

export type OnboardingStatus = "not_started" | "in_progress" | "complete";

export interface Athlete {
  id: string;
  userId: string;
  basic: AthleteBasic;
  athletic: AthleteAthletic;
  academic: AthleteAcademic;
  recruiting: AthleteRecruiting;
  /** Fields the athlete opted to show on a future public page. Default: none. */
  publicFields: PublicFieldKey[];
  onboarding: { status: OnboardingStatus; step: number; completedAt?: string };
  createdAt: string;
  updatedAt: string;
  lastActiveAt: string;
}

export type PublicFieldKey =
  | "name" | "gradYear" | "positions" | "jerseyNumber" | "heightWeight"
  | "measurements" | "stats" | "awards" | "hudlUrl" | "highlightUrl"
  | "socials" | "gpa" | "testScores" | "intendedMajor";

export type RecruitingStatus =
  | "interested" | "not_contacted" | "contacted" | "awaiting_response"
  | "follow_up_due" | "coach_responded" | "active_communication"
  | "recruiting_interest" | "visit_scheduled" | "offer_received"
  | "committed" | "no_longer_pursuing";

export type Channel =
  | "email" | "social_dm" | "phone" | "text" | "in_person" | "camp" | "questionnaire" | "other";

export interface Interaction {
  id: string;
  on: string; // YYYY-MM-DD
  channel: Channel;
  direction: "outbound" | "inbound";
  summary: string;
}

export interface ContactRecord {
  id: string;
  athleteId: string;
  schoolName: string;
  division: Division;
  city: string;
  state: string;
  /** True for built-in demo records (fictional schools and coaches). */
  isSample: boolean;
  coachName: string;
  coachPosition: string;
  coachEmail: string;
  coachPhone?: string;
  /** X / Twitter handle without "@". */
  coachX?: string;
  coachProfileUrl?: string;
  contactVerified: boolean;
  conference?: string;
  /** Other coaches found on the official staff page when the school was added. */
  otherCoaches?: StaffContact[];
  /** Where the coach details came from and when they were checked. Never guessed. */
  source?: { label: string; url: string; checkedOn: string };
  status: RecruitingStatus;
  firstContactedOn: string | null;
  lastContactedOn: string | null;
  method: Channel | null;
  followUpOn: string | null;
  questionnaire: "not_started" | "submitted" | "not_available";
  campAttended: boolean;
  visit: "none" | "requested" | "scheduled" | "completed";
  interestLevel: "none" | "low" | "medium" | "high";
  offer: boolean;
  notes: string;
  nextAction: string;
  interactions: Interaction[];
}

export interface StaffContact {
  name: string;
  title: string;
  email?: string;
  phone?: string;
  x?: string;
  profileUrl?: string;
}

export type NotificationCategory =
  | "assignment" | "deadline" | "camp" | "follow_up" | "announcement" | "profile" | "system" | "roster";

export interface AppNotification {
  id: string;
  recipientUserId: string;
  title: string;
  body: string;
  category: NotificationCategory;
  priority: "normal" | "high";
  createdAt: string;
  readAt: string | null;
  href?: string;
  /** True for demonstration content. Live notifications are in-app only. */
  demo: boolean;
  /** Notifications sent together share a batch id (for the sent history). */
  batchId?: string;
  sentBy?: string;
  /** What made the app send it ("outreach" = reach-out reminder). */
  kind?: "outreach";
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  author: string;
  audienceLabel: string;
  createdAt: string;
  priority: "normal" | "high";
  /** Who sees it. null/absent = every athlete. */
  gradeLevels?: GradeLevel[] | null;
}

export interface Deadline {
  id: string;
  /** null = applies to every athlete in the audience */
  athleteId: string | null;
  gradeLevels: GradeLevel[] | null;
  title: string;
  dueOn: string;
  category: "assignment" | "camp" | "academic" | "application" | "testing" | "questionnaire";
  href?: string;
}

export interface Assignment {
  id: string;
  title: string;
  description: string;
  /** Where the athlete completes it (e.g. "/athlete/stats"). Inferred from the title when absent. */
  href?: string;
  dueOn: string;
  gradeLevels: GradeLevel[] | null;
  completedBy: string[];
  createdAt: string;
}

export interface Camp {
  id: string;
  name: string;
  host: string;
  division: Division;
  city: string;
  state: string;
  startsOn: string;
  registrationDeadline: string;
  /** USD. 0 = free. Costs are external expenses paid to the official provider. */
  cost: number;
  positions: string;
  isSample: boolean;
  /** Official registration page. */
  url?: string;
  notes?: string;
  gradeLevels?: GradeLevel[] | null;
  addedBy?: string;
}

/** An athlete's plan for a camp. */
export interface CampRsvp {
  id: string;
  campId: string;
  athleteId: string;
  status: "interested" | "registered" | "attended" | "not_going";
  updatedAt: string;
}

/** A school on the program's college list, with its staff as read from the official site. */
export interface CollegeEntry {
  id: string;
  name: string;
  division: Division | null;
  conference: string;
  city: string;
  state: string;
  website: string;
  coaches: StaffContact[];
  source?: { label: string; url: string; checkedOn: string };
  notes: string;
  addedBy: string;
  addedAt: string;
}

export type ResourceCategory = "Eligibility" | "Recruiting" | "Academics" | "Camps" | "Film" | "Paying for college" | "Other";

export interface Resource {
  id: string;
  title: string;
  url: string;
  description: string;
  category: ResourceCategory;
  addedBy: string;
  addedAt: string;
  builtIn?: boolean;
}

/** An athlete asks the coordinator to review his film. */
export interface FilmReview {
  id: string;
  athleteId: string;
  filmUrl: string;
  note: string;
  status: "pending" | "reviewed";
  requestedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  working?: string;
  fixNext?: string;
  ready?: "ready" | "not_yet";
}

/** A coach's email to college coaches about players (a recommendation or the prospect list). */
export interface CollegeOutreach {
  id: string;
  kind: "recommend" | "prospects";
  athleteIds: string[];
  recipients: { school: string; coachName: string; email: string }[];
  subject: string;
  sentAt: string;
  /** Coach's display name. */
  sentBy: string;
}

export interface ProgramInfo {
  name: string;
  /** Coordinators only. */
  joinCode?: string;
  coachCode?: string;
}

export interface WeeklyGoal {
  id: string;
  athleteId: string;
  label: string;
  target: number;
  current: number;
}

export interface ActivityEvent {
  id: string;
  athleteId: string;
  type: "contact_logged" | "coach_response" | "offer" | "commitment" | "profile_updated" | "onboarding_complete" | "assignment_complete" | "measurement_verified";
  summary: string;
  at: string;
}

export interface AuditEntry {
  id: string;
  actorUserId: string;
  action: string;
  targetAthleteId: string | null;
  detail: string;
  at: string;
}

export interface DemoState {
  version: number;
  seededAt: string;
  users: DemoUser[];
  athletes: Athlete[];
  contacts: ContactRecord[];
  notifications: AppNotification[];
  announcements: Announcement[];
  deadlines: Deadline[];
  assignments: Assignment[];
  camps: Camp[];
  weeklyGoals: WeeklyGoal[];
  /** Roadmap milestone ids each athlete has completed (Phase 2 makes this interactive). */
  roadmapProgress: Record<string, string[]>;
  activity: ActivityEvent[];
  audit: AuditEntry[];
  /** Email Center (sandbox: RaiderRecruit never transmits these). */
  emails: EmailMessage[];
  emailSettings: EmailSettings;
  /** Coordinator edits to the default template wording, keyed by template id. */
  templateOverrides: Record<string, TemplateOverride>;
  /** Accounts created on this device (password hashes only — never passwords). */
  accounts: LocalAccount[];
  colleges: CollegeEntry[];
  resources: Resource[];
  filmReviews: FilmReview[];
  campRsvps: CampRsvp[];
  /** Coach-to-college emails (coordinators only). */
  collegeOutreach: CollegeOutreach[];
  /** Live mode: the program's name (and join codes for coordinators). */
  program?: ProgramInfo;
}

/**
 * An account created on this device. The password is stored only as a
 * salted PBKDF2-SHA-256 hash. When a database is connected, accounts move to
 * the server-side auth provider and this list is no longer used.
 */
export interface LocalAccount {
  userId: string;
  /** Normalized (trimmed, lower-case) email used to log in. */
  email: string;
  salt: string;
  hash: string;
  iterations: number;
  createdAt: string;
}

export type EmailTemplateId =
  | "intro" | "follow_up" | "film_update" | "stats_update" | "camp_intro" | "camp_thanks"
  | "visit_request" | "academic" | "athletic" | "continued_interest" | "thank_you" | "commitment";

/**
 * Lifecycle of a prepared recruiting email:
 *   pending_approval → (approved → ready) | returned
 *   ready → sent_manual (athlete sent it from their own email and logged it)
 * "sent" through RaiderRecruit is not possible until an approved email
 * integration is enabled.
 */
export type EmailStatus = "pending_approval" | "returned" | "ready" | "sent_manual" | "discarded";

export interface EmailMessage {
  id: string;
  athleteId: string;
  contactId: string;
  templateId: EmailTemplateId;
  batchId: string;
  to: { name: string; email: string; school: string };
  subject: string;
  body: string;
  status: EmailStatus;
  createdAt: string;
  updatedAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
  sentAt?: string;
  followUpOn?: string;
}

export interface EmailSettings {
  /** Which emails need coordinator approval before they're ready. */
  approval: "none" | "introductions" | "all";
  /** Max personalized emails in one batch. */
  batchLimit: number;
  /** Max emails an athlete may prepare per day. */
  dailyLimit: number;
  /** Days after sending before a follow-up reminder is due. */
  followUpDays: number;
  /** Always false until the district approves an email integration. */
  sendingEnabled: false;
}

export interface TemplateOverride {
  subject: string;
  body: string;
  updatedAt: string;
  updatedBy: string;
}

export interface Session {
  userId: string;
  startedAt: string;
  /** demo = a built-in demonstration account; device = an account created on this device; live = signed in to the shared database. */
  mode: "demo" | "device" | "live";
}
