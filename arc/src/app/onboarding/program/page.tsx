import { sessionUser } from "@/lib/context";
import { TemplatePicker } from "@/components/TemplatePicker";
import { TEMPLATES } from "@/program/templates";
import { recommendedPrograms, targetsFor } from "@/lib/profile";
import { Logo } from "@/components/Logo";

export const dynamic = "force-dynamic";

export default async function PickProgram() {
  const u = await sessionUser();
  const order = recommendedPrograms(u.profile);
  if (u.role === "owner") order.unshift("arc-season");
  const list = order.map((id) => TEMPLATES.find((t) => t.id === id)!).filter(Boolean);
  const t = targetsFor(u.profile);
  return (
    <main className="mx-auto max-w-md min-h-dvh safe-t px-5 pb-12">
      <Logo size={56} />
      <div className="eyebrow mt-6">Your plan</div>
      <h1 className="display text-[44px] mt-1">Pick your program.</h1>
      <p className="text-muted mt-2">Every program is rebuilt around your answers: {u.profile.daysPerWeek} days a week, {u.profile.sessionMin}-minute sessions, your equipment{u.profile.limits.length ? ", and swaps for your " + u.profile.limits.join(", ") : ""}.</p>
      <div className="card p-4 mt-5 grid grid-cols-3 text-center">
        <div><div className="num text-xl leading-tight">{t.calories}</div><div className="eyebrow !text-[9px] mt-1">Calories</div></div>
        <div><div className="num text-2xl">{t.proteinG} g</div><div className="eyebrow !text-[9px] mt-1">Protein</div></div>
        <div><div className="num text-2xl">{t.waterOz} oz</div><div className="eyebrow !text-[9px] mt-1">Water</div></div>
      </div>
      <p className="text-xs text-muted mt-2">Your daily targets, from your answers. You won&apos;t have to count: ARC turns them into simple daily goals.</p>
      <div className="mt-6">
        <TemplatePicker
          templates={list.map(({ id, name, blurb, schedule, minWeeks, maxWeeks, defaultWeeks, eventLabel, note }) => ({ id, name, blurb, schedule, minWeeks, maxWeeks, defaultWeeks, eventLabel, note }))}
          recommended={order[0]}
          defaultEvent={u.profile.eventDate}
          after="/"
        />
      </div>
      <a href="/" className="block text-center text-sm text-muted mt-6 underline">Skip for now</a>
    </main>
  );
}
