"use client";
import { useState } from "react";
import clsx from "clsx";

export function CoachChat({ topics, replies }: { topics: { id: string; label: string }[]; replies: Record<string, string> }) {
  const [thread, setThread] = useState<{ from: "me" | "coach"; text: string }[]>([]);
  return (
    <div>
      <div className="space-y-2">
        {thread.map((m, i) => (
          <div key={i} className={clsx("max-w-[85%] rounded-2xl px-4 py-3 text-sm rise", m.from === "me" ? "ml-auto bg-volt text-bg font-semibold" : "bg-raised")}>{m.text}</div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 mt-3">
        {topics.map((t) => (
          <button key={t.id} onClick={() => setThread((th) => [...th, { from: "me", text: t.label }, { from: "coach", text: replies[t.id] }])} className="chip !py-2 !px-3.5 pressable">{t.label}</button>
        ))}
      </div>
    </div>
  );
}
