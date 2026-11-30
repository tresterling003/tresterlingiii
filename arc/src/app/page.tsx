import Link from "next/link";
import { Check, ChevronRight } from "lucide-react";
import clsx from "clsx";
import { db } from "@/lib/db";
import { appCtx, coachCtx } from "@/lib/context";
import { Screen, Section, Ring, Stat, TYPE_COLOR, TYPE_LABEL } from "@/components/ui";
import { streak, weekSummary, readiness, xpFor } from "@/lib/stats";
import { dailyMessage, daySeed } from "@/lib/coach";
import { addDays, dayShort, diffDays, fmtDate, fmtClock, parseHHMM } from "@/lib/dates";
import { DailyGoals } from "@/components/DailyGoals";
import { CheckinCard } from "@/components/CheckinCard";
import { weekIndexFor } from "@/lib/program-store";

export const dynamic = "force-dynamic";

export default async function Today() {
  const c = await appCtx();
  const { user, today, program, sched } = c;
  const s = user.settings;

  if (!program) {
    return (
      <Screen>
        <div className="px-5 pt-10">
          <h1 className="display text-5xl">Let&apos;s pick your program</h1>
          <p className="text-muted mt-3">Pick a program and it&apos;s built around your answers.</p>
          <Link href="/onboarding/program" className="btn btn-primary mt-6 px-6 py-3">Pick my program</Link>
        </div>
      </Screen>
    );
  }

  const [cc, ready, xp, nut, ci, steps] = await Promise.all([
    coachCtx(c),
    readiness(user.id, today, s),
    xpFor(user.id),
    db.one<{ water_oz: number; protein_anchors: number; fruit: boolean }>("select water_oz, protein_anchors, fruit from nutrition_days where user_id = $1 and day = $2", [user.id, today]),
    db.one<{ sleep_h: number | null; soreness: number | null; energy: number | null; stress: number | null; pain: string | null }>("select sleep_h::float8 as sleep_h, soreness, energy, stress, pain from checkins where user_id = $1 and day = $2", [user.id, today]),
    db.one<{ value: number }>("select value::float8 as value from metrics where user_id = $1 and kind = 'steps' and day = $2 order by source limit 1", [user.id, today]),
  ]);

  const def = program.definition;
  const weekN = weekIndexFor(program, today);
  const notStarted = weekN === 0;
  const week = def.weeks.find((w) => w.n === (notStarted ? 1 : weekN));
  const phase = week ? def.phases.find((p) => p.key === week.phase) : null;
  const accent = phase?.color ?? "#3AA0FF";
  const w = weekSummary(sched, today, c.logs, c.skips);
  const st = streak(sched, today, c.logs, c.skips);
  const todays = sched.filter((x) => x.date === today);
  const main = todays.find((x) => !x.workout.optional) ?? todays[0];
  const mainLog = main ? c.logs.find((l) => l.workout_key === main.key && l.program_id === main.programId && l.status !== "skipped") : undefined;
  const mainSkip = main ? [...c.skips].reverse().find((k) => k.workout_key === main.key && k.scheduled_date === main.date) : undefined;
  const upcoming = sched.filter((x) => x.date > today && !x.workout.optional).slice(0, 3);
  const next = upcoming[0];
  const daysToRace = s.raceDate ? diffDays(s.raceDate, today) : null;
  const msg = dailyMessage({ ...cc, readiness: ready.label }, daySeed(today));
  const time = main ? fmtClock(parseHHMM(main.time ?? s.trainingTime, 915)) : null;

  return (
    <Screen>
      <header className="px-5 pt-2 flex items-start justify-between">
        <div>
          <div className="eyebrow">{fmtDate(today)}</div>
          <h1 className="display text-[44px] mt-1">{phase ? phase.name : "ARC"}</h1>
          <div className="text-sm text-muted mt-1">
            {notStarted ? `Starts ${fmtDate(program.start_date!)}` : `Week ${weekN} · ${week?.type === "deload" ? "Deload" : week?.type === "test" ? "Test week" : week?.type === "taper" ? "Taper" : week?.type === "race" ? "Race week" : "Build"}`}
          </div>
        </div>
        <Link href="/progress#rank" className="flex flex-col items-center pressable" aria-label="Rank">
          <div className="w-14 h-14 rounded-2xl border-2 grid place-items-center num text-3xl" style={{ borderColor: accent, color: accent }}>{xp.rank.letter}</div>
          <div className="text-[10px] text-muted mt-1 font-semibold uppercase tracking-wider">{xp.rank.title}</div>
        </Link>
      </header>

      {/* Hero */}
      <div className="px-5 mt-5">
        {main ? (
          <div className="relative overflow-hidden rounded-xl3 p-6 pb-7 stripes rise" style={{ background: `linear-gradient(160deg, ${accent} 0%, ${accent}CC 45%, #141416 100%)` }}>
            <div className="absolute -right-4 -top-6 num text-[180px] text-black/10 select-none">{String(weekN || 1).padStart(2, "0")}</div>
            <div className="relative">
              <div className="flex items-center gap-2 text-black/70 text-xs font-bold uppercase tracking-widest">
                <span>{TYPE_LABEL[main.workout.type]}</span>·<span>{main.workout.durationMin} min</span>{time && <>·<span>{time}</span></>}
              </div>
              <h2 className="display text-[54px] text-black mt-2 max-w-[85%]">{main.workout.title}</h2>
              <p className="text-black/75 text-sm mt-2 max-w-[80%] font-medium">{main.workout.objective}</p>
              <div className="mt-6 flex items-center gap-4">
                {mainLog?.status === "completed" ? (
                  <Link href={`/log/${mainLog.id}`} className="w-24 h-24 rounded-full bg-black text-volt grid place-items-center pop"><Check size={44} strokeWidth={3} /></Link>
                ) : mainSkip && !mainLog ? (
                  <div className="text-black font-bold">{mainSkip.legit ? "Excused today" : mainSkip.reason === "tomorrow" ? "Moved" : "Skipped"}</div>
                ) : (
                  <Link href={`/workout/${main.key}`} className="w-24 h-24 rounded-full bg-bg text-ink grid place-items-center display text-2xl shadow-lift pulse pressable">
                    {mainLog ? "Resume" : "Start"}
                  </Link>
                )}
                <Link href={`/workout/${main.key}`} className="text-black/80 text-sm font-semibold inline-flex items-center">
                  {mainLog?.status === "completed" ? "Done. See the session" : "Preview"} <ChevronRight size={16} />
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div className="relative overflow-hidden rounded-xl3 p-6 bg-surface border border-line stripes">
            <div className="eyebrow">{notStarted ? `${def.name} starts` : "Rest day"}</div>
            <h2 className="display text-[54px] mt-2">{notStarted ? `In ${diffDays(program.start_date!, today)} day${diffDays(program.start_date!, today) === 1 ? "" : "s"}` : "Recover"}</h2>
            <p className="text-muted text-sm mt-2">{notStarted ? "Keep walking 20 minutes a day and hitting your water until it starts." : "Walk, hydrate, protein. Recovery is part of the plan."}</p>
            {next && (
              <Link href={`/workout/${next.key}`} className="mt-5 flex items-center justify-between rounded-2xl bg-raised px-4 py-3 pressable">
                <div>
                  <div className="text-xs text-muted">Next · {fmtDate(next.date)}</div>
                  <div className="font-semibold">{next.workout.title}</div>
                </div>
                <ChevronRight size={18} className="text-faint" />
              </Link>
            )}
          </div>
        )}
      </div>

      {/* Stat trio */}
      <div className="px-5 mt-5">
        <div className="card px-4 py-5 grid grid-cols-3 items-center">
          <Stat value={st.current} label="Streak" />
          <div className="grid place-items-center">
            <Ring value={(ready.score ?? 0) / 100} color={ready.score === null ? "#2A2A2E" : ready.score >= 70 ? "#35D07F" : ready.score >= 45 ? "#FFB020" : "#FF4D4D"}>
              <div className="num text-[30px]">{ready.score ?? "–"}</div>
              <div className="eyebrow !text-[9px]">Ready</div>
            </Ring>
          </div>
          <Stat value={daysToRace !== null && daysToRace >= 0 ? daysToRace : "–"} label="Days to go" />
        </div>
        <p className="text-xs text-muted text-center mt-2">{ready.label}: {ready.advice}</p>
      </div>

      {/* Coach */}
      <Section title="Coach">
        <Link href="/coach" className="card p-4 block pressable border-l-4" style={{ borderLeftColor: accent }}>
          <div className="font-bold">{msg.title}</div>
          <p className="text-sm text-muted mt-1">{msg.body}</p>
        </Link>
      </Section>

      {/* Week strip */}
      <Section title={`This week · ${w.done}/${w.planned}`} action={<Link href="/plan" className="text-xs text-muted font-semibold">Full plan</Link>}>
        <div className="grid grid-cols-7 gap-1.5">
          {w.days.map((d) => {
            const req = d.items.filter((i) => !i.optional);
            const item = req[0] ?? d.items[0];
            const stt = item?.status;
            return (
              <Link key={d.date} href={item ? `/workout/${item.key}` : "/plan"} className={clsx("rounded-2xl py-2.5 text-center border", d.date === today ? "border-ink" : "border-transparent", "bg-surface")}>
                <div className="text-[10px] text-muted font-semibold">{dayShort(d.date)}</div>
                <div className="mt-1.5 mx-auto w-7 h-7 rounded-full grid place-items-center" style={{
                  background: stt === "done" || stt === "minimum" ? accent : stt === "excused" ? "#2A2A2E" : "transparent",
                  border: stt === "missed" ? "2px solid #FF4D4D" : stt === "upcoming" || stt === "today" ? `2px solid ${item?.optional ? "#2A2A2E" : TYPE_COLOR[item?.type ?? "strength"]}` : "none",
                }}>
                  {(stt === "done" || stt === "minimum") && <Check size={14} className="text-black" strokeWidth={3} />}
                  {!item && <span className="w-1.5 h-1.5 rounded-full bg-faint" />}
                </div>
              </Link>
            );
          })}
        </div>
      </Section>

      {/* Daily goals */}
      <Section title="Daily goals">
        <DailyGoals day={today} water={nut?.water_oz ?? 0} anchors={nut?.protein_anchors ?? 0} fruit={!!nut?.fruit} waterTarget={s.targets.waterOz} anchorTarget={s.targets.proteinAnchors} steps={steps ? Math.round(steps.value) : null} stepsTarget={s.targets.steps} />
      </Section>

      <Section title="Readiness">
        <CheckinCard day={today} initial={ci ? { sleepH: ci.sleep_h, soreness: ci.soreness, energy: ci.energy, stress: ci.stress, pain: ci.pain } : undefined} />
      </Section>

      {/* Upcoming */}
      <Section title="Up next">
        <div className="card divide-y divide-line px-4">
          {upcoming.map((u) => (
            <Link key={u.key} href={`/workout/${u.key}`} className="flex items-center gap-3 py-3.5 pressable">
              <div className="w-1.5 h-10 rounded-full" style={{ background: TYPE_COLOR[u.workout.type] }} />
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate">{u.workout.title}</div>
                <div className="text-xs text-muted">{fmtDate(u.date)} · {u.workout.durationMin} min</div>
              </div>
              <ChevronRight size={18} className="text-faint" />
            </Link>
          ))}
          {!upcoming.length && <div className="py-4 text-muted text-sm">Nothing scheduled.</div>}
        </div>
      </Section>
      {addDays(today, 0) && <div className="h-4" />}
    </Screen>
  );
}
