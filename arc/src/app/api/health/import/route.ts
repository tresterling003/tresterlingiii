import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hashToken } from "@/lib/auth";
import { todayIn } from "@/lib/dates";

/**
 * Apple Health import, called by an iOS Shortcut (Settings → Apple Health has the setup steps).
 * Auth: "Authorization: Bearer arc_…" token. Body: JSON. Values can be numbers, numeric strings,
 * or newline/comma separated lists (what Shortcuts produces from "Find Health Samples"):
 *   { "date": "2026-12-01", "steps": 8123, "restingHR": 58, "hrv": "41\n44", "sleepHours": 7.1,
 *     "sleepMinutes": 430, "activeEnergy": 612, "weight": 214.6, "vo2max": 44.1,
 *     "workouts": [{ "type": "Running", "start": "...", "durationMin": 32, "distanceMi": 3.1, "avgHR": 151, "kcal": 410 }] }
 */
function nums(v: unknown): number[] {
  if (v === null || v === undefined) return [];
  if (typeof v === "number") return isFinite(v) ? [v] : [];
  if (Array.isArray(v)) return v.flatMap(nums);
  if (typeof v === "string")
    return v
      .split(/\n|;|,\s+/) // list separators (not the comma inside "8,123")
      .map((x) => parseFloat(x.replace(/(\d),(?=\d{3}(\D|$))/g, "$1").replace(/[^\d.\-]/g, "")))
      .filter((x) => isFinite(x));
  return [];
}
const sum = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) : null);
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const last = (a: number[]) => (a.length ? a[a.length - 1] : null);

export async function POST(req: Request) {
  // Key in the Authorization header, or ?key= (used by the one-tap ARC Health Sync Shortcut).
  const auth = req.headers.get("authorization") ?? "";
  const token = (auth.replace(/^Bearer\s+/i, "").trim() || new URL(req.url).searchParams.get("key") || "").trim();
  if (!token.startsWith("arc_") || token.length > 100) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const t = await db.one<{ user_id: string }>("update api_tokens set last_used_at = now() where token_hash = $1 returning user_id", [hashToken(token)]);
  if (!t) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const user = await db.one<{ timezone: string }>("select timezone from users where id = $1", [t.user_id]);
  let b: any;
  try { b = await req.json(); } catch {
    // Shortcuts sometimes sends form data; accept that too.
    return NextResponse.json({ error: "invalid", message: "Send JSON (Request Body: JSON in the Shortcut)." }, { status: 400 });
  }
  const day = typeof b.date === "string" && /^\d{4}-\d{2}-\d{2}/.test(b.date) ? b.date.slice(0, 10) : todayIn(user?.timezone ?? "America/Chicago");
  const values: Record<string, number | null> = {
    steps: sum(nums(b.steps)),
    rhr: avg(nums(b.restingHR ?? b.restingHeartRate)),
    hrv: avg(nums(b.hrv)),
    sleep_h: b.sleepHours !== undefined ? sum(nums(b.sleepHours))
      : b.sleepMinutes !== undefined ? (sum(nums(b.sleepMinutes)) ?? 0) / 60
      : b.sleepSeconds !== undefined ? (sum(nums(b.sleepSeconds)) ?? 0) / 3600 : null,
    active_kcal: sum(nums(b.activeEnergy)),
    weight: last(nums(b.weight)),
    vo2max: last(nums(b.vo2max)),
  };
  const saved: string[] = [];
  for (const [kind, value] of Object.entries(values)) {
    if (value === null || !isFinite(value) || value < 0 || value > 100000) continue;
    await db.query(
      `insert into metrics (user_id, kind, value, day, source) values ($1,$2,$3,$4,'health')
       on conflict (user_id, kind, day, source) do update set value = excluded.value, created_at = now()`,
      [t.user_id, kind, Math.round(value * 100) / 100, day],
    );
    saved.push(kind);
  }
  let workouts = 0;
  if (Array.isArray(b.workouts)) {
    for (const w of b.workouts.slice(0, 20)) {
      const start = new Date(w.start ?? w.startDate ?? `${day}T12:00:00Z`);
      const dur = (nums(w.durationMin)[0] ?? (nums(w.durationS)[0] ?? 0) / 60) * 60;
      if (!isFinite(start.getTime()) || !dur) continue;
      const distM = nums(w.distanceMi)[0] ? nums(w.distanceMi)[0] * 1609.34 : nums(w.distanceKm)[0] ? nums(w.distanceKm)[0] * 1000 : nums(w.distanceM)[0] ?? null;
      const key = `${String(w.type ?? "workout").slice(0, 40)}:${start.toISOString()}`;
      await db.query(
        `insert into health_workouts (user_id, ext_key, activity, started_at, duration_s, distance_m, active_kcal, avg_hr)
         values ($1,$2,$3,$4,$5,$6,$7,$8) on conflict (user_id, ext_key) do update set duration_s = excluded.duration_s, distance_m = excluded.distance_m, active_kcal = excluded.active_kcal, avg_hr = excluded.avg_hr`,
        [t.user_id, key, String(w.type ?? "Workout").slice(0, 40), start.toISOString(), Math.round(dur), distM, nums(w.kcal)[0] ?? null, nums(w.avgHR)[0] ? Math.round(nums(w.avgHR)[0]) : null],
      );
      workouts++;
    }
  }
  return NextResponse.json({ ok: true, day, saved, workouts });
}
