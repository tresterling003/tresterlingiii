/* Live score: the rules for each sport (score buttons and periods), shared by the admin and the TV. */
import type { LiveScore, ScoreSport } from './types';

export interface PointButton {
  points: number;
  label?: string;
}

export interface SportRules {
  label: string;
  points: PointButton[];
  /** Quick picks for the period / quarter / set. */
  periods: string[];
  /** Baseball and softball: pick top or bottom, then the inning. */
  innings?: boolean;
}

const QUARTERS = ['1st Q', '2nd Q', 'Half', '3rd Q', '4th Q', 'OT', 'Final'];

export const SPORT_RULES: Record<ScoreSport, SportRules> = {
  basketball: { label: 'Basketball', points: [{ points: 1, label: 'Free throw' }, { points: 2 }, { points: 3 }], periods: QUARTERS },
  football: {
    label: 'Football',
    points: [
      { points: 6, label: 'Touchdown' },
      { points: 3, label: 'Field goal' },
      { points: 2, label: '2 pt · Safety' },
      { points: 1, label: 'Extra point' },
    ],
    periods: QUARTERS,
  },
  volleyball: { label: 'Volleyball', points: [{ points: 1 }], periods: ['Set 1', 'Set 2', 'Set 3', 'Set 4', 'Set 5', 'Final'] },
  soccer: { label: 'Soccer', points: [{ points: 1, label: 'Goal' }], periods: ['1st Half', 'Halftime', '2nd Half', 'OT', 'PKs', 'Final'] },
  baseball: { label: 'Baseball', points: [{ points: 1, label: 'Run' }], periods: ['Final'], innings: true },
  softball: { label: 'Softball', points: [{ points: 1, label: 'Run' }], periods: ['Final'], innings: true },
  other: { label: 'Other', points: [{ points: 1 }, { points: 2 }, { points: 3 }], periods: ['1st', '2nd', 'Half', '3rd', '4th', 'OT', 'Final'] },
};

export const SPORTS = Object.keys(SPORT_RULES) as ScoreSport[];

export const MAX_TEAM_NAME = 24;
export const MAX_PERIOD = 20;
export const MAX_SCORE_NOTE = 60;

/** TVs stop showing a score nobody has touched for this long (someone forgot to turn it off). */
export const SCORE_STALE_MS = 4 * 60 * 60_000;

export function isScoreStale(score: Pick<LiveScore, 'updated_at'>, now: number): boolean {
  const at = Date.parse(score.updated_at);
  return Number.isFinite(at) && now - at > SCORE_STALE_MS;
}

export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

export type InningHalf = 'Top' | 'Bot';

export function inningLabel(half: InningHalf, inning: number): string {
  return `${half} ${ordinal(inning)}`;
}

/** "Top 3rd" -> { half: 'Top', inning: 3 }; anything else -> null. */
export function parseInning(period: string): { half: InningHalf; inning: number } | null {
  const m = /^(Top|Bot)\s+(\d{1,2})(?:st|nd|rd|th)$/.exec(period.trim());
  return m ? { half: m[1] as InningHalf, inning: Number(m[2]) } : null;
}

/** Who is ahead: 'home', 'away' or null for a tie. */
export function leader(score: Pick<LiveScore, 'home_score' | 'away_score'>): 'home' | 'away' | null {
  if (score.home_score === score.away_score) return null;
  return score.home_score > score.away_score ? 'home' : 'away';
}
