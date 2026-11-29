"use client";

import { Bell, ChevronRight, LogOut, Settings, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { ProgressRing } from "@/components/ui/progress";
import { useAthleteConsole } from "@/components/shell/console";
import { useMyNotifications } from "@/components/shell/notifications";
import { ATHLETE_COMING_SOON } from "@/config/navigation";
import { signOut } from "@/lib/data/actions";
import { formatHeight, positionLabel } from "@/lib/domain";
import { profileCompletion } from "@/lib/logic/completion";
import { PillLink, Row, SectionTitle } from "./ui";

export function MeView() {
  const { athlete, user } = useAthleteConsole();
  const router = useRouter();
  const { unread } = useMyNotifications();
  const completion = profileCompletion(athlete);
  const b = athlete.basic;
  const a = athlete.athletic;
  const name = `${b.firstName} ${b.lastName}`.trim() || user.displayName;
  const line = [b.primaryPosition ? positionLabel(b.primaryPosition) : null, b.gradYear ? `Class of ${b.gradYear}` : null, b.jerseyNumber ? `#${b.jerseyNumber}` : null].filter(Boolean).join(" · ");
  const facts = [
    { label: "Height", value: a.heightIn !== null ? formatHeight(a.heightIn) : "—" },
    { label: "Weight", value: a.weightLb !== null ? `${a.weightLb}` : "—" },
    { label: "40", value: a.forty.value !== null ? `${a.forty.value}` : "—" },
  ];

  return (
    <div className="animate-fade-up space-y-8">
      <section className="overflow-hidden rounded-3xl bg-navy-900 p-6 text-white sm:p-8">
        <p className="text-[0.75rem] font-bold uppercase tracking-[0.14em] text-royal-300">{line || "Student-athlete"}</p>
        <h1 className="mt-2 font-display text-[2.75rem] font-bold uppercase leading-[0.9] sm:text-[3.5rem]">{name}</h1>
        <div className="mt-6 grid grid-cols-3 gap-2 border-t border-white/10 pt-5">
          {facts.map((f) => (
            <div key={f.label}>
              <p className="font-display text-[2rem] font-bold leading-none">{f.value}</p>
              <p className="mt-1 text-[0.75rem] font-bold uppercase tracking-wider text-steel-300">{f.label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="flex items-center gap-5 rounded-2xl bg-surface-2 p-5">
        <ProgressRing value={completion.percent} label="Profile complete" size={72} stroke={7}>
          <span className="text-base font-bold text-ink">{completion.percent}%</span>
        </ProgressRing>
        <div className="min-w-0 flex-1">
          <p className="font-display text-xl font-bold uppercase text-ink">{completion.percent === 100 ? "Profile complete" : "Finish your profile"}</p>
          {completion.missing.length ? <p className="truncate text-sm text-muted">{completion.missing.length} thing{completion.missing.length === 1 ? "" : "s"} left</p> : null}
        </div>
        <PillLink href="/athlete/profile" size="md" tone={completion.percent === 100 ? "outline" : "primary"}>{completion.percent === 100 ? "Edit" : "Finish"}</PillLink>
      </section>

      <div className="space-y-2">
        <Row href="/athlete/profile" icon={<UserRound />} title="Edit profile" right={<ChevronRight className="size-5 text-subtle" aria-hidden />} />
        <Row href="/athlete/notifications" icon={<Bell />} title="Notifications" right={unread ? <span className="rounded-full bg-danger px-2 text-sm font-bold text-white">{unread}</span> : <ChevronRight className="size-5 text-subtle" aria-hidden />} />
        <Row href="/athlete/settings" icon={<Settings />} title="Settings" right={<ChevronRight className="size-5 text-subtle" aria-hidden />} />
        <Row onClick={() => { signOut(); router.push("/"); }} icon={<LogOut />} title="Log out" />
      </div>

      <section>
        <SectionTitle>Coming soon</SectionTitle>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {ATHLETE_COMING_SOON.map((m) => {
            const Icon = m.icon;
            return (
              <div key={m.label} className="flex items-center gap-3 rounded-2xl bg-surface-2 px-4 py-3 text-muted">
                <Icon className="size-5 shrink-0" aria-hidden />
                <span className="text-sm font-semibold">{m.label}</span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
