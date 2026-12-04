"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { ArrowUp, Repeat } from "lucide-react";
import { api } from "@/lib/client";
import { matchTargets, matchTopic, SWAP_INTENT } from "@/program/swap-match";
import type { SwapTarget } from "@/program/swaps";

type Opt =
  | { kind: "topic"; id: string; label: string }
  | { kind: "pick"; id: string; label: string }
  | { kind: "swap"; from: string; to: string | null; label: string; best?: boolean };
type Msg = { from: "me" | "coach"; text: string; options?: Opt[] };

export function CoachChat({ topics, replies, targets }: { topics: { id: string; label: string }[]; replies: Record<string, string>; targets: SwapTarget[] }) {
  const router = useRouter();
  const [thread, setThread] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const byId = new Map(targets.map((t) => [t.id, t]));
  const nameOf = (id: string) => byId.get(id)?.name ?? targets.flatMap((t) => t.candidates).find((c) => c.id === id)?.name ?? id;
  const swapped = targets.filter((t) => t.current);

  useEffect(() => {
    if (thread.length) end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [thread.length]);

  const add = (...m: Msg[]) => setThread((th) => [...th, ...m]);

  function pickList(): Opt[] {
    const withGear = targets.filter((t) => t.gear.length);
    return [...withGear, ...targets.filter((t) => !t.gear.length)].slice(0, 10).map((t) => ({ kind: "pick", id: t.id, label: t.name }));
  }

  function offer(t: SwapTarget): Msg {
    const opts: Opt[] = t.candidates
      .filter((c) => c.id !== t.current)
      .map((c) => ({ kind: "swap", from: t.id, to: c.id, label: c.name, best: c.best }));
    if (t.current) opts.push({ kind: "swap", from: t.id, to: null, label: `Put ${t.name} back` });
    const where = `${t.uses} workout${t.uses === 1 ? "" : "s"}`;
    return {
      from: "coach",
      text: t.current
        ? `${t.name} is already swapped for ${nameOf(t.current)} (${where}). Pick a different one or put it back:`
        : `${t.name} is in ${where} of your program. Swap it for one of these. Same sets and effort, adjusted to fit. The highlighted ones are the closest match:`,
      options: opts,
    };
  }

  function askWhich(): Msg {
    return { from: "coach", text: "What do you need to replace? Tell me what you don't have (\"no SkiErg\", \"no sled\", \"no barbell\") or pick one:", options: pickList() };
  }

  function send(raw: string) {
    const msg = raw.trim();
    if (!msg) return;
    setText("");
    const me: Msg = { from: "me", text: msg };
    const hits = matchTargets(msg, targets);
    if (hits.length) {
      add(me, ...(hits.length > 1 ? [{ from: "coach" as const, text: `Found ${hits.length} in your program that use that.` }] : []), ...hits.slice(0, 5).map(offer));
      return;
    }
    const topic = matchTopic(msg);
    if (topic && replies[topic]) return add(me, { from: "coach", text: replies[topic] });
    if (SWAP_INTENT.test(msg)) return add(me, { ...askWhich(), text: "I couldn't find that in your program. Which exercise is it? Pick one or type its name:" });
    add(me, {
      from: "coach",
      text: "I can help with these. If you're missing equipment, tell me what (\"no SkiErg\") and I'll swap it out of every workout.",
      options: [...topics.map((t) => ({ kind: "topic" as const, id: t.id, label: t.label })), { kind: "pick", id: "", label: "Swap an exercise" }],
    });
  }

  async function choose(o: Opt) {
    if (o.kind === "topic") return add({ from: "me", text: o.label }, { from: "coach", text: replies[o.id] });
    if (o.kind === "pick") {
      if (!o.id) return add({ from: "me", text: o.label }, askWhich());
      const t = byId.get(o.id);
      return t && add({ from: "me", text: o.label }, offer(t));
    }
    if (busy) return;
    setBusy(true);
    const t = byId.get(o.from);
    add({ from: "me", text: o.to ? `Use ${o.label}` : o.label });
    try {
      await api("/api/swaps", "POST", { from: o.from, to: o.to });
      add({
        from: "coach",
        text: o.to
          ? `Done. ${o.label} replaces ${nameOf(o.from)} in all ${t?.uses ?? ""} workouts, starting now. You can change it back any time under "Your swaps".`
          : `${nameOf(o.from)} is back in your program.`,
      });
      router.refresh();
    } catch (e) {
      add({ from: "coach", text: `That didn't save: ${(e as Error).message}` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="space-y-2">
        {thread.map((m, i) => (
          <div key={i} className={clsx("rise", m.from === "me" && "flex justify-end")}>
            <div className={clsx("max-w-[85%] rounded-2xl px-4 py-3 text-sm", m.from === "me" ? "bg-volt text-bg font-semibold" : "bg-raised")}>{m.text}</div>
            {m.options && (
              <div className="flex flex-wrap gap-2 mt-2">
                {m.options.map((o, j) => (
                  <button key={j} disabled={busy} onClick={() => choose(o)} className={clsx("chip !py-2 !px-3.5 pressable text-left", o.kind === "swap" && o.best && "!bg-volt/15 ring-1 ring-volt/60")}>
                    {o.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="flex flex-wrap gap-2 mt-3">
        {topics.map((t) => (
          <button key={t.id} onClick={() => choose({ kind: "topic", id: t.id, label: t.label })} className="chip !py-2 !px-3.5 pressable">{t.label}</button>
        ))}
        <button onClick={() => choose({ kind: "pick", id: "", label: "Swap an exercise" })} className="chip !py-2 !px-3.5 pressable"><Repeat size={13} /> Swap an exercise</button>
      </div>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <input className="field flex-1" value={text} onChange={(e) => setText(e.target.value)} placeholder='Message your coach, e.g. "no SkiErg"' aria-label="Message your coach" enterKeyHint="send" />
        <button type="submit" aria-label="Send" disabled={!text.trim()} className="btn btn-primary w-12 shrink-0"><ArrowUp size={20} /></button>
      </form>

      {swapped.length > 0 && (
        <div className="card mt-4 p-4">
          <div className="eyebrow">Your swaps</div>
          <ul className="mt-2 divide-y divide-line">
            {swapped.map((t) => (
              <li key={t.id} className="py-2.5 flex items-center gap-3 text-sm">
                <span className="flex-1"><span className="text-muted line-through">{t.name}</span> → <span className="font-semibold">{nameOf(t.current!)}</span> <span className="text-faint">· {t.uses} workouts</span></span>
                <button disabled={busy} onClick={() => choose({ kind: "swap", from: t.id, to: null, label: `Put ${t.name} back` })} className="chip pressable">Undo</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
