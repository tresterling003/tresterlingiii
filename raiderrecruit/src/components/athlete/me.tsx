"use client";

import { AtSign, BarChart3, Bell, ChevronRight, LogOut, Settings, Smartphone, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ProgressRing } from "@/components/ui/progress";
import { useAthleteConsole } from "@/components/shell/console";
import { useMyNotifications } from "@/components/shell/notifications";
import { ATHLETE_MORE } from "@/config/navigation";
import { openInstallHelp } from "@/components/shell/install-prompt";
import { logOutEverywhere } from "@/lib/live/session-actions";
import { formatHeight, positionLabel } from "@/lib/domain";
import { profileCompletion } from "@/lib/logic/completion";
import { headlineStats, statGroupFor } from "@/lib/stats";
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

      <SeasonStatsCard />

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
        <Row href="/athlete/profile" icon={<UserRound />} title="Edit profile" sub="Number, position, size, cell, film, GPA" right={<ChevronRight className="size-5 text-subtle" aria-hidden />} />
        <Row href="/athlete/stats" icon={<BarChart3 />} title="Season stats" sub="Update your numbers anytime" right={<ChevronRight className="size-5 text-subtle" aria-hidden />} />
        <Row href="/athlete/settings#account" icon={<AtSign />} title="Email & password" sub={user.email} right={<ChevronRight className="size-5 text-subtle" aria-hidden />} />
        <Row href="/athlete/notifications" icon={<Bell />} title="Notifications" right={unread ? <span className="rounded-full bg-danger px-2 text-sm font-bold text-white">{unread}</span> : <ChevronRight className="size-5 text-subtle" aria-hidden />} />
        <Row href="/athlete/settings" icon={<Settings />} title="Settings" right={<ChevronRight className="size-5 text-subtle" aria-hidden />} />
        <Row onClick={openInstallHelp} icon={<Smartphone />} title="Add to Home Screen" right={<ChevronRight className="size-5 text-subtle" aria-hidden />} />
        <Row onClick={async () => { await logOutEverywhere(); router.push("/"); }} icon={<LogOut />} title="Log out" />
      </div>

      <section>
        <SectionTitle>More</SectionTitle>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="me-more">
          {ATHLETE_MORE.map((m) => {
            const Icon = m.icon;
            return m.href ? (
              <Link key={m.label} href={m.href} className="flex items-center gap-3 rounded-2xl bg-surface-2 px-4 py-3 text-ink hover:bg-surface-3">
                <Icon className="size-5 shrink-0 text-primary-text" aria-hidden />
                <span className="text-sm font-semibold">{m.label}</span>
              </Link>
            ) : (
              <div key={m.label} className="flex items-center gap-3 rounded-2xl bg-surface-2 px-4 py-3 text-muted">
                <Icon className="size-5 shrink-0" aria-hidden />
                <span className="text-sm font-semibold">{m.label} <span className="font-normal">· soon</span></span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function SeasonStatsCard() {
  const { athlete } = useAthleteConsole();
  const saved = athlete.athletic.seasonStats;
  const group = statGroupFor(athlete.basic.primaryPosition);
  const top = saved ? headlineStats(group, saved.values) : [];
  return (
    <section className="rounded-2xl bg-surface-2 p-5" data-testid="season-stats-card">
      <div className="flex items-center justify-between gap-3">
        <p className="font-display text-xl font-bold uppercase text-ink">{saved ? `${saved.season} season` : "Season stats"}</p>
        <PillLink href="/athlete/stats" size="md" tone={saved ? "outline" : "primary"}>{saved ? "Update" : "Add stats"}</PillLink>
      </div>
      {top.length ? (
        <div className="mt-4 grid grid-cols-3 gap-2">
          {top.map((t) => (
            <div key={t.label}>
              <p className="stat-number text-ink">{t.value}</p>
              <p className="mt-1 text-[0.75rem] font-bold uppercase tracking-wider text-muted">{t.label}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-1 text-sm text-muted">Coaches want numbers. Add yours in a minute.</p>
      )}
    </section>
  );
}
