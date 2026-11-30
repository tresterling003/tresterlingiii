"use client";
import { useEffect, useMemo, useState } from "react";
import { motionFor, poseAt, solve, type Joints, type Motion, type Prop } from "@/program/motions";

/**
 * Looping exercise demo: one consistent mannequin figure, drawn as SVG and animated from
 * keyframed joint angles. Uses currentColor, so the caller sets color and opacity.
 */

type Pt = [number, number];

function bounds(m: Motion) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity;
  for (let i = 0; i <= 24; i++) {
    const j = solve(poseAt(m, (i / 24) * m.dur), m);
    for (const q of Object.values(j) as Pt[]) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); }
  }
  for (const pr of m.props ?? []) {
    if (pr.t === "bar") y0 = Math.min(y0, pr.y - 0.2);
    if (pr.t === "rope" && pr.x < 1) y0 = Math.min(y0, -3.7);
    if (pr.t === "box") { x0 = Math.min(x0, pr.x - pr.w / 2); x1 = Math.max(x1, pr.x + pr.w / 2); }
    if (pr.t === "bench") { x0 = Math.min(x0, pr.x1); x1 = Math.max(x1, pr.x2); }
    if (pr.t === "sled") x1 = Math.max(x1, pr.x + 0.7);
    if (pr.t === "rower") { x0 = Math.min(x0, -0.8); x1 = Math.max(x1, 2.6); }
    if (pr.t === "ski" || pr.t === "bike") { x1 = Math.max(x1, 1.4); y0 = Math.min(y0, -2.7); }
    if (pr.t === "cable") { x0 = Math.min(x0, pr.to[0]); x1 = Math.max(x1, pr.to[0]); y0 = Math.min(y0, pr.to[1]); }
    if (pr.t === "reformer") { x0 = Math.min(x0, -2.0); x1 = Math.max(x1, 1.7); }
    if (pr.t === "target") { x1 = Math.max(x1, 1.4); y0 = Math.min(y0, -3.2); }
  }
  const pad = 0.35;
  return { x: x0 - pad, y: y0 - pad - 0.2, w: x1 - x0 + pad * 2, h: -(y0 - pad - 0.2) + 0.15 };
}

const seg = (a: Pt, b: Pt, w: number, o = 1) => <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} strokeWidth={w} strokeOpacity={o} strokeLinecap="round" />;

function props(list: Prop[] | undefined, j: Joints, box: { x: number; w: number }) {
  if (!list) return null;
  const mid: Pt = [(j.w1[0] + j.w2[0]) / 2, (j.w1[1] + j.w2[1]) / 2];
  return list.map((pr, i) => {
    switch (pr.t) {
      case "barbell": {
        const c = pr.at === "back" ? [j.sh[0] - 0.08, j.sh[1] - 0.02] : mid;
        return <g key={i}><circle cx={c[0]} cy={c[1]} r={0.24} fill="none" strokeWidth={0.07} /><circle cx={c[0]} cy={c[1]} r={0.05} fill="currentColor" stroke="none" /></g>;
      }
      case "dumbbells":
        return <g key={i}>{[j.w1, j.w2].map((w, k) => <rect key={k} x={w[0] - 0.13} y={w[1] - 0.07} width={0.26} height={0.14} rx={0.05} fill="currentColor" stroke="none" opacity={k ? 0.6 : 1} />)}</g>;
      case "db1":
        return <rect key={i} x={j.w1[0] - 0.13} y={j.w1[1] - 0.07} width={0.26} height={0.14} rx={0.05} fill="currentColor" stroke="none" />;
      case "kettlebell":
        return <g key={i}><circle cx={mid[0]} cy={mid[1] + 0.2} r={0.15} fill="currentColor" stroke="none" /><path d={`M${mid[0] - 0.08},${mid[1] + 0.08} Q${mid[0]},${mid[1] - 0.06} ${mid[0] + 0.08},${mid[1] + 0.08}`} fill="none" strokeWidth={0.04} /></g>;
      case "ball":
        return <circle key={i} cx={mid[0] + 0.05} cy={mid[1] - 0.16} r={0.18} fill="currentColor" stroke="none" />;
      case "sandbag":
        return <rect key={i} x={j.sh[0] - 0.32} y={j.sh[1] - 0.2} width={0.5} height={0.22} rx={0.1} fill="currentColor" stroke="none" />;
      case "bench":
        return <g key={i}><rect x={pr.x1} y={pr.y} width={pr.x2 - pr.x1} height={0.1} rx={0.04} fill="currentColor" stroke="none" />{seg([pr.x1 + 0.12, pr.y], [pr.x1 + 0.12, 0], 0.05)}{seg([pr.x2 - 0.12, pr.y], [pr.x2 - 0.12, 0], 0.05)}</g>;
      case "box":
        return <rect key={i} x={pr.x - pr.w / 2} y={-pr.h} width={pr.w} height={pr.h} rx={0.04} fill="none" strokeWidth={0.05} />;
      case "bar":
        return <line key={i} x1={j.w1[0] - 0.7} y1={pr.y} x2={j.w1[0] + 0.7} y2={pr.y} strokeWidth={0.06} strokeLinecap="round" />;
      case "rope":
        return pr.x > 1 ? <line key={i} x1={j.w1[0]} y1={j.w1[1]} x2={pr.x} y2={-0.25} strokeWidth={0.035} /> : <line key={i} x1={pr.x} y1={-4.4} x2={pr.x} y2={0} strokeWidth={0.05} />;
      case "sled":
        return <g key={i}><path d={`M${pr.x},0 L${pr.x + 0.7},0 L${pr.x + 0.6},-0.3 L${pr.x + 0.1},-0.3 Z`} fill="currentColor" stroke="none" />{seg([pr.x + 0.15, -0.3], [pr.x + 0.05, -1.2], 0.05)}</g>;
      case "target":
        return <g key={i}>{seg([1.35, -3.3], [1.35, 0], 0.03, 0.5)}<rect x={1.2} y={-3.1} width={0.15} height={0.2} fill="currentColor" stroke="none" /></g>;
      case "wall":
        return <line key={i} x1={Math.max(j.t1[0], j.a1[0]) + 0.15} y1={0} x2={Math.max(j.t1[0], j.a1[0]) + 0.15} y2={-3.2} strokeWidth={0.04} strokeOpacity={0.6} />;
      case "rower":
        return <g key={i}>{seg([-0.7, -0.3], [1.9, -0.3], 0.06)}<circle cx={2.15} cy={-0.5} r={0.35} fill="none" strokeWidth={0.06} />{seg([1.55, -0.3], [1.65, -0.6], 0.06)}<line x1={j.w1[0]} y1={j.w1[1]} x2={2.0} y2={-0.55} strokeWidth={0.02} /></g>;
      case "ski":
        return <g key={i}><rect x={0.9} y={-2.7} width={0.18} height={2.7} rx={0.05} fill="currentColor" stroke="none" /><line x1={0.95} y1={-2.5} x2={j.w1[0]} y2={j.w1[1]} strokeWidth={0.02} /></g>;
      case "bike":
        return <g key={i}><circle cx={0.95} cy={-0.5} r={0.48} fill="none" strokeWidth={0.06} />{seg([0, -1.2], [0.95, -0.5], 0.06)}{seg([0.95, -0.5], [0.95, -1.55], 0.06)}{seg([0.95, -1.55], [j.w1[0], j.w1[1]], 0.04)}</g>;
      case "cable":
        return <line key={i} x1={j.w1[0]} y1={j.w1[1]} x2={pr.to[0]} y2={pr.to[1]} strokeWidth={0.025} strokeOpacity={0.8} />;
      case "reformer":
        return <g key={i}>{seg([-2.0, pr.y + 0.15], [1.6, pr.y + 0.15], 0.05)}<rect x={j.hip[0] - 0.9} y={pr.y - 0.06} width={1.3} height={0.12} rx={0.05} fill="currentColor" stroke="none" />{seg([1.45, pr.y + 0.15], [1.45, pr.y - 0.55], 0.06)}{seg([-1.9, pr.y + 0.15], [-1.9, 0], 0.05)}{seg([1.5, pr.y + 0.15], [1.5, 0], 0.05)}</g>;
      case "plate":
        return <rect key={i} x={j.a1[0] - 0.05} y={j.a1[1] - 0.45} width={0.12} height={0.7} rx={0.03} fill="currentColor" stroke="none" transform={`rotate(-35 ${j.a1[0]} ${j.a1[1]})`} />;
      case "jumprope":
        return <path key={i} d={`M${j.w1[0]},${j.w1[1]} Q${j.hip[0] + 0.1},${Math.max(j.a1[1], j.t1[1]) + 0.35} ${j.w2[0] - 0.1},${j.w2[1]}`} fill="none" strokeWidth={0.025} />;
    }
    return null;
  });
}

// ---------------------------------------------------------------- human figure

const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const len = (a: Pt) => Math.hypot(a[0], a[1]) || 1;
const unit = (a: Pt): Pt => { const l = len(a); return [a[0] / l, a[1] / l]; };
const along = (a: Pt, d: Pt, k: number, f: Pt, w: number): Pt => [a[0] + d[0] * k + f[0] * w, a[1] + d[1] * k + f[1] * w];
const front = (d: Pt): Pt => [-d[1], d[0]]; // the side the figure faces (for a limb, its "front" side)

/** Closed smooth path through points (Catmull-Rom → cubic Bézier). */
function smooth(pts: Pt[]) {
  const n = pts.length;
  let d = `M${pts[0][0].toFixed(3)},${pts[0][1].toFixed(3)}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(3)},${c1[1].toFixed(3)} ${c2[0].toFixed(3)},${c2[1].toFixed(3)} ${p2[0].toFixed(3)},${p2[1].toFixed(3)}`;
  }
  return d + "Z";
}

/** A limb with a muscular profile: [position 0..1, front half-width, back half-width] stations. */
function limb(a: Pt, b: Pt, prof: [number, number, number][]) {
  const v = sub(b, a), L = len(v), d = unit(v), f = front(d);
  const fr = prof.map(([t, wf]) => along(a, d, t * L, f, wf));
  const bk = prof.map(([t, , wb]) => along(a, d, t * L, f, -wb)).reverse();
  return smooth([...fr, ...bk]);
}

function Body({ j, pose }: { j: Joints; pose: { ft1?: number; ft2?: number } }) {
  const P = (d: string, o = 1) => <path d={d} fill="currentColor" stroke="none" opacity={o} />;
  const d = unit(sub(j.sh, j.hip)), f = front(d), T = len(sub(j.sh, j.hip));
  // Torso side profile from hip to shoulder: [t, chest/belly side, back side]
  const torsoProf: [number, number, number][] = [[-0.13, 0.15, 0.17], [0.03, 0.19, 0.245], [0.28, 0.175, 0.17], [0.52, 0.235, 0.19], [0.72, 0.27, 0.235], [0.9, 0.235, 0.245], [1.04, 0.13, 0.17]];
  const torso = smooth([...torsoProf.map(([t, wf]) => along(j.hip, d, t * T, f, wf)), ...torsoProf.map(([t, , wb]) => along(j.hip, d, t * T, f, -wb)).reverse()]);
  const hd = unit(sub(j.head, j.sh)), hf = front(hd);
  const neckTop = along(j.sh, hd, 0.17, hf, 0);
  const H = 1.2;
  const hc = along(j.head, hd, 0.03, hf, 0);
  const head = smooth([
    along(hc, hd, -0.15 * H, hf, 0.075 * H), along(hc, hd, -0.05 * H, hf, 0.115 * H), along(hc, hd, 0.02 * H, hf, 0.15 * H), // chin, jaw, nose
    along(hc, hd, 0.09 * H, hf, 0.125 * H), along(hc, hd, 0.17 * H, hf, 0.03 * H), along(hc, hd, 0.13 * H, hf, -0.11 * H),
    along(hc, hd, 0.0, hf, -0.13 * H), along(hc, hd, -0.11 * H, hf, -0.08 * H),
  ]);
  const arm = (s: Pt, e: Pt, w: Pt) => [
    limb(s, e, [[-0.16, 0.13, 0.13], [0.12, 0.125, 0.12], [0.45, 0.112, 0.115], [0.8, 0.085, 0.088], [1.06, 0.068, 0.068]]),
    limb(e, w, [[-0.06, 0.075, 0.075], [0.25, 0.095, 0.085], [0.6, 0.068, 0.062], [1.02, 0.046, 0.046]]),
  ];
  const hand = (e: Pt, w: Pt) => { const u = unit(sub(w, e)), q = front(u); return smooth([along(w, u, -0.02, q, 0.045), along(w, u, 0.1, q, 0.05), along(w, u, 0.17, q, 0), along(w, u, 0.1, q, -0.045), along(w, u, -0.02, q, -0.04)]); };
  const leg = (h: Pt, k: Pt, a: Pt) => [
    limb(h, k, [[-0.1, 0.18, 0.2], [0.22, 0.175, 0.16], [0.6, 0.14, 0.125], [0.9, 0.105, 0.1], [1.05, 0.088, 0.088]]),
    limb(k, a, [[-0.05, 0.088, 0.088], [0.25, 0.135, 0.082], [0.5, 0.105, 0.068], [0.8, 0.062, 0.052], [1.0, 0.05, 0.046]]),
  ];
  const shoe = (a: Pt, deg = 90) => {
    const u: Pt = [Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180)], s = front(u); // s = sole side
    return smooth([along(a, u, -0.05, s, -0.04), along(a, u, -0.085, s, 0.06), along(a, u, 0.0, s, 0.085), along(a, u, 0.24, s, 0.085), along(a, u, 0.27, s, 0.045), along(a, u, 0.14, s, -0.01), along(a, u, 0.05, s, -0.04)]);
  };
  const far = [...leg(j.hip, j.k2, j.a2), shoe(j.a2, pose.ft2), ...arm(j.sh, j.e2, j.w2), hand(j.e2, j.w2)];
  const near = [...leg(j.hip, j.k1, j.a1), shoe(j.a1, pose.ft1), ...arm(j.sh, j.e1, j.w1), hand(j.e1, j.w1)];
  return (
    <g>
      <g opacity={0.5}>{far.map((x, i) => <path key={i} d={x} fill="currentColor" stroke="none" />)}</g>
      {P(limb(along(j.sh, d, -0.06, f, 0.0), neckTop, [[0, 0.085, 0.1], [1, 0.07, 0.07]]))}
      {P(torso)}
      {P(head)}
      <ellipse cx={(j.sh[0] * 0.8 + j.e1[0] * 0.2).toFixed(3)} cy={(j.sh[1] * 0.8 + j.e1[1] * 0.2).toFixed(3)} rx={0.15} ry={0.15} fill="currentColor" stroke="none" />
      {near.map((x, i) => <path key={i} d={x} fill="currentColor" stroke="currentColor" strokeOpacity={0.0} />)}
      {/* thin outline on near limbs so they read over the torso */}
      {near.map((x, i) => <path key={"o" + i} d={x} fill="none" stroke="var(--arc-figure-edge, transparent)" strokeWidth={0.015} />)}
    </g>
  );
}

export function Mannequin({ exerciseId, className, playing = true, at }: { exerciseId: string; className?: string; playing?: boolean; at?: number }) {
  const m = useMemo(() => motionFor(exerciseId), [exerciseId]);
  const box = useMemo(() => (m ? bounds(m) : null), [m]);
  const [t, setT] = useState(at ?? 0.35);
  useEffect(() => {
    if (!m || !playing || at !== undefined) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0, last = 0;
    const start = performance.now();
    const tick = (now: number) => {
      if (now - last > 33) { setT((now - start) / 1000); last = now; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [m, playing]);
  if (!m || !box) return null;
  const j = solve(poseAt(m, t), m);
  return (
    <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} className={className} aria-hidden stroke="currentColor" fill="none" preserveAspectRatio="xMidYMid meet">
      <line x1={box.x} y1={0} x2={box.x + box.w} y2={0} strokeWidth={0.03} strokeOpacity={0.5} />
      {props(m.props, j, box)}
      <Body j={j} pose={poseAt(m, t)} />
    </svg>
  );
}
