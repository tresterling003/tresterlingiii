import type { Athlete, DemoUser, Role } from "@/lib/types";

/**
 * Authorization policy.
 *
 * This single policy function is the application-side mirror of the
 * row-level security policies in db/migrations/0001_foundation.sql.
 *
 *   • In DEMO MODE it runs in the browser. That is a usability guard only —
 *     anyone can edit browser storage, so it is NOT security.
 *   • When authentication is connected, the same checks run on the server
 *     (route handlers / server actions) AND the database enforces RLS, so a
 *     hidden button or a hand-crafted request cannot bypass them.
 */
export type Action =
  | "console.athlete"
  | "console.coordinator"
  | "athlete.read"
  | "athlete.read_private"
  | "athlete.update"
  | "athlete.verify_measurement"
  | "athlete.manage_visibility"
  | "tracker.read"
  | "tracker.write"
  | "roster.read"
  | "announcement.publish"
  | "notification.send"
  | "program.settings"
  | "email.prepare"
  | "email.review"
  | "email.manage"
  | "roster.manage"
  | "program.publish";

export interface PolicyContext {
  /** Athletes assigned to an assistant coach (future feature). */
  coachAssignments?: string[];
  /** Athletes linked to a parent/guardian (future feature). */
  guardianLinks?: string[];
}

export function can(user: Pick<DemoUser, "id" | "role" | "athleteId"> | null, action: Action, athlete?: Pick<Athlete, "id" | "userId"> | null, ctx: PolicyContext = {}): boolean {
  if (!user) return false;
  const role: Role = user.role;
  const own = !!athlete && (athlete.userId === user.id || athlete.id === user.athleteId);
  const assigned = !!athlete && (ctx.coachAssignments ?? []).includes(athlete.id);
  const linked = !!athlete && (ctx.guardianLinks ?? []).includes(athlete.id);

  switch (action) {
    case "console.athlete":
      return role === "athlete";
    case "console.coordinator":
      return role === "coordinator";

    case "athlete.read":
    case "tracker.read":
      return own || role === "coordinator" || (role === "assistant_coach" && assigned) || (role === "parent" && linked);

    case "athlete.read_private":
      // Academic records: the athlete and the coordinator. Coaches and parents
      // get access only through a future, explicit consent workflow.
      return own || role === "coordinator";

    case "athlete.update":
    case "athlete.manage_visibility":
    case "tracker.write":
    case "email.prepare":
      // Athletes own their profile, visibility choices, and tracker.
      return own && role === "athlete";

    case "athlete.verify_measurement":
      return role === "coordinator";

    case "email.review":
    case "email.manage":
    case "roster.manage":
    case "program.publish":
    case "roster.read":
    case "announcement.publish":
    case "notification.send":
    case "program.settings":
      return role === "coordinator";
  }
}
