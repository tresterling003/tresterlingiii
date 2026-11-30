/**
 * Program management actions: roster, assignments, announcements,
 * notifications, the college list, resources, camps and film reviews.
 *
 * Same rules as actions.ts: every write checks the permission policy first,
 * works in demo mode (this browser) and live mode (re-run and saved on the
 * server, with the acting user taken from the session).
 */
import { can } from "@/lib/auth/permissions";
import { todayISO } from "@/lib/dates";
import { emptyAthlete } from "@/lib/demo/seed";
import { getState, updateState } from "@/lib/demo/store";
import { athleteGrade } from "@/lib/logic/stage";
import { cleanSchoolName } from "@/lib/logic/tracker";
import { liveAction } from "@/lib/live/sync";
import type {
  AppNotification, Assignment, Athlete, Camp, CampRsvp, CollegeEntry, CollegeOutreach, DemoState, DemoUser, Division, FilmReview, GradeLevel,
  NotificationCategory, PositionCode, Resource, ResourceCategory, StaffContact,
} from "@/lib/types";
import { secureToken, uid } from "@/lib/utils";

type Result = { ok: true } | { ok: false; error: string };
const DENIED = { ok: false as const, error: "You don't have permission to do that." };
const user = (s: DemoState, id: string) => s.users.find((u) => u.id === id) ?? null;
const clean = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const cleanText = (v: unknown, max: number) => String(v ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);
const isDate = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const httpUrl = (v: unknown) => {
  const s = clean(v, 500);
  if (!s) return "";
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : "";
  } catch {
    return "";
  }
};
const GRADES: GradeLevel[] = [9, 10, 11, 12];
const cleanGrades = (g: unknown): GradeLevel[] | null => {
  if (!Array.isArray(g)) return null;
  const list = GRADES.filter((x) => g.includes(x));
  return list.length && list.length < 4 ? list : null;
};
const audit = (s: DemoState, actorId: string, action: string, detail: string, targetAthleteId: string | null = null, at = new Date().toISOString()): DemoState => ({
  ...s,
  audit: [{ id: uid("au"), actorUserId: actorId, action, targetAthleteId, detail, at }, ...s.audit].slice(0, 500),
});

/** Athletes (and their user accounts) in an audience. */
function audienceUsers(s: DemoState, grades: GradeLevel[] | null, athleteIds?: string[] | null): DemoUser[] {
  const today = todayISO();
  return s.athletes
    .filter((a) => (!athleteIds || athleteIds.includes(a.id)) && (!grades || (() => { const g = athleteGrade(a, today); return g !== null && grades.includes(g); })()))
    .map((a) => s.users.find((u) => u.id === a.userId))
    .filter((u): u is DemoUser => !!u);
}

function notifyMany(s: DemoState, recipients: DemoUser[], n: { title: string; body: string; category: NotificationCategory; priority: "normal" | "high"; href?: string; sentBy?: string }, batchId = uid("batch")): DemoState {
  const now = new Date().toISOString();
  const items: AppNotification[] = recipients.map((r) => ({
    id: uid("n"), recipientUserId: r.id, createdAt: now, readAt: null, demo: false, batchId,
    title: n.title.slice(0, 120), body: n.body.slice(0, 600), category: n.category, priority: n.priority, ...(n.href ? { href: n.href } : {}), ...(n.sentBy ? { sentBy: n.sentBy } : {}),
  }));
  return { ...s, notifications: [...items, ...s.notifications] };
}

const coordinators = (s: DemoState) => s.users.filter((u) => u.role === "coordinator");
const gradeLabel = (g: GradeLevel[] | null) => (!g ? "All athletes" : g.map((x) => ({ 9: "Freshmen", 10: "Sophomores", 11: "Juniors", 12: "Seniors" })[x]).join(", "));

// ---------------------------------------------------------------------------
// Roster
// ---------------------------------------------------------------------------

export interface NewAthleteInput { firstName: string; lastName: string; gradYear?: number | null; position?: PositionCode | ""; email?: string }

function addAthleteImpl(actorId: string, input: NewAthleteInput): { ok: true; athleteId: string; inviteCode: string } | { ok: false; error: string } {
  const s = getState();
  if (!can(user(s, actorId), "roster.manage")) return DENIED;
  const firstName = clean(input.firstName, 40);
  const lastName = clean(input.lastName, 40);
  if (!firstName || !lastName) return { ok: false, error: "Add a first and last name." };
  const gradYear = input.gradYear && input.gradYear >= 2020 && input.gradYear <= 2040 ? Math.round(input.gradYear) : null;
  const dupe = s.athletes.find((a) => a.basic.firstName.toLowerCase() === firstName.toLowerCase() && a.basic.lastName.toLowerCase() === lastName.toLowerCase() && (!gradYear || a.basic.gradYear === gradYear));
  if (dupe) return { ok: false, error: `${firstName} ${lastName} is already on the roster.` };
  const now = new Date().toISOString();
  const userId = uid("u");
  const athleteId = uid("a");
  const inviteCode = secureToken("inv");
  const email = clean(input.email, 254).toLowerCase();
  const u: DemoUser = { id: userId, role: "athlete", displayName: `${firstName} ${lastName}`, email: /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email) ? email : "", athleteId, createdAt: now, lastActiveAt: now, joined: false, inviteCode };
  const blank = emptyAthlete(athleteId, userId, now);
  const a: Athlete = { ...blank, basic: { ...blank.basic, firstName, lastName, gradYear, primaryPosition: input.position ?? "" } };
  updateState((st) => audit({
    ...st,
    users: [...st.users, u],
    athletes: [...st.athletes, a],
    roadmapProgress: { ...st.roadmapProgress, [athleteId]: [] },
  }, actorId, "roster.add", `Added ${firstName} ${lastName}`, athleteId, now));
  return { ok: true, athleteId, inviteCode };
}

/** Removes a player and everything that belongs to them. */
function removeAthleteImpl(actorId: string, athleteId: string): Result {
  const s = getState();
  if (!can(user(s, actorId), "roster.manage")) return DENIED;
  const a = s.athletes.find((x) => x.id === athleteId);
  if (!a) return { ok: false, error: "Player not found." };
  const name = `${a.basic.firstName} ${a.basic.lastName}`.trim();
  updateState((st) => {
    const progress = { ...st.roadmapProgress };
    delete progress[athleteId];
    return audit({
      ...st,
      users: st.users.filter((u) => u.id !== a.userId),
      athletes: st.athletes.filter((x) => x.id !== athleteId),
      contacts: st.contacts.filter((x) => x.athleteId !== athleteId),
      emails: st.emails.filter((x) => x.athleteId !== athleteId),
      weeklyGoals: st.weeklyGoals.filter((x) => x.athleteId !== athleteId),
      activity: st.activity.filter((x) => x.athleteId !== athleteId),
      filmReviews: st.filmReviews.filter((x) => x.athleteId !== athleteId),
      campRsvps: st.campRsvps.filter((x) => x.athleteId !== athleteId),
      deadlines: st.deadlines.filter((x) => x.athleteId !== athleteId),
      notifications: st.notifications.filter((x) => x.recipientUserId !== a.userId),
      assignments: st.assignments.map((x) => (x.completedBy.includes(athleteId) ? { ...x, completedBy: x.completedBy.filter((y) => y !== athleteId) } : x)),
      roadmapProgress: progress,
    }, actorId, "roster.remove", `Removed ${name || "a player"} and their data`);
  });
  return { ok: true };
}

/** Only the coordinator who set up the program can remove another coach. */
function removeCoachImpl(actorId: string, userId: string): Result {
  const s = getState();
  const me = user(s, actorId);
  const coach = user(s, userId);
  if (!me || me.role !== "coordinator" || (!me.isOwner && s.users.some((u) => u.isOwner))) return { ok: false, error: "Only the coach who set up the program can remove coaches." };
  if (!coach || coach.role !== "coordinator") return { ok: false, error: "Coach not found." };
  if (coach.isOwner || coach.id === actorId) return { ok: false, error: "You can't remove yourself." };
  updateState((st) => audit({
    ...st,
    users: st.users.filter((u) => u.id !== userId),
    notifications: st.notifications.filter((n) => n.recipientUserId !== userId),
  }, actorId, "roster.remove_coach", `Removed coach ${coach.displayName}`));
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Assignments
// ---------------------------------------------------------------------------

export interface AssignmentInput { title: string; description: string; dueOn: string; gradeLevels: GradeLevel[] | null; href?: string }

function assignmentFrom(input: AssignmentInput): { ok: true; value: Omit<Assignment, "id" | "completedBy" | "createdAt"> } | { ok: false; error: string } {
  const title = clean(input.title, 120);
  if (!title) return { ok: false, error: "Give the assignment a title." };
  if (!isDate(input.dueOn)) return { ok: false, error: "Pick a due date." };
  const href = typeof input.href === "string" && /^\/athlete(\/[a-z-]*)*(\?[a-z=&_-]*)?$/i.test(input.href) ? input.href : undefined;
  return { ok: true, value: { title, description: cleanText(input.description, 1000), dueOn: input.dueOn, gradeLevels: cleanGrades(input.gradeLevels), ...(href ? { href } : {}) } };
}

function createAssignmentImpl(actorId: string, input: AssignmentInput): { ok: true; id: string } | { ok: false; error: string } {
  const s = getState();
  const me = user(s, actorId);
  if (!can(me, "program.publish")) return DENIED;
  const v = assignmentFrom(input);
  if (!v.ok) return v;
  const id = uid("as");
  const now = new Date().toISOString();
  const a: Assignment = { id, ...v.value, completedBy: [], createdAt: now };
  updateState((st) => audit(notifyMany({ ...st, assignments: [a, ...st.assignments] }, audienceUsers(st, a.gradeLevels), {
    title: `New assignment: ${a.title}`, body: a.description || "Open it from your Plan.", category: "assignment", priority: "normal", href: a.href ?? "/athlete/roadmap", sentBy: me!.displayName,
  }), actorId, "assignment.create", a.title, null, now));
  return { ok: true, id };
}

function updateAssignmentImpl(actorId: string, id: string, input: AssignmentInput): Result {
  const s = getState();
  if (!can(user(s, actorId), "program.publish")) return DENIED;
  if (!s.assignments.some((a) => a.id === id)) return { ok: false, error: "Assignment not found." };
  const v = assignmentFrom(input);
  if (!v.ok) return v;
  updateState((st) => ({ ...st, assignments: st.assignments.map((a) => (a.id === id ? { ...a, ...v.value } : a)) }));
  return { ok: true };
}

function deleteAssignmentImpl(actorId: string, id: string): Result {
  const s = getState();
  if (!can(user(s, actorId), "program.publish")) return DENIED;
  const a = s.assignments.find((x) => x.id === id);
  if (!a) return { ok: false, error: "Assignment not found." };
  updateState((st) => audit({ ...st, assignments: st.assignments.filter((x) => x.id !== id) }, actorId, "assignment.delete", a.title));
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Announcements and notifications
// ---------------------------------------------------------------------------

export interface AnnouncementInput { title: string; body: string; gradeLevels: GradeLevel[] | null; priority: "normal" | "high" }

function publishAnnouncementImpl(actorId: string, input: AnnouncementInput): { ok: true; id: string } | { ok: false; error: string } {
  const s = getState();
  const me = user(s, actorId);
  if (!can(me, "program.publish")) return DENIED;
  const title = clean(input.title, 120);
  const body = cleanText(input.body, 2000);
  if (!title || !body) return { ok: false, error: "Add a title and a message." };
  const grades = cleanGrades(input.gradeLevels);
  const id = uid("an");
  const now = new Date().toISOString();
  updateState((st) => audit(notifyMany({
    ...st,
    announcements: [{ id, title, body, author: me!.displayName, audienceLabel: gradeLabel(grades), createdAt: now, priority: input.priority === "high" ? "high" : "normal", gradeLevels: grades }, ...st.announcements],
  }, audienceUsers(st, grades), { title: `Announcement: ${title}`, body: body.slice(0, 200), category: "announcement", priority: input.priority === "high" ? "high" : "normal", href: "/athlete", sentBy: me!.displayName }), actorId, "announcement.publish", title, null, now));
  return { ok: true, id };
}

function deleteAnnouncementImpl(actorId: string, id: string): Result {
  const s = getState();
  if (!can(user(s, actorId), "program.publish")) return DENIED;
  updateState((st) => ({ ...st, announcements: st.announcements.filter((a) => a.id !== id) }));
  return { ok: true };
}

export interface NotificationInput { title: string; body: string; priority: "normal" | "high"; href?: string; gradeLevels: GradeLevel[] | null; athleteIds?: string[] | null }

function sendNotificationImpl(actorId: string, input: NotificationInput): { ok: true; count: number } | { ok: false; error: string } {
  const s = getState();
  const me = user(s, actorId);
  if (!can(me, "notification.send")) return DENIED;
  const title = clean(input.title, 120);
  if (!title) return { ok: false, error: "Add a title." };
  const ids = Array.isArray(input.athleteIds) && input.athleteIds.length ? input.athleteIds.filter((x) => typeof x === "string").slice(0, 500) : null;
  const recipients = audienceUsers(s, cleanGrades(input.gradeLevels), ids);
  if (!recipients.length) return { ok: false, error: "No athletes match that audience." };
  const href = typeof input.href === "string" && /^\/athlete(\/[a-z-]*)*(\?[a-z=&_-]*)?$/i.test(input.href) ? input.href : undefined;
  updateState((st) => audit(notifyMany(st, recipients, { title, body: cleanText(input.body, 600), category: "announcement", priority: input.priority === "high" ? "high" : "normal", href, sentBy: me!.displayName }), actorId, "notification.send", `${title} → ${recipients.length} athletes`));
  return { ok: true, count: recipients.length };
}

// ---------------------------------------------------------------------------
// College list
// ---------------------------------------------------------------------------

export interface CollegeInput { name: string; division: Division | null; conference?: string; city?: string; state?: string; website?: string; coaches?: StaffContact[]; source?: CollegeEntry["source"]; notes?: string }

const cleanStaff = (c: StaffContact): StaffContact => ({
  name: clean(c.name, 80), title: clean(c.title, 140),
  ...(c.email && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(c.email) ? { email: clean(c.email, 254).toLowerCase() } : {}),
  ...(c.phone ? { phone: clean(c.phone, 30) } : {}),
  ...(c.x && /^[A-Za-z0-9_]{1,15}$/.test(c.x) ? { x: c.x } : {}),
  ...(c.profileUrl ? { profileUrl: httpUrl(c.profileUrl) } : {}),
});

function addCollegeImpl(actorId: string, input: CollegeInput): { ok: true; id: string } | { ok: false; error: string } {
  const s = getState();
  if (!can(user(s, actorId), "program.publish")) return DENIED;
  const name = cleanSchoolName(clean(input.name, 120));
  if (!name) return { ok: false, error: "Add the school's name." };
  const key = (n: string) => n.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (s.colleges.some((c) => key(c.name) === key(name))) return { ok: false, error: `${name} is already on the list.` };
  const id = uid("col");
  const entry: CollegeEntry = {
    id, name, division: input.division ?? null, conference: clean(input.conference, 80), city: clean(input.city, 80), state: clean(input.state, 2).toUpperCase(),
    website: httpUrl(input.website), coaches: (input.coaches ?? []).slice(0, 60).map(cleanStaff).filter((c) => c.name),
    ...(input.source && /^https:\/\//.test(input.source.url) ? { source: { label: clean(input.source.label, 80), url: input.source.url.slice(0, 300), checkedOn: input.source.checkedOn } } : {}),
    notes: cleanText(input.notes, 1000), addedBy: actorId, addedAt: new Date().toISOString(),
  };
  updateState((st) => ({ ...st, colleges: [...st.colleges, entry].sort((a, b) => a.name.localeCompare(b.name)) }));
  return { ok: true, id };
}

function updateCollegeImpl(actorId: string, id: string, input: Partial<CollegeInput>): Result {
  const s = getState();
  if (!can(user(s, actorId), "program.publish")) return DENIED;
  if (!s.colleges.some((c) => c.id === id)) return { ok: false, error: "School not found." };
  updateState((st) => ({
    ...st,
    colleges: st.colleges.map((c) => c.id !== id ? c : {
      ...c,
      ...(input.notes !== undefined ? { notes: cleanText(input.notes, 1000) } : {}),
      ...(input.division !== undefined ? { division: input.division } : {}),
      ...(input.coaches ? { coaches: input.coaches.slice(0, 60).map(cleanStaff).filter((x) => x.name) } : {}),
      ...(input.source && /^https:\/\//.test(input.source.url) ? { source: input.source } : {}),
    }),
  }));
  return { ok: true };
}

function removeCollegeImpl(actorId: string, id: string): Result {
  const s = getState();
  if (!can(user(s, actorId), "program.publish")) return DENIED;
  updateState((st) => ({ ...st, colleges: st.colleges.filter((c) => c.id !== id) }));
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Resources
// ---------------------------------------------------------------------------

const CATEGORIES: ResourceCategory[] = ["Eligibility", "Recruiting", "Academics", "Camps", "Film", "Paying for college", "Other"];

function addResourceImpl(actorId: string, input: { title: string; url: string; description: string; category: ResourceCategory }): { ok: true; id: string } | { ok: false; error: string } {
  const s = getState();
  if (!can(user(s, actorId), "program.publish")) return DENIED;
  const title = clean(input.title, 120);
  const url = httpUrl(input.url);
  if (!title) return { ok: false, error: "Add a title." };
  if (!url) return { ok: false, error: "Add a working link (https://…)." };
  const id = uid("res");
  const r: Resource = { id, title, url, description: cleanText(input.description, 500), category: CATEGORIES.includes(input.category) ? input.category : "Other", addedBy: actorId, addedAt: new Date().toISOString() };
  updateState((st) => ({ ...st, resources: [r, ...st.resources] }));
  return { ok: true, id };
}

function removeResourceImpl(actorId: string, id: string): Result {
  const s = getState();
  if (!can(user(s, actorId), "program.publish")) return DENIED;
  updateState((st) => ({ ...st, resources: st.resources.filter((r) => r.id !== id) }));
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Camps
// ---------------------------------------------------------------------------

export interface CampInput { name: string; host: string; division: Division; city: string; state: string; startsOn: string; registrationDeadline: string; cost: number; positions: string; url: string; notes: string; gradeLevels: GradeLevel[] | null; notify?: boolean }

function campFrom(input: CampInput): { ok: true; value: Omit<Camp, "id" | "isSample"> } | { ok: false; error: string } {
  const name = clean(input.name, 120);
  if (!name) return { ok: false, error: "Add the camp's name." };
  if (!isDate(input.startsOn)) return { ok: false, error: "Pick the camp date." };
  const deadline = isDate(input.registrationDeadline) ? input.registrationDeadline : input.startsOn;
  const cost = Number(input.cost);
  return {
    ok: true,
    value: {
      name, host: clean(input.host, 120), division: input.division, city: clean(input.city, 80), state: clean(input.state, 2).toUpperCase(),
      startsOn: input.startsOn, registrationDeadline: deadline, cost: Number.isFinite(cost) && cost >= 0 ? Math.round(cost) : 0,
      positions: clean(input.positions, 120), url: httpUrl(input.url), notes: cleanText(input.notes, 1000), gradeLevels: cleanGrades(input.gradeLevels),
    },
  };
}

function addCampImpl(actorId: string, input: CampInput): { ok: true; id: string } | { ok: false; error: string } {
  const s = getState();
  const me = user(s, actorId);
  if (!can(me, "program.publish")) return DENIED;
  const v = campFrom(input);
  if (!v.ok) return v;
  const id = uid("camp");
  const camp: Camp = { id, ...v.value, isSample: false, addedBy: actorId };
  updateState((st) => {
    const next = { ...st, camps: [...st.camps, camp].sort((a, b) => a.startsOn.localeCompare(b.startsOn)) };
    return input.notify
      ? notifyMany(next, audienceUsers(st, camp.gradeLevels ?? null), { title: `Camp: ${camp.name}`, body: `${camp.host ? `${camp.host} · ` : ""}Sign up by ${camp.registrationDeadline}. ${camp.cost ? `$${camp.cost}, paid to the camp.` : "Free."}`, category: "camp", priority: "normal", href: "/athlete/camps", sentBy: me!.displayName })
      : next;
  });
  return { ok: true, id };
}

function updateCampImpl(actorId: string, id: string, input: CampInput): Result {
  const s = getState();
  if (!can(user(s, actorId), "program.publish")) return DENIED;
  const v = campFrom(input);
  if (!v.ok) return v;
  updateState((st) => ({ ...st, camps: st.camps.map((c) => (c.id === id ? { ...c, ...v.value } : c)) }));
  return { ok: true };
}

function removeCampImpl(actorId: string, id: string): Result {
  const s = getState();
  if (!can(user(s, actorId), "program.publish")) return DENIED;
  updateState((st) => ({ ...st, camps: st.camps.filter((c) => c.id !== id), campRsvps: st.campRsvps.filter((r) => r.campId !== id) }));
  return { ok: true };
}

function setCampRsvpImpl(actorId: string, athleteId: string, campId: string, status: CampRsvp["status"] | null): Result {
  const s = getState();
  const a = s.athletes.find((x) => x.id === athleteId);
  if (!a || !can(user(s, actorId), "athlete.update", a)) return DENIED;
  if (!s.camps.some((c) => c.id === campId)) return { ok: false, error: "Camp not found." };
  const id = `${campId}__${athleteId}`;
  updateState((st) => ({
    ...st,
    campRsvps: status
      ? [...st.campRsvps.filter((r) => r.id !== id), { id, campId, athleteId, status, updatedAt: new Date().toISOString() }]
      : st.campRsvps.filter((r) => r.id !== id),
  }));
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Film reviews
// ---------------------------------------------------------------------------

function requestFilmReviewImpl(actorId: string, athleteId: string, input: { filmUrl: string; note: string }): { ok: true; id: string } | { ok: false; error: string } {
  const s = getState();
  const a = s.athletes.find((x) => x.id === athleteId);
  if (!a || !can(user(s, actorId), "athlete.update", a)) return DENIED;
  const filmUrl = httpUrl(input.filmUrl);
  if (!filmUrl || new URL(filmUrl).pathname.length <= 1) return { ok: false, error: "Paste the link to your film (not just the website's homepage)." };
  if (s.filmReviews.some((r) => r.athleteId === athleteId && r.status === "pending")) return { ok: false, error: "You already have film waiting for review." };
  const id = uid("fr");
  const now = new Date().toISOString();
  const review: FilmReview = { id, athleteId, filmUrl, note: cleanText(input.note, 600), status: "pending", requestedAt: now };
  const name = `${a.basic.firstName} ${a.basic.lastName}`.trim();
  updateState((st) => notifyMany({ ...st, filmReviews: [review, ...st.filmReviews] }, coordinators(st), {
    title: `Film to review: ${name}`, body: review.note || "New highlight film.", category: "assignment", priority: "normal", href: "/coordinator/highlights",
  }));
  return { ok: true, id };
}

function cancelFilmReviewImpl(actorId: string, reviewId: string): Result {
  const s = getState();
  const r = s.filmReviews.find((x) => x.id === reviewId);
  const a = r ? s.athletes.find((x) => x.id === r.athleteId) : null;
  if (!r || !a || !can(user(s, actorId), "athlete.update", a)) return DENIED;
  if (r.status !== "pending") return { ok: false, error: "That review is already done." };
  updateState((st) => ({ ...st, filmReviews: st.filmReviews.filter((x) => x.id !== reviewId) }));
  return { ok: true };
}

function reviewFilmImpl(actorId: string, reviewId: string, input: { working: string; fixNext: string; ready: "ready" | "not_yet" }): Result {
  const s = getState();
  const me = user(s, actorId);
  if (!can(me, "program.publish")) return DENIED;
  const r = s.filmReviews.find((x) => x.id === reviewId);
  if (!r) return { ok: false, error: "Review not found." };
  const working = cleanText(input.working, 1500);
  const fixNext = cleanText(input.fixNext, 1500);
  if (!working && !fixNext) return { ok: false, error: "Write at least one note." };
  const a = s.athletes.find((x) => x.id === r.athleteId);
  const athleteUser = a ? s.users.find((u) => u.id === a.userId) : undefined;
  const now = new Date().toISOString();
  updateState((st) => notifyMany({
    ...st,
    filmReviews: st.filmReviews.map((x) => (x.id === reviewId ? { ...x, status: "reviewed" as const, working, fixNext, ready: input.ready === "ready" ? "ready" as const : "not_yet" as const, reviewedAt: now, reviewedBy: me!.displayName } : x)),
  }, athleteUser ? [athleteUser] : [], {
    title: input.ready === "ready" ? "Your film is ready to send to coaches" : "Coach reviewed your film", body: (fixNext || working).slice(0, 200), category: "assignment", priority: "normal", href: "/athlete/highlights", sentBy: me!.displayName,
  }));
  return { ok: true };
}

// --- Exports (each syncs to the server in live mode) ---------------------------------------
export const addAthlete = liveAction("addAthlete", addAthleteImpl);
export const removeAthlete = liveAction("removeAthlete", removeAthleteImpl);
export const removeCoach = liveAction("removeCoach", removeCoachImpl);
export const createAssignment = liveAction("createAssignment", createAssignmentImpl);
export const updateAssignment = liveAction("updateAssignment", updateAssignmentImpl);
export const deleteAssignment = liveAction("deleteAssignment", deleteAssignmentImpl);
export const publishAnnouncement = liveAction("publishAnnouncement", publishAnnouncementImpl);
export const deleteAnnouncement = liveAction("deleteAnnouncement", deleteAnnouncementImpl);
export const sendNotification = liveAction("sendNotification", sendNotificationImpl);
export const addCollege = liveAction("addCollege", addCollegeImpl);
export const updateCollege = liveAction("updateCollege", updateCollegeImpl);
export const removeCollege = liveAction("removeCollege", removeCollegeImpl);
export const addResource = liveAction("addResource", addResourceImpl);
export const removeResource = liveAction("removeResource", removeResourceImpl);
export const addCamp = liveAction("addCamp", addCampImpl);
export const updateCamp = liveAction("updateCamp", updateCampImpl);
export const removeCamp = liveAction("removeCamp", removeCampImpl);
// ---------------------------------------------------------------------------
// Coach emails to colleges (recommendations and the prospect list)
// ---------------------------------------------------------------------------

export interface CollegeOutreachInput {
  kind: "recommend" | "prospects";
  athleteIds: string[];
  recipients: { school: string; coachName: string; email: string }[];
  subject: string;
}

/** Log what the coach sent (from their own email) and tell each player who it went to. */
function logCollegeOutreachImpl(actorId: string, input: CollegeOutreachInput): { ok: true; id: string } | { ok: false; error: string } {
  const s = getState();
  const me = user(s, actorId);
  if (!can(me, "program.publish")) return DENIED;
  const ids = [...new Set(Array.isArray(input.athleteIds) ? input.athleteIds : [])].filter((id) => s.athletes.some((a) => a.id === id)).slice(0, 300);
  if (!ids.length) return { ok: false, error: "Pick at least one player." };
  const recipients = (Array.isArray(input.recipients) ? input.recipients : []).slice(0, 500)
    .map((r) => ({ school: clean(r?.school, 120), coachName: clean(r?.coachName, 80), email: clean(r?.email, 254).toLowerCase() }))
    .filter((r) => r.school);
  if (!recipients.length) return { ok: false, error: "Pick at least one college." };
  const kind = input.kind === "recommend" ? "recommend" : "prospects";
  const id = uid("co");
  const now = new Date().toISOString();
  const schools = [...new Set(recipients.map((r) => r.school))];
  const n = schools.length;
  const where = n === 1 ? schools[0]! : `${n} colleges`;
  const list = schools.slice(0, 4).join(", ") + (n > 4 ? ` and ${n - 4} more` : "");
  const record: CollegeOutreach = { id, kind, athleteIds: ids, recipients, subject: clean(input.subject, 200), sentAt: now, sentBy: me!.displayName };
  updateState((st) => audit(notifyMany(
    { ...st, collegeOutreach: [record, ...st.collegeOutreach] },
    audienceUsers(st, null, ids),
    {
      title: kind === "recommend" ? `Coach recommended you to ${where}` : `Coach sent your profile to ${where}`,
      body: `${list}. Keep your film and stats current, and write back fast when a coach reaches out.`,
      category: "announcement", priority: "high", href: "/athlete/tracker", sentBy: me!.displayName,
    },
  ), actorId, "college.outreach", `${kind === "recommend" ? "Recommendation" : "Prospect list"} → ${n} college${n === 1 ? "" : "s"} (${ids.length} player${ids.length === 1 ? "" : "s"})`));
  return { ok: true, id };
}

export const setCampRsvp = liveAction("setCampRsvp", setCampRsvpImpl);
export const logCollegeOutreach = liveAction("logCollegeOutreach", logCollegeOutreachImpl);
export const requestFilmReview = liveAction("requestFilmReview", requestFilmReviewImpl);
export const cancelFilmReview = liveAction("cancelFilmReview", cancelFilmReviewImpl);
export const reviewFilm = liveAction("reviewFilm", reviewFilmImpl);
