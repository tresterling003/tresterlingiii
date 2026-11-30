export const dynamic = "force-dynamic";
import { notFound } from "next/navigation";
import { Mannequin } from "@/components/Mannequin";
import { MOTIONS, EXERCISE_MOTION } from "@/program/motions";

const PICKS: [string, number][] = [["back-squat", 0], ["back-squat", 0.5], ["walking-lunge", 0.5], ["push-up", 0], ["easy-run", 0], ["row", 0.66], ["reformer-footwork", 0], ["deadlift", 0], ["pull-up", 0.5]];

export default function Figure({ searchParams }: { searchParams: { mock?: string; ex?: string } }) {
  if (process.env.ARC_TEST_MODE !== "1") notFound();
  if (searchParams.mock) {
    const ex = searchParams.ex ?? "reformer-footwork";
    return (
      <main style={{ background: "#3AA0FF", minHeight: "100vh", position: "relative", padding: "24px 22px", fontFamily: "system-ui" }}>
        <div style={{ position: "absolute", inset: "150px 0 230px 0", display: "flex", alignItems: "center", justifyContent: "center", opacity: 0.11, filter: "blur(0.8px)", color: "#000" }}>
          <Mannequin exerciseId={ex} at={MOTIONS[EXERCISE_MOTION[ex]].dur * 0.5} className="w-full h-full" />
        </div>
        <div style={{ position: "relative", color: "#000" }}>
          <div style={{ textAlign: "center", fontWeight: 700, letterSpacing: 3, fontSize: 13, opacity: 0.7 }}>SET 1 OF 2</div>
          <div style={{ height: 3, background: "rgba(0,0,0,.15)", margin: "14px 0" }} />
          <div className="display" style={{ fontSize: 52 }}>Reformer Footwork</div>
          <div style={{ fontWeight: 600, marginTop: 6 }}>Target: Bodyweight × 8</div>
          <div style={{ opacity: 0.7, marginTop: 6 }}>Springs: 3 red (heavy). Heels, toes, open V, wide.</div>
          <div className="num" style={{ textAlign: "center", fontSize: 96, marginTop: 190 }}>8</div>
          <div style={{ background: "#000", color: "#F5F5F2", borderRadius: 999, textAlign: "center", padding: 22, marginTop: 120 }} className="display">Log set</div>
        </div>
      </main>
    );
  }
  return (
    <main style={{ background: "#eee", padding: 12, display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
      {PICKS.map(([ex, f], i) => (
        <div key={i} style={{ background: "#fff", color: "#16161a", height: 300, borderRadius: 12, padding: 8 }}>
          <Mannequin exerciseId={ex} at={MOTIONS[EXERCISE_MOTION[ex]].dur * f} className="w-full h-full" />
        </div>
      ))}
    </main>
  );
}
