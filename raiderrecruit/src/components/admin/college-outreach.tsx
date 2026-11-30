"use client";

import { Check, Copy, Download, ExternalLink, FileSpreadsheet, Mail, School, Send, Star, Users } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { GmailButton } from "@/components/email/gmail-button";
import { copyText } from "@/components/email/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/misc";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { useToast } from "@/components/ui/toast";
import { useConsole } from "@/components/shell/console";
import { logCollegeOutreach } from "@/lib/data/program-actions";
import { useToday } from "@/lib/data/hooks";
import { formatDate, timeAgo } from "@/lib/dates";
import { DIVISIONS } from "@/lib/domain";
import { athleteGrade } from "@/lib/logic/stage";
import {
  DEFAULT_TRAITS, MAX_TRAITS, TRAITS, classLabel, divisionLabel, mailto, mailtoBcc, prospectEmail, prospectSheet, recipientsFor, recommendEmail,
  type DraftEmail, type Recipient, type Sender,
} from "@/lib/outreach/college";
import type { Athlete, Division, GradeLevel } from "@/lib/types";
import { cn } from "@/lib/utils";
import { downloadXlsx } from "@/lib/xlsx";
import { GradePicker } from "./publish-tools";

type Kind = "recommend" | "prospects";
const nameOf = (a: Athlete) => `${a.basic.firstName} ${a.basic.lastName}`.trim() || "Unnamed player";
const hasFilm = (a: Athlete) => !!(a.recruiting.highlightUrl || a.recruiting.hudlUrl);

function Step({ n, title, children, action }: { n: number; title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <Panel className="mb-5">
      <PanelHeader title={<span className="inline-flex items-center gap-2"><span className="grid size-6 place-items-center rounded-full bg-primary text-[0.75rem] font-bold text-primary-fg">{n}</span>{title}</span>} action={action} />
      <PanelBody>{children}</PanelBody>
    </Panel>
  );
}

/**
 * Coach to college coaches: recommend a player, or send the prospect list
 * with the Excel sheet. One email per coach (or one BCC email to all), sent
 * from the coach's own email. Logging it tells each player where they went.
 */
export function CollegeOutreachAdmin() {
  const { state, user } = useConsole();
  const today = useToday();
  const toast = useToast();
  const params = useSearchParams();
  const sender: Sender = { name: user.displayName, title: user.title || "Recruiting Coordinator", email: user.email };

  const [kind, setKind] = useState<Kind>(params.get("kind") === "prospects" ? "prospects" : "recommend");
  const players = useMemo(() => [...state.athletes].sort((a, b) => (a.basic.gradYear ?? 9999) - (b.basic.gradYear ?? 9999) || a.basic.lastName.localeCompare(b.basic.lastName)), [state.athletes]);
  const [playerId, setPlayerId] = useState<string>(params.get("player") ?? "");
  const player = players.find((a) => a.id === playerId) ?? null;
  const [picked, setPicked] = useState<string[]>([]);
  const [grades, setGrades] = useState<GradeLevel[]>([]);
  const [onlyFilm, setOnlyFilm] = useState(false);

  const shownPlayers = players.filter((a) => (!grades.length || (() => { const g = athleteGrade(a, today); return g !== null && grades.includes(g); })()) && (!onlyFilm || hasFilm(a)));
  const team = kind === "recommend" ? (player ? [player] : []) : players.filter((a) => picked.includes(a.id));

  // Colleges: the College Database, plus schools already on players' lists.
  const recipients = useMemo<Recipient[]>(() => {
    if (kind === "recommend") return player ? recipientsFor(state.colleges, player.basic.primaryPosition, state.contacts.filter((c) => c.athleteId === player.id)) : [];
    return recipientsFor(state.colleges, "", state.contacts.filter((c) => picked.includes(c.athleteId)));
  }, [kind, player, picked, state.colleges, state.contacts]);
  const [division, setDivision] = useState<Division | "all">("all");
  const [q, setQ] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [coachPick, setCoachPick] = useState<Record<string, string>>({});
  const withCoach = (r: Recipient): Recipient => {
    const email = coachPick[r.key];
    const s = email ? r.staff.find((x) => x.email === email) : undefined;
    return s ? { ...r, coachName: s.name, coachTitle: s.title, email: s.email ?? "" } : r;
  };
  const shownRecipients = recipients.filter((r) => (division === "all" || r.division === division) && (!q.trim() || r.school.toLowerCase().includes(q.trim().toLowerCase())));
  const selected = recipients.filter((r) => chosen.includes(r.key) && r.email).map(withCoach);

  const [traits, setTraits] = useState<string[]>(DEFAULT_TRAITS);
  const [note, setNote] = useState("");
  const [includeGpa, setIncludeGpa] = useState(false);
  const [sent, setSent] = useState<string[]>([]);
  const [previewKey, setPreviewKey] = useState<string>("");

  const draftFor = (r: Recipient | null): DraftEmail | null => {
    if (kind === "recommend") return player && r ? recommendEmail(player, r, sender, { traits, note, includeGpa }) : null;
    return team.length ? prospectEmail(team, r, sender, { note }) : null;
  };
  const preview = draftFor(selected.find((r) => r.key === previewKey) ?? selected[0] ?? null);
  const group = kind === "prospects" ? draftFor(null) : null;
  const ready = team.length > 0 && selected.length > 0;
  // One email to everyone (BCC) can't use each coach's name.
  const groupBody = kind === "recommend" ? (player ? recommendEmail(player, { coachName: "", email: "", school: "" }, sender, { traits, note, includeGpa }).body : "") : group?.body ?? "";

  const switchKind = (k: Kind) => { setKind(k); setChosen([]); setSent([]); setCoachPick({}); };
  const copy = async (text: string, what: string) => toast((await copyText(text)) ? `${what} copied` : "Couldn't copy. Select it and copy.", "success");
  const downloadSheet = () => {
    if (!team.length) return;
    downloadXlsx(`Sunnyvale-prospects-${classLabel(team).replace(/[^\w]+/g, "-")}`, prospectSheet(team, sender, { includeGpa, today }));
    toast("Prospect sheet downloaded. Attach it to your emails.");
  };
  const log = () => {
    const to = sent.length ? selected.filter((r) => sent.includes(r.key)) : selected;
    const r = logCollegeOutreach(user.id, {
      kind,
      athleteIds: team.map((a) => a.id),
      recipients: to.map((x) => ({ school: x.school, coachName: x.coachName, email: x.email })),
      subject: (draftFor(to[0] ?? null) ?? { subject: "" }).subject,
    });
    if (!r.ok) return toast(r.error, "error");
    toast(`Logged ${to.length} college${to.length === 1 ? "" : "s"}. ${team.length === 1 ? nameOf(team[0]!) : `${team.length} players`} notified.`);
    setSent([]); setChosen([]);
  };

  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow="Recruiting data" title="Send to Colleges" description="Recommend a player or send your prospect list to college coaches. The app writes every email and builds the Excel sheet; you send from your own email." />

      <Step n={1} title="What are you sending?">
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="What are you sending">
          {([
            { id: "recommend", icon: <Star />, title: "Recommend a player", sub: "One player, to the coaches who'd want them. Goes to each school's position coach." },
            { id: "prospects", icon: <FileSpreadsheet />, title: "Send our prospect list", sub: "Several players plus an Excel prospect sheet. Goes to each school's recruiting coordinator." },
          ] as const).map((o) => (
            <button key={o.id} type="button" role="radio" aria-checked={kind === o.id} onClick={() => switchKind(o.id)} data-testid={`kind-${o.id}`}
              className={cn("flex gap-3 rounded-lg border p-4 text-left transition-colors [&_svg]:size-5", kind === o.id ? "border-primary bg-primary-soft text-primary-soft-fg" : "border-line hover:bg-surface-2")}>
              <span className="mt-0.5 shrink-0">{o.icon}</span>
              <span><span className="block font-semibold text-ink">{o.title}</span><span className="block text-sm text-muted">{o.sub}</span></span>
            </button>
          ))}
        </div>
      </Step>

      <Step n={2} title={kind === "recommend" ? "Which player?" : `Which players? (${picked.length})`}>
        {!players.length ? <EmptyState icon={<Users />} title="No players yet">Add players from Athletes first.</EmptyState> : kind === "recommend" ? (
          <div className="space-y-3">
            <Select aria-label="Player" value={playerId} onChange={(e) => { setPlayerId(e.target.value); setChosen([]); setCoachPick({}); }} data-testid="pick-player" className="max-w-md">
              <option value="">Pick a player</option>
              {players.map((a) => <option key={a.id} value={a.id}>{nameOf(a)} · {a.basic.gradYear ?? "?"} {a.basic.primaryPosition}</option>)}
            </Select>
            {player ? (
              <p className="text-sm text-muted">
                {[player.basic.primaryPosition, player.basic.gradYear ? `Class of ${player.basic.gradYear}` : null, player.athletic.heightIn !== null ? `${Math.floor(player.athletic.heightIn / 12)}'${player.athletic.heightIn % 12}"` : null, player.athletic.weightLb ? `${player.athletic.weightLb} lb` : null].filter(Boolean).join(" · ")}
                {hasFilm(player) ? <Badge tone="success" className="ml-2">Film</Badge> : <Badge tone="warning" className="ml-2">No film yet</Badge>}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <GradePicker value={grades} onChange={setGrades} />
              <label className="flex items-center gap-2 text-sm text-ink"><input type="checkbox" className="size-4" checked={onlyFilm} onChange={(e) => setOnlyFilm(e.target.checked)} />Only players with film</label>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => setPicked([...new Set([...picked, ...shownPlayers.map((a) => a.id)])])} data-testid="select-shown-players">Select all shown ({shownPlayers.length})</Button>
              {picked.length ? <Button size="sm" variant="ghost" onClick={() => setPicked([])}>Clear</Button> : null}
            </div>
            <ul className="max-h-72 divide-y divide-line overflow-y-auto rounded-md border border-line">
              {shownPlayers.map((a) => (
                <li key={a.id}>
                  <label className="flex items-center gap-3 px-3 py-2 text-sm">
                    <input type="checkbox" className="size-4" checked={picked.includes(a.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, a.id] : picked.filter((x) => x !== a.id))} />
                    <span className="min-w-0 flex-1 font-medium text-ink">{nameOf(a)}</span>
                    <span className="text-muted">{a.basic.gradYear ?? ""} {a.basic.primaryPosition}</span>
                    {hasFilm(a) ? <Badge tone="success">Film</Badge> : null}
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Step>

      <Step n={3} title={`Which colleges? (${chosen.filter((k) => recipients.some((r) => r.key === k && r.email)).length})`}>
        {!team.length ? <p className="text-sm text-muted">Pick {kind === "recommend" ? "a player" : "players"} first.</p> : !recipients.length ? (
          <EmptyState icon={<School />} title="No colleges to send to yet" action={<Link href="/coordinator/colleges" className="font-semibold text-primary-text hover:underline">Add colleges</Link>}>Add schools in College Database. Their current staff and emails come from each school&apos;s official site.</EmptyState>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search schools" aria-label="Search schools" className="max-w-xs" />
              {(["all", ...DIVISIONS.map((d) => d.id)] as const).filter((d) => d === "all" || recipients.some((r) => r.division === d)).map((d) => (
                <button key={d} type="button" aria-pressed={division === d} onClick={() => setDivision(d)} className={cn("h-8 rounded-md border px-3 text-[0.8125rem] font-semibold", division === d ? "border-primary bg-primary-soft text-primary-soft-fg" : "border-line text-muted")}>{d === "all" ? "All" : divisionLabel(d)}</button>
              ))}
              <Button size="sm" variant="secondary" onClick={() => setChosen([...new Set([...chosen, ...shownRecipients.filter((r) => r.email).map((r) => r.key)])])} data-testid="select-all-colleges">Select all with email</Button>
              {chosen.length ? <Button size="sm" variant="ghost" onClick={() => setChosen([])}>Clear</Button> : null}
            </div>
            <ul className="max-h-96 divide-y divide-line overflow-y-auto rounded-md border border-line" data-testid="college-recipients">
              {shownRecipients.map((r0) => {
                const r = withCoach(r0);
                return (
                  <li key={r.key} className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-sm">
                    <input type="checkbox" className="size-4" aria-label={r.school} disabled={!r.email} checked={chosen.includes(r.key)} onChange={(e) => setChosen(e.target.checked ? [...chosen, r.key] : chosen.filter((x) => x !== r.key))} />
                    <span className="min-w-40 flex-1">
                      <span className="font-semibold text-ink">{r.school}</span>
                      {r.division ? <span className="ml-2 text-muted">{divisionLabel(r.division)}</span> : null}
                      {r.source === "player" ? <Badge tone="primary" className="ml-2">{kind === "recommend" && player ? `On ${player.basic.firstName}'s list` : "On a player's list"}</Badge> : null}
                    </span>
                    {r.email ? (
                      r0.staff.length > 1 ? (
                        <Select aria-label={`Coach at ${r.school}`} value={r.email} onChange={(e) => setCoachPick({ ...coachPick, [r.key]: e.target.value })} className="h-9 max-w-72 text-sm">
                          {r0.staff.map((s) => <option key={s.email} value={s.email}>{s.name} · {s.title}</option>)}
                        </Select>
                      ) : <span className="text-muted">{r.coachName} · {r.coachTitle}</span>
                    ) : <span className="text-subtle">No coach email on file</span>}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </Step>

      <Step n={4} title="A few details">
        <div className="space-y-4">
          {kind === "recommend" ? (
            <div>
              <p className="mb-1.5 text-sm font-semibold text-ink">What makes {player?.basic.firstName || "this player"} stand out? <span className="font-normal text-subtle">Pick up to {MAX_TRAITS}</span></p>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Strengths">
                {TRAITS.map((t) => {
                  const on = traits.includes(t.id);
                  return (
                    <button key={t.id} type="button" aria-pressed={on} data-testid={`trait-${t.id}`} onClick={() => setTraits(on ? traits.filter((x) => x !== t.id) : [...traits, t.id].slice(-MAX_TRAITS))}
                      className={cn("inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold", on ? "bg-primary text-primary-fg" : "bg-surface-3 text-ink")}>
                      {on ? <Check className="size-3.5" aria-hidden /> : null}{t.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
          <Field label="Add a line of your own" htmlFor="co-note" optional hint={kind === "recommend" ? "e.g. Started every game as a sophomore." : "e.g. Our testing day is March 14 if you'd like to come by."}>
            <Input id="co-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
          </Field>
          <label className="flex items-start gap-2 text-sm text-ink">
            <input type="checkbox" className="mt-0.5 size-4" checked={includeGpa} onChange={(e) => setIncludeGpa(e.target.checked)} data-testid="include-gpa" />
            <span>Include GPA {kind === "prospects" ? "on the sheet" : "in the email"}<span className="block text-muted">Players were told their academics are private. Get their OK first.</span></span>
          </label>
        </div>
      </Step>

      <Step n={5} title="Send" action={ready ? <Badge tone="primary">{selected.length} email{selected.length === 1 ? "" : "s"}</Badge> : null}>
        {!ready ? <p className="text-sm text-muted">Pick {team.length ? "colleges" : kind === "recommend" ? "a player and colleges" : "players and colleges"} above.</p> : (
          <div className="space-y-5" data-testid="send-step">
            {kind === "prospects" ? (
              <div className="flex flex-wrap items-center gap-3 rounded-md border border-primary/30 bg-primary-soft p-3.5">
                <FileSpreadsheet className="size-5 text-primary-soft-fg" aria-hidden />
                <p className="min-w-0 flex-1 text-sm text-primary-soft-fg"><span className="font-semibold">Prospect sheet ({team.length} players).</span> Download it, then attach it to your email.</p>
                <Button onClick={downloadSheet} data-testid="download-sheet"><Download aria-hidden />Download Excel sheet</Button>
              </div>
            ) : null}

            <div className="rounded-md border border-line p-3.5">
              <p className="mb-2 font-semibold text-ink">Fastest: one email to all {selected.length} coaches</p>
              <p className="mb-3 text-sm text-muted">Each coach is BCC&apos;d, so nobody sees the others. It starts &ldquo;{kind === "recommend" ? "Coach," : "Coaches,"}&rdquo; instead of each coach&apos;s name.</p>
              <div className="flex flex-wrap gap-2">
                <GmailButton compose={{ bcc: selected.map((r) => r.email), subject: (group ?? preview!).subject, body: groupBody }} testId="open-bcc-gmail" className="h-10 rounded-md bg-primary px-4 text-sm text-primary-fg hover:bg-primary-hover" />
                <a href={mailtoBcc(selected.map((r) => r.email), (group ?? preview!).subject, groupBody)} className="inline-flex h-10 items-center gap-1.5 rounded-md bg-surface-3 px-4 text-sm font-semibold text-ink hover:bg-line" data-testid="open-bcc"><Mail className="size-4" aria-hidden />Other email app</a>
                <Button variant="secondary" onClick={() => copy(selected.map((r) => r.email).join(", "), "Addresses")} data-testid="copy-addresses"><Copy aria-hidden />Copy all addresses</Button>
                <Button variant="secondary" onClick={() => copy(groupBody, "Message")}><Copy aria-hidden />Copy message</Button>
              </div>
            </div>

            <div>
              <p className="mb-2 font-semibold text-ink">Or one at a time, with each coach&apos;s name</p>
              <ul className="divide-y divide-line rounded-md border border-line" data-testid="outreach-emails">
                {selected.map((r) => {
                  const d = draftFor(r)!;
                  const done = sent.includes(r.key);
                  return (
                    <li key={r.key} className="flex flex-wrap items-center gap-2 px-3 py-2.5 text-sm">
                      <button type="button" onClick={() => setPreviewKey(r.key)} className={cn("min-w-40 flex-1 text-left", previewKey === r.key && "font-semibold")}>
                        <span className="block text-ink">{r.school}</span>
                        <span className="block text-muted">{r.coachName} · {r.email}</span>
                      </button>
                      <GmailButton compose={{ to: d.to, subject: d.subject, body: d.body }} onOpen={() => setSent((x) => [...new Set([...x, r.key])])} testId="open-one-gmail" className="h-9 rounded-md bg-surface-3 px-3 text-ink hover:bg-line">
                        <Mail aria-hidden />Gmail
                      </GmailButton>
                      <a href={mailto(d)} onClick={() => setSent((x) => [...new Set([...x, r.key])])} className="inline-flex h-9 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-muted hover:text-ink" title="Open in another email app"><ExternalLink className="size-4" aria-hidden />Other</a>
                      <Button size="sm" variant="ghost" onClick={() => copy(`To: ${d.to}\nSubject: ${d.subject}\n\n${d.body}`, "Email")}><Copy aria-hidden />Copy</Button>
                      <Button size="sm" variant={done ? "primary" : "secondary"} aria-pressed={done} onClick={() => setSent(done ? sent.filter((x) => x !== r.key) : [...sent, r.key])}>{done ? <><Check aria-hidden />Sent</> : "Mark sent"}</Button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {preview ? (
              <div className="overflow-hidden rounded-md border border-line" data-testid="outreach-preview">
                <p className="border-b border-line bg-surface-2 px-3.5 py-2 text-sm text-muted">Preview · To {preview.to || "each coach"}</p>
                <p className="border-b border-line px-3.5 py-2 font-semibold text-ink" data-testid="outreach-subject">{preview.subject}</p>
                <pre className="whitespace-pre-wrap px-3.5 py-3 font-sans text-sm leading-relaxed text-ink" data-testid="outreach-body">{preview.body}</pre>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <Button onClick={log} data-testid="log-outreach"><Send aria-hidden />I sent it{sent.length ? ` (${sent.length})` : ""}</Button>
              <p className="text-sm text-muted">Logs it here and tells {team.length === 1 ? nameOf(team[0]!) : "each player"} which colleges got their info.</p>
            </div>
          </div>
        )}
      </Step>

      <Panel>
        <PanelHeader title="Sent to colleges" />
        <PanelBody>
          {state.collegeOutreach.length ? (
            <ul className="divide-y divide-line text-sm" data-testid="outreach-history">
              {state.collegeOutreach.slice(0, 50).map((o) => {
                const names = o.athleteIds.map((id) => state.athletes.find((a) => a.id === id)).filter((a): a is Athlete => !!a).map(nameOf);
                return (
                  <li key={o.id} className="py-2.5">
                    <p className="font-semibold text-ink">{o.kind === "recommend" ? "Recommended" : "Prospect list"}: {names.slice(0, 3).join(", ")}{names.length > 3 ? ` +${names.length - 3}` : ""}</p>
                    <p className="text-muted">{o.recipients.length} college{o.recipients.length === 1 ? "" : "s"}: {o.recipients.slice(0, 4).map((r) => r.school).join(", ")}{o.recipients.length > 4 ? "…" : ""}</p>
                    <p className="text-[0.75rem] text-subtle">{o.sentBy} · {formatDate(o.sentAt.slice(0, 10), { month: "short", day: "numeric", year: "numeric" })} · {timeAgo(o.sentAt)}</p>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-sm text-muted">Nothing logged yet.</p>}
        </PanelBody>
      </Panel>
      <p className="mt-4 text-[0.75rem] text-subtle">RaiderRecruit doesn&apos;t send email. Everything opens in your own email app.</p>
    </div>
  );
}
