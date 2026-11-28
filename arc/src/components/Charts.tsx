"use client";
import { useRef, useState } from "react";

export type Pt = { x: string; y: number; label?: string };

/** Single-series line chart: 2px line, recessive grid, tap/drag to inspect. */
function fmtValue(v: number, kind: "int" | "dec1" | "time", unit: string) {
  if (kind === "time") { const t = Math.round(v); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; }
  return (kind === "dec1" ? v.toFixed(1) : Math.round(v).toLocaleString()) + (unit ? " " + unit : "");
}

export function LineChart({ data, color = "#D4FF3A", height = 150, kind = "int", unit = "", invert = false, smooth }: {
  data: Pt[]; color?: string; height?: number; kind?: "int" | "dec1" | "time"; unit?: string; invert?: boolean; smooth?: Pt[];
}) {
  const format = (v: number) => fmtValue(v, kind, unit);
  const ref = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  if (data.length === 0) return <div className="h-[120px] grid place-items-center text-sm text-faint">No data yet</div>;
  const W = 340, H = height, padL = 4, padR = 4, padT = 14, padB = 18;
  const ys = [...data, ...(smooth ?? [])].map((d) => d.y);
  let min = Math.min(...ys), max = Math.max(...ys);
  if (min === max) { min -= 1; max += 1; }
  const span = max - min;
  min -= span * 0.12; max += span * 0.12;
  const t0 = Date.parse(data[0].x), t1 = Date.parse(data[data.length - 1].x);
  const tx = (x: string) => (t1 === t0 ? W / 2 : padL + ((Date.parse(x) - t0) / (t1 - t0)) * (W - padL - padR));
  const ty = (y: number) => { const f = (y - min) / (max - min); return padT + (invert ? f : 1 - f) * (H - padT - padB); };
  const path = (pts: Pt[]) => pts.map((d, i) => `${i ? "L" : "M"}${tx(d.x).toFixed(1)},${ty(d.y).toFixed(1)}`).join("");
  const main = smooth ?? data;
  const pick = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const x = ((clientX - r.left) / r.width) * W;
    let best = 0, bd = Infinity;
    data.forEach((d, i) => { const dd = Math.abs(tx(d.x) - x); if (dd < bd) { bd = dd; best = i; } });
    setHover(best);
  };
  const h = hover !== null ? data[hover] : null;
  const grid = [0.25, 0.5, 0.75].map((f) => padT + f * (H - padT - padB));
  return (
    <div className="relative">
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full touch-none" style={{ height }} role="img"
        onPointerDown={(e) => pick(e.clientX)} onPointerMove={(e) => (e.buttons || e.pointerType === "mouse") && pick(e.clientX)} onPointerLeave={() => setHover(null)}>
        {grid.map((g, i) => <line key={i} x1={0} x2={W} y1={g} y2={g} stroke="#222226" strokeWidth={1} />)}
        {smooth && data.map((d, i) => <circle key={i} cx={tx(d.x)} cy={ty(d.y)} r={2.5} fill="#5E5E66" />)}
        <path d={path(main)} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {!smooth && data.length < 40 && data.map((d, i) => <circle key={i} cx={tx(d.x)} cy={ty(d.y)} r={4} fill={color} stroke="#141416" strokeWidth={2} />)}
        {h && (<>
          <line x1={tx(h.x)} x2={tx(h.x)} y1={padT - 6} y2={H - padB} stroke="#9A9AA2" strokeWidth={1} strokeDasharray="3 3" />
          <circle cx={tx(h.x)} cy={ty(h.y)} r={5} fill={color} stroke="#141416" strokeWidth={2} />
        </>)}
        <text x={0} y={H - 3} fill="#5E5E66" fontSize={10}>{data[0].x.slice(5)}</text>
        <text x={W} y={H - 3} fill="#5E5E66" fontSize={10} textAnchor="end">{data[data.length - 1].x.slice(5)}</text>
      </svg>
      {h && (
        <div className="absolute top-0 left-1/2 -translate-x-1/2 rounded-xl bg-raised border border-line px-3 py-1.5 text-xs whitespace-nowrap pointer-events-none">
          <span className="text-muted">{h.x}</span> · <span className="font-bold text-ink">{h.label ?? format(h.y)}</span>
        </div>
      )}
    </div>
  );
}

/** Single-series bars with an optional target tick per bar. */
export function Bars({ data, color = "#D4FF3A", height = 120 }: { data: { x: string; y: number; target?: number; label: string }[]; color?: string; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  if (!data.length) return <div className="h-[100px] grid place-items-center text-sm text-faint">No data yet</div>;
  const max = Math.max(1, ...data.map((d) => Math.max(d.y, d.target ?? 0)));
  const W = 340, H = height, padB = 16, gap = 4;
  const bw = (W - gap * (data.length - 1)) / data.length;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height }} onPointerLeave={() => setHover(null)}>
        {data.map((d, i) => {
          const x = i * (bw + gap);
          const bh = ((H - padB - 6) * d.y) / max;
          const th = d.target ? H - padB - ((H - padB - 6) * d.target) / max : null;
          return (
            <g key={i} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
              <rect x={x} y={0} width={bw} height={H} fill="transparent" />
              {bh > 0 && <path d={`M${x},${H - padB} V${H - padB - bh + 4} Q${x},${H - padB - bh} ${x + 4},${H - padB - bh} H${x + bw - 4} Q${x + bw},${H - padB - bh} ${x + bw},${H - padB - bh + 4} V${H - padB} Z`} fill={color} opacity={hover === null || hover === i ? 1 : 0.5} />}
              {th !== null && <line x1={x} x2={x + bw} y1={th} y2={th} stroke="#9A9AA2" strokeWidth={2} strokeDasharray="3 2" />}
            </g>
          );
        })}
        <line x1={0} x2={W} y1={H - padB} y2={H - padB} stroke="#2A2A2E" />
        <text x={0} y={H - 3} fill="#5E5E66" fontSize={10}>{data[0].x}</text>
        <text x={W} y={H - 3} fill="#5E5E66" fontSize={10} textAnchor="end">{data[data.length - 1].x}</text>
      </svg>
      {hover !== null && (
        <div className="absolute top-0 left-1/2 -translate-x-1/2 rounded-xl bg-raised border border-line px-3 py-1.5 text-xs whitespace-nowrap pointer-events-none">
          <span className="text-muted">{data[hover].x}</span> · <span className="font-bold">{data[hover].label}</span>
        </div>
      )}
    </div>
  );
}
