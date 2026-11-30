import Link from "next/link";
import { pageUser } from "@/lib/context";
import { db } from "@/lib/db";
import { Screen, TopBar } from "@/components/ui";
import { ProgramList } from "@/components/ProgramList";
import { TemplatePicker } from "@/components/TemplatePicker";
import { TEMPLATES } from "@/program/templates";
import { recommendedPrograms } from "@/lib/profile";
import { todayIn } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function Programs() {
  const u = await pageUser();
  const programs = await db.query<{ id: string; name: string; kind: string; status: string; start_date: string | null; weeks: number; logged: number }>(
    `select p.id, p.name, p.kind, p.status, p.start_date::text, jsonb_array_length(p.definition->'weeks') as weeks,
       (select count(*)::int from workout_logs l where l.program_id = p.id and l.status = 'completed') as logged
     from programs p where p.user_id = $1 order by p.status = 'active' desc, p.status = 'archived', p.updated_at desc`,
    [u.id],
  );
  return (
    <Screen>
      <TopBar title="Programs" back="/more" right={<Link href="/programs/new" className="chip !py-2">+ Workout</Link>} />
      <section className="px-5">
        <h2 className="eyebrow mb-3">Add a program</h2>
        <TemplatePicker recommended={recommendedPrograms(u.profile)[0]} defaultEvent={u.profile.eventDate} templates={TEMPLATES.filter((t) => t.id !== "arc-season" || u.role === "owner").map(({ id, name, blurb, schedule, minWeeks, maxWeeks, defaultWeeks, eventLabel, note }) => ({ id, name, blurb, schedule, minWeeks, maxWeeks, defaultWeeks, eventLabel, note }))} />
      </section>
      <h2 className="eyebrow px-5 mt-8 mb-3">Your programs</h2>
      <ProgramList programs={programs} today={todayIn(u.timezone)} />
      <p className="px-5 mt-6 text-xs text-faint">Switching programs never deletes history: every logged set stays in your progress, PRs and exercise history.</p>
    </Screen>
  );
}
