import { demoFrames, DEMO_CREDIT } from "@/program/demos";

/* eslint-disable @next/next/no-img-element */
export function DemoPhotos({ exerciseId }: { exerciseId: string }) {
  const f = demoFrames(exerciseId);
  if (!f) return null;
  return (
    <div className="mt-2">
      <div className="grid grid-cols-2 gap-2">
        {f.map((src, i) => (
          <div key={src} className="relative rounded-2xl overflow-hidden bg-white">
            <img src={src} alt={i ? "Finish position" : "Start position"} loading="lazy" className="w-full aspect-[4/3] object-cover" />
            <span className="absolute left-2 bottom-2 text-[10px] font-bold uppercase tracking-wider bg-black/70 text-white rounded-full px-2 py-0.5">{i ? "Finish" : "Start"}</span>
          </div>
        ))}
      </div>
      <div className="text-[10px] text-faint mt-1">{DEMO_CREDIT}</div>
    </div>
  );
}
