import Link from "next/link";
import { pageUser } from "@/lib/context";
import { Screen, TopBar } from "@/components/ui";
import { SettingsForm } from "@/components/SettingsForm";
import { PushToggle } from "@/components/PushToggle";
import { SignOut } from "@/components/SignOut";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const u = await pageUser();
  return (
    <Screen>
      <TopBar title="Settings" back="/more" />
      <div className="px-5 mb-6 space-y-2">
        <PushToggle />
        <Link href="/onboarding" className="card p-4 block pressable"><div className="font-semibold">Retake the coach interview</div><div className="text-sm text-muted">Update your goals, schedule, equipment and injuries. New programs are built from your latest answers.</div></Link>
        <Link href="/settings/health" className="card p-4 block pressable"><div className="font-semibold">Apple Health</div><div className="text-sm text-muted">Import sleep, HRV, resting HR, steps, weight and Watch workouts.</div></Link>
      </div>
      <SettingsForm name={u.name} settings={u.settings} />
      <div className="px-5 mt-8 space-y-2">
        <a href="/api/export" className="btn btn-ghost w-full py-3">Export all my data (JSON)</a>
        <SignOut />
      </div>
    </Screen>
  );
}
