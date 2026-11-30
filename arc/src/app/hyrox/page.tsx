import { appCtx } from "@/lib/context";
import { db } from "@/lib/db";
import { Screen, Section, TopBar } from "@/components/ui";
import { fmtTime, loadHistory } from "@/lib/history";
import { diffDays, fmtDate } from "@/lib/dates";
import { SavedChecklist } from "@/components/Checklist";

export const dynamic = "force-dynamic";

// Race standard distances / reps (Open men) and provisional targets for a top-10 age-group race (~1:03).
const STATIONS = [
  { id: "skierg", name: "SkiErg 1,000 m", race: 1000, unit: "m", target: 230, fallback: 270 },
  { id: "sled-push", name: "Sled Push 50 m", race: 50, unit: "m", target: 150, fallback: 210 },
  { id: "sled-pull", name: "Sled Pull 50 m", race: 50, unit: "m", target: 195, fallback: 270 },
  { id: "burpee-broad-jump", name: "Burpee Broad Jumps 80 m", race: 80, unit: "m", target: 180, fallback: 300 },
  { id: "row", name: "Row 1,000 m", race: 1000, unit: "m", target: 230, fallback: 270 },
  { id: "farmers-carry", name: "Farmer's Carry 200 m", race: 200, unit: "m", target: 75, fallback: 105 },
  { id: "sandbag-lunge", name: "Sandbag Lunges 100 m", race: 100, unit: "m", target: 180, fallback: 300 },
  { id: "wall-ball", name: "Wall Balls × 100", race: 100, unit: "reps", target: 240, fallback: 390 },
];
const RUN_TARGET_KM = 255; // 4:15 /km
const ROX_TARGET = 240;

const CHECKLIST = [
  { id: "race_pick", label: "Pick the race (by Mar 1) and register" },
  { id: "race_hotel", label: "Travel and hotel booked" },
  { id: "rules", label: "Read the current HYROX rulebook and station standards" },
  { id: "shoes", label: "Race shoes picked and broken in (grip on carpet matters)" },
  { id: "kit", label: "Race kit tested in a full simulation" },
  { id: "fuel", label: "Race-morning breakfast tested before a simulation" },
  { id: "sim_half", label: "Half simulation done" },
  { id: "sim_full", label: "Full simulation done" },
  { id: "pacing", label: "Pacing plan written (run splits per km)" },
  { id: "taper", label: "Taper weeks planned around football" },
  { id: "wave", label: "Start wave and check-in time confirmed" },
  { id: "bag", label: "Race bag: shoes, gloves (sled pull), gel, water, ID, wristband" },
];

export default async function Hyrox() {
  const c = await appCtx();
  const s = c.user.settings;
  const h = await loadHistory(c.user.id, s);
  const f = c.user.profile.sex === "female" ? 1.12 : 1;
  const days = s.raceDate ? diffDays(s.raceDate, c.today) : null;
  const raw = (await db.one<{ settings: any }>("select settings from users where id = $1", [c.user.id]))?.settings ?? {};

  const runKm = h.mileS ? (h.mileS * 1.14) / 1.609 : null;
  const rows = STATIONS.map((st) => {
    const xs = h.sets.filter((x) => x.exercise_id === st.id && x.time_s);
    let best: number | null = null;
    let measured = false;
    for (const x of xs) {
      let est: number | null = null;
      if (st.unit === "reps" && x.reps) est = (x.time_s! / x.reps) * st.race * 1.15;
      else if (st.unit === "reps" && !x.reps) continue;
      else if (x.distance_m) est = (x.time_s! / x.distance_m) * st.race * (x.distance_m >= st.race ? 1 : 1.15);
      if (est && (best === null || est < best)) { best = est; measured = true; }
    }
    if (best === null && (st.id === "skierg" || st.id === "row") && h.split[st.id]) { best = h.split[st.id]! * 2 * 1.08; measured = true; }
    const est = best ?? st.fallback * f;
    return { ...st, target: st.target * f, est, measured, gap: est / (st.target * f) };
  });
  const stationsTotal = rows.reduce((a, r) => a + r.est, 0);
  const runsTotal = runKm ? runKm * 8 : null;
  const raceEst = runsTotal ? runsTotal + stationsTotal + ROX_TARGET * 1.5 : null;
  const targetTotal = RUN_TARGET_KM * f * 8 + STATIONS.reduce((a, r) => a + r.target * f, 0) + ROX_TARGET;
  const weakest = [...rows].sort((a, b) => b.gap - a.gap).slice(0, 2);

  const sims = await db.query<{ title: string; scheduled_date: string; duration_s: number | null }>(
    `select l.title, l.scheduled_date::text, l.duration_s from workout_logs l where l.user_id = $1 and l.status = 'completed' and (l.title ilike '%simulation%' or l.title ilike 'race%') order by l.completed_at desc`,
    [c.user.id],
  );
  const measuredCount = rows.filter((r) => r.measured).length;
  const readinessParts = [
    { label: "Run pace within 10% of target", ok: !!runKm && runKm <= RUN_TARGET_KM * f * 1.1 },
    { label: "All 8 stations tested", ok: measuredCount === 8 },
    { label: "No station more than 25% off target", ok: rows.every((r) => r.gap <= 1.25) },
    { label: "Half simulation completed", ok: sims.some((x) => /half/i.test(x.title)) },
    { label: "Full simulation completed", ok: sims.some((x) => /full/i.test(x.title)) },
    { label: "At your goal weight (±3 lb)", ok: false },
  ];
  const w = await db.one<{ v: number }>("select avg(value)::float8 as v from metrics where user_id = $1 and kind = 'weight' and day > current_date - 7", [c.user.id]);
  readinessParts[5].ok = !!w?.v && Math.abs(w.v - s.targets.weight) <= 3;
  const readyPct = Math.round((readinessParts.filter((p) => p.ok).length / readinessParts.length) * 100);

  return (
    <Screen>
      <TopBar title="HYROX" back="/more" />
      <div className="px-5">
        <div className="rounded-xl3 p-6 stripes" style={{ background: "linear-gradient(160deg,#D4FF3A,#D4FF3A99 50%,#141416)" }}>
          <div className="text-black/70 text-xs font-bold uppercase tracking-widest">{s.raceName || "HYROX"}</div>
          <div className="num text-black text-[110px] leading-none mt-2">{days !== null && days >= 0 ? days : "–"}</div>
          <div className="text-black font-bold">{s.raceDate ? `days · ${fmtDate(s.raceDate)}` : "No race date yet"}</div>
          <p className="text-black/70 text-xs mt-2">Set or change your race date in Settings.</p>
        </div>
      </div>

      <Section title="Race estimate">
        <div className="card p-5">
          <div className="flex items-end justify-between">
            <div><div className="eyebrow">Projected finish</div><div className="num text-6xl mt-1">{raceEst ? fmtTime(raceEst) : "–"}</div></div>
            <div className="text-right"><div className="eyebrow">Target</div><div className="num text-3xl mt-1">{fmtTime(targetTotal)}</div></div>
          </div>
          <p className="text-xs text-muted mt-3">Runs: 8 × {runKm ? fmtTime(runKm) : "?"} /km (your mile × 1.14 for fatigue{h.mileIsEstimate ? ", estimated mile" : ""}). Stations: your logged times scaled to race distance; untested stations use a typical first-timer time. Roxzone: ~{Math.round((ROX_TARGET * 1.5) / 60)} min. Targets are provisional until the half simulation.</p>
        </div>
      </Section>

      <Section title="Stations">
        <div className="card divide-y divide-line">
          <div className="grid grid-cols-[1fr_auto_auto] gap-3 px-4 py-2 text-[10px] text-faint font-bold uppercase tracking-wider"><span>Station</span><span className="w-14 text-right">You</span><span className="w-14 text-right">Target</span></div>
          <div className="grid grid-cols-[1fr_auto_auto] gap-3 px-4 py-3 items-center">
            <span className="font-semibold text-sm">Runs 8 × 1 km</span>
            <span className="w-14 text-right num text-xl">{runsTotal ? fmtTime(runsTotal) : "–"}</span>
            <span className="w-14 text-right num text-xl text-muted">{fmtTime(RUN_TARGET_KM * f * 8)}</span>
          </div>
          {rows.map((r) => (
            <div key={r.id} className="grid grid-cols-[1fr_auto_auto] gap-3 px-4 py-3 items-center">
              <span className="text-sm"><span className="font-semibold">{r.name}</span>{!r.measured && <span className="text-faint text-xs"> · not tested</span>}</span>
              <span className={`w-14 text-right num text-xl ${r.gap > 1.25 ? "text-warn" : r.gap <= 1 ? "text-good" : ""}`}>{fmtTime(r.est)}</span>
              <span className="w-14 text-right num text-xl text-muted">{fmtTime(r.target)}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Weaknesses">
        <div className="grid grid-cols-2 gap-2">
          {weakest.map((r) => (
            <div key={r.id} className="card p-4 border-l-4 border-l-warn">
              <div className="font-bold text-sm">{r.name}</div>
              <div className="text-xs text-muted mt-1">{Math.round((r.gap - 1) * 100)}% off target{r.measured ? "" : " (untested)"}</div>
            </div>
          ))}
        </div>
        {runKm && runKm > RUN_TARGET_KM * f * 1.1 && <p className="text-sm mt-3"><span className="font-semibold text-warn">Running</span> is still the biggest gap: {fmtTime(runKm - RUN_TARGET_KM * f)} /km off target pace.</p>}
      </Section>

      <Section title={`Readiness · ${readyPct}%`}>
        <div className="card p-4 space-y-2">
          {readinessParts.map((p) => (
            <div key={p.label} className="flex items-center gap-3 text-sm"><span className={p.ok ? "text-good" : "text-faint"}>{p.ok ? "●" : "○"}</span>{p.label}</div>
          ))}
        </div>
      </Section>

      <Section title="Simulations">
        <div className="card divide-y divide-line">
          {sims.map((x, i) => <div key={i} className="p-4 flex justify-between"><div><div className="font-semibold">{x.title}</div><div className="text-xs text-muted">{fmtDate(x.scheduled_date)}</div></div><div className="num text-2xl">{fmtTime(x.duration_s)}</div></div>)}
          {!sims.length && <div className="p-4 text-sm text-muted">First half simulation: Week 24 (May 15). First full: Week 29 (Jun 19).</div>}
        </div>
      </Section>

      <Section title="Race prep checklist">
        <SavedChecklist items={CHECKLIST} initial={raw.checklist ?? {}} />
      </Section>
    </Screen>
  );
}
