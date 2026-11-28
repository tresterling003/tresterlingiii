import { appCtx } from "@/lib/context";
import { db } from "@/lib/db";
import { Screen, Section, TopBar } from "@/components/ui";
import { DailyGoals } from "@/components/DailyGoals";
import { Grocery } from "@/components/Grocery";
import { Bars } from "@/components/Charts";
import { DEFAULT_MEALS, FAST_FOOD, SCIENCE, SNACK_SWAPS } from "@/program/nutrition";
import { addDays, dayShort } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function Nutrition() {
  const c = await appCtx();
  const t = c.user.settings.targets;
  const [days, groceries, steps] = await Promise.all([
    db.query<{ day: string; water_oz: number; protein_anchors: number; fruit: boolean }>(
      "select day::text, water_oz, protein_anchors, fruit from nutrition_days where user_id = $1 and day > $2::date - 60 order by day",
      [c.user.id, c.today],
    ),
    db.query<{ id: string; name: string; category: string; checked: boolean }>("select id, name, category, checked from grocery_items where user_id = $1 order by category, created_at", [c.user.id]),
    db.one<{ value: number }>("select value::float8 as value from metrics where user_id = $1 and kind = 'steps' and day = $2 limit 1", [c.user.id, c.today]),
  ]);
  const today = days.find((d) => d.day === c.today);
  // Nutrition streak: consecutive days (ending today or yesterday) with water target AND protein anchors hit.
  let streak = 0;
  for (let i = 0; i < 60; i++) {
    const d = addDays(c.today, -i);
    const r = days.find((x) => x.day === d);
    const ok = r && r.water_oz >= t.waterOz && r.protein_anchors >= t.proteinAnchors;
    if (ok) streak++;
    else if (i > 0) break;
  }
  const last14 = Array.from({ length: 14 }, (_, i) => addDays(c.today, i - 13)).map((d) => {
    const r = days.find((x) => x.day === d);
    return { x: dayShort(d), y: r?.water_oz ?? 0, target: t.waterOz, label: `${r?.water_oz ?? 0} oz · ${r?.protein_anchors ?? 0} anchors` };
  });

  return (
    <Screen>
      <TopBar title="Fuel" back="/more" />
      <div className="px-5">
        <div className="card p-5 grid grid-cols-3 text-center">
          <div><div className="num text-3xl">{t.calories}</div><div className="eyebrow !text-[9px] mt-1">Calories (guide)</div></div>
          <div><div className="num text-3xl">{t.proteinG} g</div><div className="eyebrow !text-[9px] mt-1">Protein</div></div>
          <div><div className="num text-3xl">{streak}</div><div className="eyebrow !text-[9px] mt-1">Day streak</div></div>
        </div>
        <p className="text-xs text-muted mt-2">No counting: hit {t.proteinAnchors} protein anchors and {t.waterOz} oz of water, and the numbers take care of themselves. Streak = both hit.</p>
      </div>

      <Section title="Today">
        <DailyGoals day={c.today} water={today?.water_oz ?? 0} anchors={today?.protein_anchors ?? 0} fruit={!!today?.fruit} waterTarget={t.waterOz} anchorTarget={t.proteinAnchors} steps={steps ? Math.round(steps.value) : null} stepsTarget={t.steps} />
      </Section>

      <Section title="Water · 14 days">
        <div className="card p-4"><Bars data={last14} color="#3AA0FF" /></div>
      </Section>

      <Section title="Fast-food cheat sheet">
        <div className="space-y-2">
          {FAST_FOOD.map((f) => (
            <details key={f.place} className="card p-4 group">
              <summary className="font-semibold cursor-pointer list-none flex justify-between">{f.place}<span className="text-faint group-open:rotate-90 transition">›</span></summary>
              <div className="mt-3 space-y-2 text-sm">
                <div><span className="text-good font-semibold">Best: </span>{f.best.join(" · ")}</div>
                <div><span className="text-warn font-semibold">Okay (planned): </span>{f.okay.join(" · ")}</div>
                <div><span className="text-bad font-semibold">Skip: </span>{f.skip.join(" · ")}</div>
              </div>
            </details>
          ))}
        </div>
        <p className="text-xs text-faint mt-2">Protein numbers are approximate; check each restaurant&apos;s nutrition page for exact values.</p>
      </Section>

      <Section title="Default meals">
        <div className="card divide-y divide-line">
          {DEFAULT_MEALS.map((m) => (
            <div key={m.name} className="p-4">
              <div className="flex justify-between"><div className="font-semibold">{m.name}</div><div className="num text-xl">{m.protein}</div></div>
              <div className="text-xs text-muted">{m.when}</div>
              <p className="text-sm mt-1">{m.how}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Swaps">
        <div className="card divide-y divide-line">
          {SNACK_SWAPS.map((s) => <div key={s.from} className="p-4 text-sm"><span className="text-muted line-through">{s.from}</span> → <span className="font-semibold">{s.to}</span></div>)}
        </div>
      </Section>

      <Section title="Grocery list">
        <Grocery initial={groceries} />
      </Section>

      <Section title="The science (30 seconds each)">
        <div className="space-y-2">
          {SCIENCE.map((s) => (
            <details key={s.title} className="card p-4">
              <summary className="font-semibold cursor-pointer list-none">{s.title}</summary>
              <p className="text-sm text-muted mt-2">{s.body}</p>
            </details>
          ))}
        </div>
      </Section>
    </Screen>
  );
}
