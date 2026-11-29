"use client";

import { ArrowRight, ClipboardCheck, UserPlus, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { DemoTag } from "@/components/ui/badge";
import { signInDemo, type DemoAccount } from "@/lib/data/actions";
import { useAppData } from "@/lib/data/hooks";
import { cn } from "@/lib/utils";

const ACCOUNTS: { id: DemoAccount; title: string; role: string; body: string; icon: ReactNode }[] = [
  { id: "athlete", title: "Demo Student-Athlete", role: "Marcus Reed · Junior WR (fictional)", body: "A junior with an active recruiting tracker, assignments and notifications.", icon: <UserRound /> },
  { id: "new_athlete", title: "Demo New Athlete", role: "Blank demo account", body: "Walk through athlete onboarding from the start.", icon: <UserPlus /> },
  { id: "coordinator", title: "Demo Recruiting Coordinator", role: "Administrator console", body: "Program oversight, athlete records and recruiting activity.", icon: <ClipboardCheck /> },
];

export function DemoAccess() {
  const router = useRouter();
  const data = useAppData();
  const [busy, setBusy] = useState<DemoAccount | null>(null);

  const enter = (account: DemoAccount) => {
    setBusy(account);
    const path = signInDemo(account);
    router.push(path);
  };

  const current = data.status === "ready" ? data.user : null;

  return (
    <div className="space-y-2.5">
      {current ? (
        <Link
          href={current.role === "coordinator" ? "/coordinator" : "/athlete"}
          className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-primary/40 bg-primary-soft px-4 py-3 text-sm font-semibold text-primary-soft-fg transition-colors hover:border-primary"
        >
          <span>Continue as {current.displayName}</span>
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      ) : null}
      {ACCOUNTS.map((a) => (
        <button
          key={a.id}
          type="button"
          onClick={() => enter(a.id)}
          disabled={busy !== null}
          data-testid={`demo-${a.id}`}
          className={cn(
            "group flex w-full items-center gap-3.5 rounded-lg border border-line bg-surface p-3.5 text-left shadow-1 transition-[border-color,box-shadow,transform] duration-150",
            "hover:border-primary/60 hover:shadow-2 focus-visible:border-primary disabled:opacity-60",
            a.id === "coordinator" && "border-l-[3px] border-l-steel-400",
            a.id !== "coordinator" && "border-l-[3px] border-l-royal-500",
          )}
        >
          <span className={cn("grid size-10 shrink-0 place-items-center rounded-md [&_svg]:size-5", a.id === "coordinator" ? "bg-steel-800 text-steel-200" : "bg-navy-900 text-royal-300")}>
            {a.icon}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="font-semibold text-ink">{a.title}</span>
              <DemoTag />
            </span>
            <span className="mt-0.5 block text-[0.8125rem] font-medium text-primary-text">{a.role}</span>
            <span className="mt-0.5 block text-[0.8125rem] text-muted">{a.body}</span>
          </span>
          <ArrowRight className="size-4 shrink-0 text-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-primary-text" aria-hidden />
        </button>
      ))}
    </div>
  );
}
