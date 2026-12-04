import Link from "next/link";
import { appCtx, coachCtx } from "@/lib/context";
import { db } from "@/lib/db";
import { Screen, Section, TopBar } from "@/components/ui";
import { dailyMessage, daySeed, QUICK_TOPICS, quickReply } from "@/lib/coach";
import { readiness } from "@/lib/stats";
import { LEVELS } from "@/lib/settings";
import { CoachChat } from "@/components/CoachChat";
import { swapTargets } from "@/program/swaps";
import { WeeklyCheckin } from "@/components/WeeklyCheckin";
import { weeklyReport } from "@/lib/reports";
import { addDays, fmtDate, mondayOf } from "@/lib/dates";

export const dynamic = "force-dynamic";

const REASON_LABEL: Record<string, string> = { sick: "Sick", injury: "Injury", emergency: "Emergency", recovery: "Recovery", tired: "Tired", busy: "Busy", tomorrow: "\"Tomorrow\"", other: "Other" };

export default async function Coach() {
  const c = await appCtx();
  const [cc, ready] = await Promise.all([coachCtx(c), readiness(c.user.id, c.today, c.user.settings)]);
  const msg = dailyMessage({ ...cc, readiness: ready.label }, daySeed(c.today));
  const level = LEVELS[c.user.settings.level - 1];
  const replies = Object.fromEntries(QUICK_TOPICS.map((t) => [t.id, quickReply(t.id, cc)]));
  const targets = c.program ? swapTargets(c.program.definition, c.user.settings.swaps) : [];
  const monday = mondayOf(c.today);
  const [current, reports] = await Promise.all([
    weeklyReport(c, monday),
    db.query<{ week_start: string; report: { title: string; lines: string[]; score: number } }>(
      "select week_start::text, report from weekly_checkins where user_id = $1 order by week_start desc limit 8",
      [c.user.id],
    ),
  ]);
  const thisWeekDone = reports.find((r) => r.week_start === monday);
  const since = addDays(c.today, -30);
  const skips = c.skips.filter((s) => s.scheduled_date >= since);
  const counts = skips.reduce<Record<string, number>>((m, s) => ({ ...m, [s.reason]: (m[s.reason] ?? 0) + 1 }), {});

  return (
    <Screen>
      <TopBar title="Coach" eyebrow={`Level ${level.n} · ${level.name}`} right={<Link href="/settings#accountability" className="chip">Change</Link>} />

      <div className="px-5">
        <div className="rounded-xl3 p-5 bg-surface border border-line">
          <div className="eyebrow">{fmtDate(c.today)}</div>
          <div className="display text-[34px] mt-2">{msg.title}</div>
          <p className="text-muted mt-2">{msg.body}</p>
        </div>
      </div>

      <Section title="Talk to your coach">
        <CoachChat topics={QUICK_TOPICS.map((t) => ({ id: t.id, label: t.label }))} replies={replies} targets={targets} />
      </Section>

      <Section title="This week">
        <div className="card p-4">
          <div className="flex items-end justify-between">
            <div><div className="eyebrow">Discipline score</div><div className="num text-6xl mt-1">{current.discipline.score}</div></div>
            <div className="text-right text-sm text-muted space-y-0.5">
              <div>Sessions {current.week.done}/{current.week.planned}</div>
              <div>Water {current.discipline.waterDays}/7 · Protein {current.discipline.proteinDays}/7</div>
              {current.discipline.tomorrows > 0 && <div className="text-warn">&quot;Tomorrow&quot; × {current.discipline.tomorrows}</div>}
            </div>
          </div>
          {current.trend.length > 0 && <ul className="mt-4 space-y-1.5 text-sm">{current.trend.map((t, i) => <li key={i}>• {t}</li>)}</ul>}
        </div>
        <div className="mt-3">{thisWeekDone ? <p className="text-sm text-muted">Check-in done for this week. Report below.</p> : <WeeklyCheckin />}</div>
      </Section>

      {reports.length > 0 && (
        <Section title="Weekly reports">
          <div className="space-y-3">
            {reports.map((r) => (
              <div key={r.week_start} className="card p-4">
                <div className="flex justify-between"><div className="eyebrow">Week of {fmtDate(r.week_start, false)}</div><div className="num text-2xl">{r.report.score}</div></div>
                <div className="font-bold mt-1">{r.report.title}</div>
                <ul className="mt-2 space-y-1 text-sm text-muted">{r.report.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section title="Excuse log · 30 days">
        {skips.length === 0 ? (
          <div className="card p-4 text-sm text-muted">Nothing logged. Keep it that way.</div>
        ) : (
          <div className="card p-4">
            <div className="flex flex-wrap gap-2">{Object.entries(counts).map(([k, n]) => <span key={k} className="chip">{REASON_LABEL[k]} × {n}</span>)}</div>
            <ul className="mt-3 space-y-2 text-sm">
              {skips.slice().reverse().map((s, i) => (
                <li key={i} className="flex justify-between gap-3"><span className="text-muted">{fmtDate(s.scheduled_date)}</span><span className="flex-1">{REASON_LABEL[s.reason]}{s.excuse ? `: "${s.excuse}"` : ""}</span><span className={s.legit ? "text-good" : "text-warn"}>{s.legit ? "excused" : "miss"}</span></li>
              ))}
            </ul>
          </div>
        )}
      </Section>

      <Section title="Your why">
        <div className="card p-4 italic">&ldquo;{c.user.settings.why}&rdquo;</div>
      </Section>
      <p className="px-5 mt-6 text-xs text-faint">The coach is rule-based: every message comes from your own numbers and your chosen level. No outside AI service sees your data.</p>
    </Screen>
  );
}
