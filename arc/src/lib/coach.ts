/**
 * Rule-based coach voice. No external AI service: every message is built from the athlete's
 * own numbers, at the chosen accountability level (1 Supportive … 5 Drill Sergeant).
 */

export type CoachCtx = {
  name: string;
  level: number;
  why: string;
  workout?: string | null; // today's / next workout title
  time?: string | null; // planned time label
  streak: number;
  weekDone: number;
  weekPlanned: number;
  daysToRace: number | null;
  tomorrows30: number; // "tomorrow" pushes in the last 30 days
  missed30: number;
  mile?: string | null; // latest mile time
  readiness?: string | null;
  lastPr?: string | null;
};

const pick = <T,>(arr: T[], seed: number) => arr[Math.abs(seed) % arr.length];

export function daySeed(iso: string) {
  return Number(iso.replace(/-/g, "")) % 997;
}

function raceLine(c: CoachCtx) {
  return c.daysToRace !== null && c.daysToRace > 0 ? `${c.daysToRace} days to race day.` : "";
}

/** Morning message on the Today screen and in the morning reminder. */
export function dailyMessage(c: CoachCtx, seed: number): { title: string; body: string } {
  const w = c.workout;
  if (!w) {
    const rest = [
      ["Rest day", `Recovery is part of the plan. Hit your water and protein. ${raceLine(c)}`],
      ["Rest day", `No session today. Walk 20 minutes and get to bed on time. ${raceLine(c)}`],
    ];
    const [title, body] = pick(rest, seed);
    return { title, body: body.trim() };
  }
  const L = c.level;
  const at = c.time ? ` at ${c.time}` : "";
  const bank: Record<number, [string, string][]> = {
    1: [
      [`Today: ${w}`, `One session at a time. You've got ${c.weekDone} done this week. Let's make it ${c.weekDone + 1}.`],
      [`Today: ${w}`, `Show up${at}. That's the whole job today. ${raceLine(c)}`],
    ],
    2: [
      [`Today: ${w}`, `Planned${at}. Week so far: ${c.weekDone}/${c.weekPlanned}. Streak: ${c.streak}.`],
      [`${w}${at}`, `${raceLine(c)} Your streak is ${c.streak}. Keep it moving.`],
    ],
    3: [
      [`${w}${at}`, `Streak ${c.streak}. ${c.weekDone}/${c.weekPlanned} this week. ${raceLine(c)} Somebody in your age group is training right now.`],
      [`${w}${at}`, `${c.mile ? `Your mile is ${c.mile}. ` : ""}Every session moves that number. ${raceLine(c)}`],
    ],
    4: [
      [`${w}${at}. No negotiating.`, `${c.weekDone}/${c.weekPlanned} this week. ${c.tomorrows30 ? `You've said "tomorrow" ${c.tomorrows30} time${c.tomorrows30 === 1 ? "" : "s"} this month. ` : ""}${raceLine(c)} Go.`],
      [`${w}${at}`, `You told me why: "${c.why}" Act like it today.`],
      [`${w}${at}`, `Streak: ${c.streak}. You built it. Don't hand it back. ${raceLine(c)}`],
    ],
    5: [
      [`${w.toUpperCase()}${at.toUpperCase()}.`, `${c.weekDone}/${c.weekPlanned} done. ${c.missed30 ? `${c.missed30} missed in 30 days. ` : ""}${c.tomorrows30 ? `${c.tomorrows30} "tomorrows." ` : ""}The clock doesn't care how you feel. Move.`],
      [`${w.toUpperCase()}.`, `"${c.why}" Then prove it. ${raceLine(c)}`],
      [`${w.toUpperCase()}.`, `Streak ${c.streak}. One skip and it's zero. Your call.`],
    ],
  };
  const [title, body] = pick(bank[L] ?? bank[3], seed);
  let b = body.replace(/\s+/g, " ").trim();
  if (c.readiness === "Recover") b += " Readiness is low: the 10-minute minimum counts today.";
  return { title, body: b };
}

export function nightBefore(c: CoachCtx): { title: string; body: string } {
  const w = c.workout ?? "Rest day";
  const at = c.time ? ` at ${c.time}` : "";
  const t: Record<number, string> = {
    1: `Tomorrow: ${w}${at}. Lay out your gear tonight.`,
    2: `Tomorrow: ${w}${at}. Gear out, water bottle filled.`,
    3: `Tomorrow: ${w}${at}. Pack the bag now and win the morning.`,
    4: `Tomorrow: ${w}${at}. Bag packed before bed. No "tomorrow" tomorrow.`,
    5: `TOMORROW: ${w.toUpperCase()}${at}. Bag packed. Lights out. No excuses in the morning.`,
  };
  return { title: "Tomorrow", body: t[c.level] ?? t[3] };
}

export function preWorkout(c: CoachCtx): { title: string; body: string } {
  const t: Record<number, string> = {
    1: `${c.workout} starts soon. You've got this.`,
    2: `${c.workout} in about an hour.`,
    3: `${c.workout} in an hour. Streak ${c.streak}: make it ${c.streak + 1}.`,
    4: `${c.workout} in an hour. Shoes on. Streak ${c.streak} is on the line.`,
    5: `${(c.workout ?? "").toUpperCase()} IN ONE HOUR. BE THERE.`,
  };
  return { title: "Almost time", body: t[c.level] ?? t[3] };
}

/** Escalation n = 1, 2, 3 when today's workout isn't logged. */
export function escalation(c: CoachCtx, n: number): { title: string; body: string } {
  const L = c.level;
  const lines: Record<number, string[]> = {
    1: [`${c.workout} is still waiting. Even 10 minutes counts.`],
    2: [`${c.workout} isn't logged yet. Still time.`, `Short on time? The 10-minute version keeps the streak.`],
    3: [`${c.workout} isn't done. Your competition's is.`, `Still not logged. 10 minutes beats zero.`, `Last call for today.`],
    4: [`${c.workout} still isn't logged. What's the excuse this time?`, `Streak ${c.streak} dies tonight if you don't move. 10 minutes. Go.`, `You said "${c.why.slice(0, 60)}${c.why.length > 60 ? "…" : ""}". This is where it's decided.`],
    5: [`STILL NOT LOGGED. MOVE.`, `${c.tomorrows30} "tomorrows" this month. Not today. 10 MINUTES. NOW.`, `Streak ${c.streak} → 0 at midnight. Your choice. Sick, hurt or emergency? Log it. Otherwise GO.`],
  };
  const arr = lines[L] ?? lines[3];
  if (n > arr.length) return { title: "", body: "" };
  return { title: n === arr.length ? "Last call" : "Not logged yet", body: arr[n - 1] };
}

export function missedToday(c: CoachCtx): { title: string; body: string } {
  const t: Record<number, string> = {
    1: `Today's session got away. Tomorrow's a new day; it's already scheduled.`,
    2: `Missed today. It's logged. Tomorrow is on the board.`,
    3: `Missed one. Your week is now ${c.weekDone}/${c.weekPlanned}. Get it back tomorrow.`,
    4: `Missed. That's ${c.missed30} in 30 days. Tomorrow you don't negotiate.`,
    5: `MISSED. ${c.missed30} IN 30 DAYS. That's the guy you're racing against: the one who skips. Tomorrow. No talking.`,
  };
  return { title: "Missed today", body: t[c.level] ?? t[3] };
}

export function skipReaction(level: number, reason: string, excuse: string | null, tomorrows30: number): string {
  if (["sick", "injury", "emergency"].includes(reason))
    return reason === "sick"
      ? "Logged. Sick days don't break the streak. Above the neck: easy walk at most. Below the neck: rest. Hydrate."
      : reason === "injury"
        ? "Logged. Don't train through pain. Tell me where it hurts in the Coach tab and we'll swap exercises."
        : "Logged. Family and emergencies come first. Your streak is safe.";
  if (reason === "recovery") return "Logged as a recovery day. Your streak is safe. Make sure the next session happens.";
  const tough = level >= 4;
  if (reason === "tomorrow")
    return level >= 5
      ? `Moved. That's ${tomorrows30} "tomorrow" this month. You picked the time. Be there.`
      : tough
        ? `Moved. "Tomorrow" #${tomorrows30} this month. It's on your schedule now. Don't make it #${tomorrows30 + 1}.`
        : "Moved to tomorrow. It's on the schedule.";
  if (reason === "tired")
    return tough
      ? "Tired is when the 10-minute minimum exists. Next time, start it before you decide. Logged as a miss."
      : "Logged. Try the 10-minute version next time you're tired; most days it turns into a full session.";
  if (reason === "busy") return tough ? "Busy is real, but 10 minutes exists. Logged as a miss." : "Logged. The 10-minute version is there for busy days.";
  return excuse ? `Logged: "${excuse}". It shows up in your weekly report.` : "Logged.";
}

export function weeklyReportText(r: {
  level: number; score: number; done: number; planned: number; excused: number; missed: number; tomorrows: number;
  waterDays: number; proteinDays: number; prs: string[]; weightChange: number | null; trend: string[];
}): { title: string; lines: string[] } {
  const lines: string[] = [];
  lines.push(`Sessions: ${r.done}/${r.planned}${r.excused ? ` (${r.excused} excused)` : ""}.`);
  lines.push(`Water target hit ${r.waterDays}/7 days. Protein anchors hit ${r.proteinDays}/7 days.`);
  if (r.weightChange !== null) lines.push(`Weight (7-day average): ${r.weightChange > 0 ? "+" : ""}${r.weightChange.toFixed(1)} lb vs last week.`);
  if (r.prs.length) lines.push(`PRs: ${r.prs.join(", ")}.`);
  lines.push(...r.trend);
  if (r.tomorrows) lines.push(`"Tomorrow" used ${r.tomorrows} time${r.tomorrows === 1 ? "" : "s"}.`);
  let verdict: string;
  if (r.score >= 90) verdict = r.level >= 4 ? "That's a champion's week. Do it again." : "Outstanding week.";
  else if (r.score >= 70) verdict = r.level >= 4 ? "Solid. Not perfect. Find the leak and fix it." : "Good week. Small fixes and it's great.";
  else if (r.score >= 50) verdict = r.level >= 4 ? "Average week. Average doesn't win an age group." : "Some good, some missed. Reset and go.";
  else verdict = r.level >= 5 ? "Bad week. You know it. I know it. Monday, we fix it." : r.level >= 4 ? "Rough week. No more of these." : "Tough week. Next week starts fresh.";
  lines.push(verdict);
  return { title: `Discipline score: ${r.score}`, lines };
}

/** Quick replies in the Coach tab. */
export const QUICK_TOPICS = [
  { id: "tired", label: "I'm tired" },
  { id: "sore", label: "I'm sore" },
  { id: "short", label: "Short on time" },
  { id: "pain", label: "Something hurts" },
  { id: "sick", label: "I'm sick" },
  { id: "unmotivated", label: "Not feeling it" },
  { id: "food", label: "Bad food day" },
  { id: "progress", label: "Am I on track?" },
] as const;

export function quickReply(topic: string, c: CoachCtx): string {
  const tough = c.level >= 4;
  switch (topic) {
    case "tired":
      return tough
        ? `Start the 10-minute minimum. If you still feel terrible after 10 minutes, stop and it counts. Most days you'll finish the whole thing. Streak: ${c.streak}.`
        : "Do the 10-minute minimum. If you feel better, keep going. If not, stop: it counts.";
    case "sore":
      return "Normal soreness: train, and the warm-up usually fixes it. Keep heavy sets at the easy end of the RPE target. Sharp or joint pain is different: tap \"Something hurts\".";
    case "short":
      return "Do the first two blocks of today's workout, or the 10-minute minimum. Short beats skipped every time.";
    case "pain":
      return "Sharp, joint or nerve pain stops the exercise. Swap it (every exercise has alternatives in the player), and note where it hurts in today's check-in. If it's the right wrist: dumbbells with a neutral grip. If pain lasts more than a few days or gets worse, see a doctor or physio.";
    case "sick":
      return "Above the neck only (stuffy nose): an easy walk at most. Below the neck (fever, chest, body aches): rest. Log it as sick on today's workout; your streak is safe.";
    case "unmotivated":
      return tough
        ? `Motivation is a feeling. Discipline is a decision. You wrote: "${c.why}" Ten minutes. Then decide.`
        : `You wrote this for days like today: "${c.why}" Start with 10 minutes.`;
    case "food":
      return "One meal doesn't decide anything. Next meal: a protein anchor and water. No 'making up for it' by skipping meals.";
    case "progress":
      return `Streak ${c.streak}. This week ${c.weekDone}/${c.weekPlanned}. ${c.mile ? `Mile: ${c.mile}. ` : ""}${raceLine(c)} Check the Progress tab for the trend lines.`;
  }
  return "Tap one of the topics.";
}
