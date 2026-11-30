import { positionGroupOf } from "./domain";
import type { PositionGroup } from "./types";

/**
 * Position-specific season stats. Athletes fill in a few boxes; the app
 * builds a clean one-line summary used on their player card and in emails.
 */
export interface StatField {
  key: string;
  label: string;
  /** Abbreviation used in the summary line. */
  short: string;
  max: number;
  decimals?: number;
}

const F = (key: string, label: string, short: string, max = 5000, decimals?: number): StatField => ({ key, label, short, max, decimals });

export const STAT_FIELDS: Record<PositionGroup, StatField[]> = {
  QB: [F("comp", "Completions", "comp", 600), F("att", "Attempts", "att", 900), F("passYds", "Passing yards", "pass yds", 7000), F("passTd", "Passing TDs", "TD", 100), F("int", "Interceptions", "INT", 60), F("rushYds", "Rushing yards", "rush yds", 4000), F("rushTd", "Rushing TDs", "rush TD", 60)],
  RB: [F("carries", "Carries", "car", 600), F("rushYds", "Rushing yards", "yds", 5000), F("rushTd", "Rushing TDs", "TD", 80), F("rec", "Catches", "rec", 200), F("recYds", "Receiving yards", "rec yds", 3000)],
  WR: [F("rec", "Catches", "rec", 250), F("recYds", "Receiving yards", "yds", 4000), F("recTd", "Touchdowns", "TD", 60), F("long", "Longest catch", "long", 99)],
  TE: [F("rec", "Catches", "rec", 200), F("recYds", "Receiving yards", "yds", 3000), F("recTd", "Touchdowns", "TD", 50), F("pancakes", "Pancake blocks", "pancakes", 200)],
  OL: [F("starts", "Starts", "starts", 16), F("pancakes", "Pancake blocks", "pancakes", 300), F("sacksAllowed", "Sacks allowed", "sacks allowed", 50)],
  DL: [F("tackles", "Tackles", "tkl", 250), F("tfl", "Tackles for loss", "TFL", 80), F("sacks", "Sacks", "sacks", 50, 1), F("hurries", "QB hurries", "hurries", 100), F("ff", "Forced fumbles", "FF", 20)],
  LB: [F("tackles", "Tackles", "tkl", 300), F("tfl", "Tackles for loss", "TFL", 80), F("sacks", "Sacks", "sacks", 50, 1), F("int", "Interceptions", "INT", 20), F("ff", "Forced fumbles", "FF", 20)],
  CB: [F("tackles", "Tackles", "tkl", 200), F("int", "Interceptions", "INT", 30), F("pbu", "Pass breakups", "PBU", 60), F("defTd", "Defensive TDs", "TD", 20)],
  S: [F("tackles", "Tackles", "tkl", 250), F("int", "Interceptions", "INT", 30), F("pbu", "Pass breakups", "PBU", 60), F("ff", "Forced fumbles", "FF", 20)],
  SPEC: [F("fgMade", "Field goals made", "FG", 60), F("fgAtt", "Field goals tried", "att", 80), F("fgLong", "Longest field goal", "long", 70), F("patMade", "Extra points made", "PAT", 120), F("puntAvg", "Punt average", "punt avg", 70, 1)],
  ATH: [F("rushYds", "Rushing yards", "rush yds", 5000), F("recYds", "Receiving yards", "rec yds", 4000), F("totalTd", "Total TDs", "TD", 100), F("tackles", "Tackles", "tkl", 300), F("int", "Interceptions", "INT", 30)],
};

export function statGroupFor(position: string): PositionGroup {
  return positionGroupOf(position) ?? "ATH";
}

/** The current football season (the fall season runs Aug–Jan). */
export function currentSeason(today: string): number {
  const [y, m] = today.split("-").map(Number);
  return m! >= 8 ? y! : y! - 1;
}

const n = (v: number, decimals = 0) => v.toLocaleString("en-US", { maximumFractionDigits: decimals });

/** "2026: 41 rec · 688 yds · 16.8 avg · 7 TD" */
export function statLine(group: PositionGroup, season: number, values: Record<string, number>): string {
  const parts: string[] = [];
  const v = (k: string) => values[k];
  if (group === "QB" && v("comp") !== undefined && v("att") !== undefined) {
    parts.push(`${n(v("comp")!)}/${n(v("att")!)}`);
    if (v("att")! > 0) parts.push(`${Math.round((v("comp")! / v("att")!) * 100)}%`);
  }
  for (const f of STAT_FIELDS[group]) {
    if (group === "QB" && (f.key === "comp" || f.key === "att")) continue;
    const val = v(f.key);
    if (val === undefined) continue;
    parts.push(`${n(val, f.decimals)} ${f.short}`);
    if ((group === "WR" || group === "TE") && f.key === "recYds" && v("rec")) parts.push(`${(v("recYds")! / v("rec")!).toFixed(1)} avg`);
    if (group === "RB" && f.key === "rushYds" && v("carries")) parts.push(`${(v("rushYds")! / v("carries")!).toFixed(1)} ypc`);
  }
  return parts.length ? `${season}: ${parts.join(" · ")}` : "";
}

export type StatsResult = { ok: true; values: Record<string, number> } | { ok: false; errors: Record<string, string> };

/** Validate the boxes (blank boxes are skipped). */
export function parseStats(group: PositionGroup, form: Record<string, string>): StatsResult {
  const values: Record<string, number> = {};
  const errors: Record<string, string> = {};
  for (const f of STAT_FIELDS[group]) {
    const raw = (form[f.key] ?? "").trim().replace(/,/g, "");
    if (!raw) continue;
    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0) errors[f.key] = "Numbers only.";
    else if (num > f.max) errors[f.key] = `That's more than ${f.max}.`;
    else if (!f.decimals && !Number.isInteger(num)) errors[f.key] = "Whole numbers only.";
    else values[f.key] = f.decimals ? Number(num.toFixed(f.decimals)) : num;
  }
  if (group === "QB" && values.comp !== undefined && values.att !== undefined && values.comp > values.att) errors.comp = "More completions than attempts.";
  if (group === "SPEC" && values.fgMade !== undefined && values.fgAtt !== undefined && values.fgMade > values.fgAtt) errors.fgMade = "More made than tried.";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, values };
}

/** Up to three headline numbers for the player card. */
export function headlineStats(group: PositionGroup, values: Record<string, number>): { label: string; value: string }[] {
  return STAT_FIELDS[group]
    .filter((f) => values[f.key] !== undefined && f.key !== "att" && f.key !== "fgAtt")
    .slice(0, 3)
    .map((f) => ({ label: f.short.toUpperCase(), value: n(values[f.key]!, f.decimals) }));
}

/** How each stat reads in a sentence. */
const NOUN: Record<string, [singular: string, plural: string]> = {
  carries: ["carry", "carries"], rushYds: ["rushing yard", "rushing yards"], rushTd: ["rushing touchdown", "rushing touchdowns"],
  rec: ["catch", "catches"], recYds: ["receiving yard", "receiving yards"], recTd: ["touchdown", "touchdowns"],
  pancakes: ["pancake block", "pancake blocks"], starts: ["start", "starts"], sacksAllowed: ["sack allowed", "sacks allowed"],
  tackles: ["tackle", "tackles"], tfl: ["tackle for loss", "tackles for loss"], sacks: ["sack", "sacks"], hurries: ["quarterback hurry", "quarterback hurries"],
  ff: ["forced fumble", "forced fumbles"], int: ["interception", "interceptions"], pbu: ["pass breakup", "pass breakups"], defTd: ["defensive touchdown", "defensive touchdowns"],
  patMade: ["extra point", "extra points"], totalTd: ["total touchdown", "total touchdowns"],
};

const list = (parts: string[]) => (parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);

/**
 * Season stats as words for an email: "41 catches for 688 yards and 7 touchdowns",
 * "142 of 231 passes (61%) for 2,104 yards and 21 touchdowns". Empty if none.
 */
export function statsProse(group: PositionGroup, values: Record<string, number>): string {
  const v = (k: string) => values[k];
  const has = (k: string) => v(k) !== undefined;
  const count = (k: string) => `${n(v(k)!, k === "sacks" ? 1 : 0)} ${NOUN[k]![v(k) === 1 ? 0 : 1]}`;
  if (group === "QB") {
    const yards = [has("passYds") ? `${n(v("passYds")!)} yards` : "", has("passTd") ? `${n(v("passTd")!)} touchdown${v("passTd") === 1 ? "" : "s"}` : ""].filter(Boolean);
    const passing = has("comp") && has("att")
      ? `completed ${n(v("comp")!)} of ${n(v("att")!)} passes${v("att")! > 0 ? ` (${Math.round((v("comp")! / v("att")!) * 100)}%)` : ""}${yards.length ? ` for ${list(yards)}` : ""}`
      : yards.length ? `threw for ${list(yards)}` : "";
    const picks = has("int") ? ` with ${n(v("int")!)} interception${v("int") === 1 ? "" : "s"}` : "";
    const rush = [has("rushYds") ? `${n(v("rushYds")!)} yards` : "", has("rushTd") ? `${n(v("rushTd")!)} touchdown${v("rushTd") === 1 ? "" : "s"}` : ""].filter(Boolean);
    return [passing ? passing + picks : "", rush.length ? `ran for ${list(rush)}` : ""].filter(Boolean).join(", and ");
  }
  if (group === "SPEC") {
    return list([
      has("fgMade") ? (has("fgAtt") ? `made ${n(v("fgMade")!)} of ${n(v("fgAtt")!)} field goals` : `made ${n(v("fgMade")!)} field goals`) : "",
      has("fgLong") ? `hit a long of ${n(v("fgLong")!)} yards` : "",
      has("patMade") ? `made ${count("patMade")}` : "",
      has("puntAvg") ? `averaged ${n(v("puntAvg")!, 1)} yards per punt` : "",
    ].filter(Boolean));
  }
  if ((group === "WR" || group === "TE" || group === "RB") && (has("rec") || has("carries"))) {
    const td = (k: string) => `${n(v(k)!)} touchdown${v(k) === 1 ? "" : "s"}`;
    const run = has("carries") ? `${count("carries")}${has("rushYds") ? ` for ${n(v("rushYds")!)} yards` : ""}${has("rushTd") ? ` and ${td("rushTd")}` : ""}` : "";
    const catches = has("rec") ? `${count("rec")}${has("recYds") ? ` for ${n(v("recYds")!)} yards` : ""}${group !== "RB" && has("recTd") ? ` and ${td("recTd")}` : ""}` : "";
    const extras = [group === "WR" && has("long") ? `a long of ${n(v("long")!)}` : "", has("pancakes") ? count("pancakes") : ""].filter(Boolean);
    return [run, catches].filter(Boolean).join(", plus ") + (extras.length ? `, with ${list(extras)}` : "");
  }
  return list(STAT_FIELDS[group].filter((f) => has(f.key) && NOUN[f.key]).map((f) => count(f.key)));
}
