import { z } from "zod";
import { db } from "@/lib/db";
import { body, route } from "@/lib/api";
import { ctxFor, loadUser } from "@/lib/context";
import { weeklyReport } from "@/lib/reports";
import { weeklyReportText } from "@/lib/coach";
import { mondayOf } from "@/lib/dates";
import { AppError } from "@/lib/errors";

const schema = z.object({
  win: z.string().max(500).optional(),
  struggle: z.string().max(500).optional(),
  sleepAvg: z.number().min(0).max(14).nullable().optional(),
  hurting: z.string().max(300).optional(),
  nextWeek: z.string().max(500).optional(),
});

export const POST = route(async (req, userId) => {
  const answers = await body(req, schema);
  const user = await loadUser(userId);
  if (!user) throw new AppError("not_found", "No user.", 404);
  const c = await ctxFor(user);
  const monday = mondayOf(c.today);
  const r = await weeklyReport(c, monday);
  const text = weeklyReportText({
    level: user.settings.level, score: r.discipline.score, done: r.week.done, planned: r.week.planned, excused: r.week.excused, missed: r.week.missed,
    tomorrows: r.discipline.tomorrows, waterDays: r.discipline.waterDays, proteinDays: r.discipline.proteinDays, prs: r.prs, weightChange: r.weightChange, trend: r.trend,
  });
  const extra: string[] = [];
  if (answers.sleepAvg !== undefined && answers.sleepAvg !== null && answers.sleepAvg < 6.5) extra.push(`Sleep averaged ${answers.sleepAvg} h. That's the first thing to fix: lights out by 9:15.`);
  if (answers.hurting) extra.push(`You flagged: "${answers.hurting}". Swap anything that aggravates it and don't load through pain.`);
  if (answers.nextWeek) extra.push(`Your commitment for next week: "${answers.nextWeek}". I'll hold you to it.`);
  const report = { ...text, lines: [...text.lines, ...extra], score: r.discipline.score };
  await db.query(
    `insert into weekly_checkins (user_id, week_start, answers, report) values ($1,$2,$3,$4)
     on conflict (user_id, week_start) do update set answers = excluded.answers, report = excluded.report, created_at = now()`,
    [userId, monday, JSON.stringify(answers), JSON.stringify(report)],
  );
  return { ok: true, report };
});
