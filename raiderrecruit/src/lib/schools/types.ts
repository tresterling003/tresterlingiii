import type { Division } from "@/lib/types";

/** Why a coach is a good person to contact for this athlete. */
export type CoachRole = "head" | "position" | "coordinator" | "recruiting";

/** A coach found on a school's official athletics site. Never guessed. */
export interface FoundCoach {
  name: string;
  title: string;
  /** Only present when the official page shows it. */
  email?: string;
  phone?: string;
  /** Coach bio page on the official site. */
  profileUrl?: string;
  /** X / Twitter handle if the official page links one, without "@". */
  x?: string;
  roles: CoachRole[];
}

export interface SchoolCandidate {
  /** Wikipedia article title, e.g. "Texas Tech Red Raiders football". */
  title: string;
  label: string;
}

export interface SchoolLookupResult {
  ok: true;
  query: string;
  school: {
    /** Short school name, e.g. "Texas Tech". */
    name: string;
    /** Program name, e.g. "Texas Tech Red Raiders football". */
    program: string;
    division: Division | null;
    conference: string;
    city: string;
    state: string;
    website: string;
  };
  coaches: FoundCoach[];
  /** Index into coaches of the best person for this athlete to email first. */
  bestIndex: number | null;
  /** Where every fact came from, so the athlete can check it. */
  sources: { label: string; url: string }[];
  /** Plain-language caveats, e.g. "No coach emails are listed on the site." */
  notes: string[];
  /** Other programs that matched the search. */
  candidates: SchoolCandidate[];
  checkedAt: string;
}

export interface SchoolLookupError {
  ok: false;
  error: string;
  candidates?: SchoolCandidate[];
}

export type SchoolLookupResponse = SchoolLookupResult | SchoolLookupError;
