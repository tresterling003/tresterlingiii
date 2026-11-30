import { sessionUser } from "@/lib/context";
import { Onboarding } from "@/components/Onboarding";
import { EQUIPMENT, GOALS, LIMITS } from "@/lib/profile";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const u = await sessionUser();
  return (
    <main className="mx-auto max-w-md min-h-dvh safe-t">
      <Onboarding
        name={u.name}
        goals={GOALS.map((g) => ({ id: g.id, label: g.label }))}
        limits={LIMITS.map((l) => ({ id: l.id, label: l.label }))}
        equipment={EQUIPMENT.map((e) => ({ id: e.id, label: e.label }))}
        initial={u.profile}
      />
    </main>
  );
}
