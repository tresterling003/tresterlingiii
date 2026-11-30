export const dynamic = "force-dynamic";
import { notFound } from "next/navigation";
import { MOTIONS } from "@/program/motions";
import { Mannequin } from "@/components/Mannequin";
import { EXERCISE_MOTION } from "@/program/motions";

/** Test-only contact sheet of every motion at several moments (ARC_TEST_MODE=1). */
export default function Motions({ searchParams }: { searchParams: { f?: string } }) {
  if (process.env.ARC_TEST_MODE !== "1") notFound();
  const frac = Number(searchParams.f ?? "0");
  const byMotion = Object.keys(MOTIONS).map((k) => ({ k, ex: Object.entries(EXERCISE_MOTION).find(([, v]) => v === k)?.[0] }));
  return (
    <main style={{ background: "#fff", color: "#000", display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 6, padding: 6 }}>
      {byMotion.map(({ k, ex }) => (
        <div key={k} style={{ border: "1px solid #ddd", height: 170, display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 10 }}>{k}</div>
          {ex ? <Mannequin exerciseId={ex} at={MOTIONS[k].dur * frac} className="flex-1 w-full" /> : <div>unused</div>}
        </div>
      ))}
    </main>
  );
}
