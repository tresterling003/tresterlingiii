"use client";

import { DevStatusBadge } from "@/components/modules/module-preview";
import { PageHeader } from "@/components/ui/page-header";
import { useAthleteConsole } from "@/components/shell/console";
import { useToday } from "@/lib/data/hooks";
import { TrackerBoard } from "./tracker-view";

export function AthleteTracker() {
  const { state, athlete } = useAthleteConsole();
  const today = useToday();
  const contacts = state.contacts.filter((c) => c.athleteId === athlete.id);
  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Phase 3 preview"
        title="Recruiting Tracker"
        description="Every school you're communicating with, the status of each relationship, and your next step."
        actions={<DevStatusBadge status="In Development" />}
      />
      <div className="mb-4 rounded-md border border-line bg-surface px-4 py-3 text-[0.8125rem] text-muted shadow-1">
        <span className="font-semibold text-ink">Preview:</span> browse your sample records as a list, table or pipeline and open any school for details. Adding schools, logging calls and messages, scheduling follow-ups and duplicate prevention arrive in Phase 3.
      </div>
      <TrackerBoard contacts={contacts} today={today} />
    </div>
  );
}
