import Link from "next/link";
import { Camera, ChevronRight } from "lucide-react";
import { appCtx } from "@/lib/context";
import { db } from "@/lib/db";
import { Screen, Section, TopBar } from "@/components/ui";
import { LineChart, Bars } from "@/components/Charts";
import { MetricLogger } from "@/components/MetricLogger";
import { e1rm, fmtTime } from "@/lib/history";
import { streak, weekSummary, xpFor, RANKS } from "@/lib/stats";
import { ACHIEVEMENTS } from "@/lib/achievements";
import { addDays, fmtDate, mondayOf } from "@/lib/dates";
import { EXERCISE_MAP } from "@/program/exercises";

export const dynamic = "force-dynamic";

export default async function Progress() {
  const c = await appCtx();
  const uid = c.user.id;
  const [metrics, lifts, trials, prs, ach, xp, month] = await Promise.all([
    db.query<{ kind: string; day: string; value: number }>(
      "select kind, day::text, avg(value)::float8 as value from metrics where user_id = $1 and day > current_date - 400 group by kind, day order by day",
      [uid],
    ),
    db.query<{ exercise_id: string; day: string; weight_lb: number; reps: number; rpe: number | null }>(
      `select exercise_id, created_at::date::text as day, weight_lb::float8, reps, rpe::float8 from set_logs
        where user_id = $1 and exercise_id in ('bench-press','back-squat','deadlift','weighted-pull-up') and weight_lb > 0 and reps > 0 order by created_at`,
      [uid],
    ),
    db.query<{ exercise_id: string; day: string; time_s: number; distance_m: number }>(
      `select exercise_id, created_at::date::text as day, time_s::float8, distance_m::float8 from set_logs
        where user_id = $1 and time_s > 0 and ((exercise_id in ('mile-time-trial','5k-time-trial')) or (exercise_id in ('skierg','row') and distance_m = 1000)) order by created_at`,
      [uid],
    ),
    db.query<{ exercise_id: string; day: string; weight_lb: number | null; reps: number | null; time_s: number | null; distance_m: number | null }>(
      "select exercise_id, created_at::date::text as day, weight_lb::float8, reps, time_s::float8, distance_m::float8 from set_logs where user_id = $1 and is_pr order by created_at desc limit 12",
      [uid],
    ),
    db.query<{ key: string; earned_at: string }>("select key, earned_at::date::text as earned_at from achievements where user_id = $1 order by earned_at desc", [uid]),
    xpFor(uid),
    db.one<{ this_m: number; last_m: number }>(
      `select count(*) filter (where completed_at >= date_trunc('month', now()))::int as this_m,
              count(*) filter (where completed_at >= date_trunc('month', now()) - interval '1 month' and completed_at < date_trunc('month', now()))::int as last_m
         from workout_logs where user_id = $1 and status = 'completed'`,
      [uid],
    ),
  ]);

  const series = (k: string) => metrics.filter((m) => m.kind === k).map((m) => ({ x: m.day, y: Number(m.value) }));
  const weight = series("weight");
  const avg7 = weight.map((p, i) => {
    const win = weight.filter((q) => q.x <= p.x && q.x > addDays(p.x, -7));
    return { x: p.x, y: win.reduce((a, b) => a + b.y, 0) / win.length };
  });
  const latest = (k: string) => { const s = series(k); return s.length ? s[s.length - 1].y : null; };
  const liftSeries = (id: string) => {
    const byDay = new Map<string, number>();
    for (const l of lifts.filter((x) => x.exercise_id === id)) byDay.set(l.day, Math.max(byDay.get(l.day) ?? 0, e1rm(l.weight_lb, l.reps, l.rpe)));
    return [...byDay.entries()].map(([x, y]) => ({ x, y }));
  };
  const trialSeries = (id: string) => trials.filter((t) => t.exercise_id === id).map((t) => ({ x: t.day, y: t.time_s, label: fmtTime(t.time_s) }));

  // Consistency: last 12 weeks.
  const thisMon = mondayOf(c.today);
  const weeks = Array.from({ length: 12 }, (_, i) => addDays(thisMon, -7 * (11 - i)));
  const consistency = weeks.map((m) => {
    const w = weekSummary(c.sched, c.today, c.logs, c.skips, m);
    return { x: fmtDate(m, false), y: w.done, target: w.planned, label: `${w.done}/${w.planned} sessions` };
  });
  const st = streak(c.sched, c.today, c.logs, c.skips);
  const target = c.user.settings.targets.weight;
  const lw = latest("weight");

  return (
    <Screen>
      <TopBar title="Progress" />

      <div id="rank" className="px-5">
        <div className="rounded-xl3 p-5 bg-surface border border-line flex items-center gap-4">
          <div className="w-20 h-20 rounded-2xl border-2 border-volt grid place-items-center num text-5xl text-volt">{xp.rank.letter}</div>
          <div className="flex-1">
            <div className="eyebrow">Rank</div>
            <div className="display text-3xl">{xp.rank.title}</div>
            <div className="h-1.5 bg-raised rounded-full mt-2 overflow-hidden"><div className="h-full bg-volt" style={{ width: `${xp.progress * 100}%` }} /></div>
            <div className="text-xs text-muted mt-1">{xp.xp.toLocaleString()} XP{xp.next ? ` · ${(xp.next.min - xp.xp).toLocaleString()} to ${xp.next.letter}-Rank` : " · max rank"}</div>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 mt-2">
          <div className="card p-3 text-center"><div className="num text-3xl">{st.current}</div><div className="eyebrow !text-[9px] mt-1">Streak</div></div>
          <div className="card p-3 text-center"><div className="num text-3xl">{st.best}</div><div className="eyebrow !text-[9px] mt-1">Best streak</div></div>
          <div className="card p-3 text-center"><div className="num text-3xl">{month?.this_m ?? 0}</div><div className="eyebrow !text-[9px] mt-1">This month{month?.last_m ? ` (last ${month.last_m})` : ""}</div></div>
        </div>
      </div>

      <Section title="Consistency · 12 weeks">
        <div className="card p-4">
          <Bars data={consistency} />
          <p className="text-xs text-muted mt-2">Bars: sessions done. Dashes: planned.</p>
        </div>
      </Section>

      <Section title="Body">
        <div className="card p-4">
          <div className="flex items-end justify-between">
            <div>
              <div className="eyebrow">Weight · 7-day average</div>
              <div className="num text-5xl mt-1">{avg7.length ? avg7[avg7.length - 1].y.toFixed(1) : "–"}<span className="text-lg ml-1">lb</span></div>
            </div>
            <div className="text-right text-sm text-muted">Target {target} lb{lw ? <div>{(lw - target).toFixed(1)} to go</div> : null}</div>
          </div>
          <div className="mt-3"><LineChart data={weight} smooth={avg7.length > 2 ? avg7 : undefined} kind="dec1" unit="lb" /></div>
          <div className="grid grid-cols-3 gap-2 mt-3 text-center">
            {[["waist", "Waist"], ["arm", "Arm"], ["chest", "Chest"]].map(([k, l]) => (
              <div key={k} className="rounded-2xl bg-raised py-2"><div className="num text-2xl">{latest(k)?.toFixed(1) ?? "–"}</div><div className="eyebrow !text-[9px]">{l} (in)</div></div>
            ))}
          </div>
        </div>
        <div className="mt-3"><MetricLogger today={c.today} /></div>
        <Link href="/progress/photos" className="card mt-3 p-4 flex items-center gap-3 pressable">
          <Camera className="text-volt" />
          <div className="flex-1"><div className="font-semibold">Progress photos</div><div className="text-xs text-muted">Stored on this phone only. Line them up any time.</div></div>
          <ChevronRight size={18} className="text-faint" />
        </Link>
      </Section>

      <Section title="Strength · estimated max">
        <div className="space-y-3">
          {["bench-press", "back-squat", "deadlift"].map((id) => {
            const s = liftSeries(id);
            return (
              <div key={id} className="card p-4">
                <div className="flex justify-between items-end"><div className="font-semibold">{EXERCISE_MAP.get(id)?.name}</div><div className="num text-3xl">{s.length ? Math.round(s[s.length - 1].y) : "–"}<span className="text-sm ml-1">lb</span></div></div>
                {s.length > 0 && <div className="mt-2"><LineChart data={s} height={110} unit="lb" /></div>}
              </div>
            );
          })}
        </div>
      </Section>

      <Section title="Engine · time trials (lower is faster)">
        <div className="space-y-3">
          {[["mile-time-trial", "Mile", "#3AA0FF"], ["skierg", "1 km SkiErg", "#35D07F"], ["row", "1 km Row", "#35D07F"], ["5k-time-trial", "5 km", "#3AA0FF"]].map(([id, label, color]) => {
            const s = trialSeries(id);
            if (!s.length && id === "5k-time-trial") return null;
            return (
              <div key={id} className="card p-4">
                <div className="flex justify-between items-end"><div className="font-semibold">{label}</div><div className="num text-3xl">{s.length ? fmtTime(Math.min(...s.map((x) => x.y))) : "–"}</div></div>
                <div className="text-xs text-muted">Best{s.length ? ` · latest ${s[s.length - 1].label}` : ": not tested yet"}</div>
                {s.length > 1 && <div className="mt-2"><LineChart data={s} height={110} color={color} invert kind="time" /></div>}
              </div>
            );
          })}
        </div>
      </Section>

      <Section title="Recovery · from Apple Health">
        <div className="space-y-3">
          {[["rhr", "Resting heart rate", "bpm", "#FF5A1F"], ["hrv", "HRV", "ms", "#35D07F"], ["sleep_h", "Sleep", "h", "#3AA0FF"], ["steps", "Steps", "", "#D4FF3A"], ["vo2max", "VO2 max (Apple estimate)", "", "#FFB020"]].map(([k, label, unit, color]) => {
            const s = series(k).slice(-60);
            return (
              <div key={k} className="card p-4">
                <div className="flex justify-between items-end"><div className="font-semibold">{label}</div><div className="num text-3xl">{s.length ? (k === "sleep_h" ? s[s.length - 1].y.toFixed(1) : Math.round(s[s.length - 1].y).toLocaleString()) : "–"}<span className="text-sm ml-1">{unit}</span></div></div>
                {s.length > 1 ? <div className="mt-2"><LineChart data={s} height={90} color={color} kind={k === "sleep_h" ? "dec1" : "int"} unit={unit} /></div> : <div className="text-xs text-muted mt-1">{s.length ? "" : "No data yet. Connect Apple Health in Settings."}</div>}
              </div>
            );
          })}
        </div>
      </Section>

      <Section title="Personal records">
        <div className="card divide-y divide-line">
          {prs.map((p, i) => {
            const ex = EXERCISE_MAP.get(p.exercise_id);
            const v = p.weight_lb && p.reps ? `${p.weight_lb} × ${p.reps}` : p.time_s ? `${fmtTime(p.time_s)}${p.distance_m ? ` · ${p.distance_m >= 1000 ? p.distance_m / 1000 + " km" : p.distance_m + " m"}` : ""}` : `${p.reps} reps`;
            return <div key={i} className="p-4 flex justify-between"><div><div className="font-semibold">{ex?.name}</div><div className="text-xs text-muted">{fmtDate(p.day)}</div></div><div className="num text-2xl">{v}</div></div>;
          })}
          {!prs.length && <div className="p-4 text-sm text-muted">PRs appear here as you beat your own numbers.</div>}
        </div>
      </Section>

      <Section title="Achievements">
        <div className="grid grid-cols-2 gap-2">
          {Object.entries(ACHIEVEMENTS).map(([k, a]) => {
            const got = ach.find((x) => x.key === k);
            return (
              <div key={k} className={`card p-3 ${got ? "border-volt/50" : "opacity-40"}`}>
                <div className="font-bold text-sm">{a.title}</div>
                <div className="text-xs text-muted">{a.detail}</div>
                {got && <div className="text-[10px] text-volt mt-1">{fmtDate(got.earned_at)}</div>}
              </div>
            );
          })}
        </div>
        <p className="text-xs text-faint mt-3">Ranks: {RANKS.map((r) => `${r.letter} ${r.title}`).join(" → ")}. XP: workout 100, 10-min minimum 40, PR 50, achievement 150.</p>
      </Section>
    </Screen>
  );
}
