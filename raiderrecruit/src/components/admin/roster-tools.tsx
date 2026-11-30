"use client";

import { Check, Copy, KeyRound, RefreshCw, Trash2, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { useConsole } from "@/components/shell/console";
import { copyText } from "@/components/email/shared";
import { addAthlete, removeAthlete, removeCoach } from "@/lib/data/program-actions";
import { useToday } from "@/lib/data/hooks";
import { useAppMode } from "@/lib/demo/use-store";
import { POSITIONS } from "@/lib/domain";
import { liveRegenerateCode } from "@/lib/live/client";
import { athleteRows } from "@/lib/logic/program-stats";
import type { DemoState, DemoUser, PositionCode } from "@/lib/types";

export function joinLink(code: string): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/?join=${encodeURIComponent(code)}`;
}

/** A value with a Copy button. */
export function CopyField({ label, value, testId }: { label: string; value: string; testId?: string }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  return (
    <div className="min-w-0">
      <p className="mb-1 text-[0.75rem] font-semibold uppercase tracking-wide text-muted">{label}</p>
      <div className="flex items-center gap-2 rounded-md border border-line bg-surface-2 py-1.5 pl-3 pr-1.5">
        <code className="min-w-0 flex-1 truncate text-sm text-ink" data-testid={testId}>{value}</code>
        <Button
          size="sm"
          variant={copied ? "secondary" : "primary"}
          onClick={async () => {
            const ok = await copyText(value);
            setCopied(ok);
            toast(ok ? `${label} copied` : "Couldn't copy. Select it and copy.", ok ? "success" : "error");
            if (ok) window.setTimeout(() => setCopied(false), 2000);
          }}
        >
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}{copied ? "Copied" : "Copy"}
        </Button>
      </div>
    </div>
  );
}

const thisYear = () => new Date().getFullYear();

export function AddPlayerSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useConsole();
  const mode = useAppMode();
  const [f, setF] = useState({ firstName: "", lastName: "", gradYear: "", position: "", email: "" });
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<{ name: string; code: string } | null>(null);
  const reset = () => { setF({ firstName: "", lastName: "", gradYear: "", position: "", email: "" }); setError(null); setAdded(null); };
  const close = () => { reset(); onClose(); };
  const years = Array.from({ length: 5 }, (_, i) => thisYear() + (new Date().getMonth() >= 7 ? 1 : 0) + i);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const r = addAthlete(user.id, { firstName: f.firstName, lastName: f.lastName, gradYear: f.gradYear ? Number(f.gradYear) : null, position: f.position as PositionCode | "", email: f.email });
    if (!r.ok) return setError(r.error);
    setAdded({ name: `${f.firstName} ${f.lastName}`.trim(), code: r.inviteCode });
  };

  return (
    <Sheet open={open} onClose={close} title={added ? "Player added" : "Add a player"} description={added ? undefined : "They'll get a personal link to set up their login."}>
      <div className="space-y-4 px-5 py-4">
        {added ? (
          <div className="space-y-4" data-testid="player-added">
            <p className="text-sm text-ink"><span className="font-semibold">{added.name}</span> is on your roster. Send them this link (text it or post it in the team chat). It works once.</p>
            {mode === "live" ? <CopyField label="Invite link" value={joinLink(added.code)} testId="invite-link" /> : <p className="rounded-md bg-surface-2 p-3 text-sm text-muted">In the demo, invite links don&apos;t work. In the real app they let the player create their login.</p>}
            <div className="flex gap-2">
              <Button variant="secondary" onClick={reset}><UserPlus aria-hidden />Add another</Button>
              <Button onClick={close}>Done</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-4" data-testid="add-player-form">
            <div className="grid grid-cols-2 gap-3">
              <Field label="First name" htmlFor="ap-first"><Input id="ap-first" value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} /></Field>
              <Field label="Last name" htmlFor="ap-last"><Input id="ap-last" value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Class of" htmlFor="ap-year" optional>
                <Select id="ap-year" value={f.gradYear} onChange={(e) => setF({ ...f, gradYear: e.target.value })}>
                  <option value="">—</option>
                  {years.map((y) => <option key={y} value={y}>{y}</option>)}
                </Select>
              </Field>
              <Field label="Position" htmlFor="ap-pos" optional>
                <Select id="ap-pos" value={f.position} onChange={(e) => setF({ ...f, position: e.target.value })}>
                  <option value="">—</option>
                  {POSITIONS.map((p) => <option key={p.code} value={p.code}>{p.code} · {p.label}</option>)}
                </Select>
              </Field>
            </div>
            <Field label="Their email" htmlFor="ap-email" optional hint="Just for your records. They choose their login when they join.">
              <Input id="ap-email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
            </Field>
            {error ? <p role="alert" className="text-sm font-semibold text-danger">{error}</p> : null}
            <Button type="submit" className="w-full" data-testid="add-player-submit"><UserPlus aria-hidden />Add player</Button>
          </form>
        )}
      </div>
    </Sheet>
  );
}

/** Team code + coach code, with links and a way to change them (live mode). */
export function JoinCodesPanel({ compact = false }: { compact?: boolean }) {
  const { state, user } = useConsole();
  const mode = useAppMode();
  const toast = useToast();
  const [busy, setBusy] = useState<"join" | "coach" | null>(null);
  if (mode !== "live") {
    return <p className="text-sm text-muted">In the real app, players join with a team code and coaches with a coach code. The demo doesn&apos;t use codes.</p>;
  }
  const regenerate = async (which: "join" | "coach") => {
    setBusy(which);
    const r = await liveRegenerateCode(which);
    setBusy(null);
    toast(r.ok ? "New code made. The old one no longer works." : r.error ?? "Couldn't change it.", r.ok ? "success" : "error");
  };
  const join = state.program?.joinCode ?? "";
  const coach = state.program?.coachCode ?? "";
  return (
    <div className="space-y-4" data-testid="join-codes">
      <div className="space-y-2">
        <CopyField label="Team code (players)" value={join} testId="team-code" />
        <CopyField label="Team link (players)" value={joinLink(join)} />
        {!compact ? <Button variant="ghost" size="sm" onClick={() => regenerate("join")} disabled={busy !== null}><RefreshCw aria-hidden />New team code</Button> : null}
      </div>
      {!compact ? (
        <div className="space-y-2 border-t border-line pt-4">
          <CopyField label="Coach code (assistant coaches only)" value={coach} testId="coach-code" />
          <p className="text-[0.8125rem] text-muted">Anyone with the coach code can see every player&apos;s information. Share it only with your staff.</p>
          <Button variant="ghost" size="sm" onClick={() => regenerate("coach")} disabled={busy !== null || !user.isOwner}><RefreshCw aria-hidden />New coach code</Button>
        </div>
      ) : null}
    </div>
  );
}

export function TeamCodeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Invite your team" description="Share the code or link. Players create their own login and show up on your roster.">
      <div className="px-5 py-4"><JoinCodesPanel compact /></div>
    </Sheet>
  );
}

export function CoachesPanel() {
  const { state, user } = useConsole();
  const toast = useToast();
  const coaches = state.users.filter((u) => u.role === "coordinator");
  return (
    <ul className="divide-y divide-line" data-testid="coaches">
      {coaches.map((c: DemoUser) => (
        <li key={c.id} className="flex items-center gap-3 py-2.5">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-ink">{c.displayName}{c.id === user.id ? " (you)" : ""}</span>
            <span className="block truncate text-[0.8125rem] text-muted">{c.isOwner ? "Head of program" : c.title ?? "Coach"} · {c.email}</span>
          </span>
          {user.isOwner && !c.isOwner ? (
            <Button variant="ghost" size="sm" onClick={() => { const r = removeCoach(user.id, c.id); toast(r.ok ? `Removed ${c.displayName}` : r.error, r.ok ? "success" : "error"); }}>
              <Trash2 aria-hidden />Remove
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function RemovePlayer({ athleteId, name }: { athleteId: string; name: string }) {
  const { user } = useConsole();
  const router = useRouter();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  if (!confirm) return <Button variant="danger" size="sm" onClick={() => setConfirm(true)} data-testid="remove-player"><Trash2 aria-hidden />Remove player</Button>;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-danger/30 bg-danger-soft p-3">
      <span className="mr-auto text-sm font-medium text-danger">Remove {name} and all of their data (profile, schools, emails)? This can&apos;t be undone.</span>
      <Button variant="ghost" size="sm" onClick={() => setConfirm(false)}>Cancel</Button>
      <Button
        variant="danger"
        size="sm"
        data-testid="confirm-remove-player"
        onClick={() => {
          const r = removeAthlete(user.id, athleteId);
          if (!r.ok) return toast(r.error, "error");
          toast(`Removed ${name}`, "info");
          router.push("/coordinator/athletes");
        }}
      >
        Remove
      </Button>
    </div>
  );
}

export function InviteLinkFor({ u }: { u: DemoUser | undefined }) {
  const mode = useAppMode();
  if (!u || u.joined !== false || !u.inviteCode) return null;
  return (
    <div className="space-y-2 rounded-md border border-warning/30 bg-warning-soft p-3" data-testid="pending-invite">
      <p className="flex items-center gap-2 text-sm font-semibold text-ink"><KeyRound className="size-4 text-warning" aria-hidden />Hasn&apos;t joined yet</p>
      {mode === "live" ? <CopyField label="Their invite link" value={joinLink(u.inviteCode)} /> : <p className="text-[0.8125rem] text-muted">In the real app you&apos;d send them their invite link.</p>}
    </div>
  );
}

/** Roster as a spreadsheet (CSV) for the coordinator. */
export function downloadRosterCsv(state: DemoState, today: string) {
  const rows = athleteRows(state, today);
  const head = ["Name", "Class", "Position", "Email", "Joined", "Profile %", "Schools", "Contacted", "Replies", "Offers", "Emails sent", "GPA", "Hudl", "Season stats"];
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = rows.map((r) => {
    const u = state.users.find((x) => x.id === r.athlete.userId);
    const sent = state.emails.filter((e) => e.athleteId === r.athlete.id && e.status === "sent_manual").length;
    return [
      r.name, r.athlete.basic.gradYear ?? "", r.athlete.basic.primaryPosition, u?.email ?? "", u?.joined === false ? "No" : "Yes", r.completion,
      r.summary.total, r.summary.contacted, r.summary.responses, r.summary.offers, sent, r.athlete.academic.gpa ?? "", r.athlete.recruiting.hudlUrl, r.athlete.athletic.stats,
    ].map(esc).join(",");
  });
  const blob = new Blob([[head.join(","), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `roster-${today}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function useRosterExport() {
  const { state } = useConsole();
  const today = useToday();
  return () => downloadRosterCsv(state, today);
}
