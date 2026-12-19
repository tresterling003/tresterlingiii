// Small math + misc helpers shared across the game.

export const YD = 0.9144; // metres per yard
export const FIELD = {
  halfWidth: 53.333 * YD / 2, // 24.38 m sideline to centre
  goalZ: 50 * YD,             // 45.72 m centre to goal line
  backZ: 60 * YD,             // 54.86 m centre to end line
};

// The user's team always drives toward -Z (the camera's default facing), so +X is the
// player's right. Yard line 0 = own goal line (z = +45.72), 100 = opponent goal line.
export function zOfYard(yardLine) { return FIELD.goalZ - yardLine * YD; }
export function yardOfZ(z) { return (FIELD.goalZ - z) / YD; }

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);
export const sign = (v) => (v < 0 ? -1 : 1);
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const chance = (p) => Math.random() < p;

export function angleWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Move angle a toward b by at most step radians.
export function turnToward(a, b, step) {
  const d = angleWrap(b - a);
  if (Math.abs(d) <= step) return b;
  return a + Math.sign(d) * step;
}

// Deterministic hash -> [0,1)
export function hash1(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function formatClock(sec) {
  sec = Math.max(0, Math.ceil(sec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

// Text for "3rd & 7", "1st & Goal".
export function downText(down, toGo, yardLine) {
  const goal = yardLine + toGo >= 100;
  return `${ordinal(down)} & ${goal ? 'Goal' : Math.max(1, Math.round(toGo))}`;
}

// "OWN 25", "OPP 30", "50".
export function spotText(yardLine) {
  const y = Math.round(yardLine);
  if (y === 50) return '50';
  return y < 50 ? `OWN ${y}` : `OPP ${100 - y}`;
}

// Ballistic solve: launch speed v, horizontal distance d, height difference h, gravity g.
// Returns launch angle (radians) or null if out of range. low=true picks the flatter arc.
export function launchAngle(v, d, h, g = 9.81, low = true) {
  const v2 = v * v;
  const disc = v2 * v2 - g * (g * d * d + 2 * h * v2);
  if (disc < 0 || d < 1e-4) return null;
  const root = Math.sqrt(disc);
  const a = Math.atan((v2 - root) / (g * d));
  const b = Math.atan((v2 + root) / (g * d));
  return low ? a : b;
}

// Least-squares velocity from a list of {t, x, y, z} samples (seconds, metres).
export function regressVelocity(samples) {
  const n = samples.length;
  if (n < 2) return { x: 0, y: 0, z: 0 };
  let st = 0; for (const s of samples) st += s.t;
  const mt = st / n;
  let den = 0, nx = 0, ny = 0, nz = 0;
  let mx = 0, my = 0, mz = 0;
  for (const s of samples) { mx += s.x; my += s.y; mz += s.z; }
  mx /= n; my /= n; mz /= n;
  for (const s of samples) {
    const dt = s.t - mt;
    den += dt * dt;
    nx += dt * (s.x - mx); ny += dt * (s.y - my); nz += dt * (s.z - mz);
  }
  if (den < 1e-9) return { x: 0, y: 0, z: 0 };
  return { x: nx / den, y: ny / den, z: nz / den };
}

// Simple event emitter.
export class Emitter {
  constructor() { this._h = {}; }
  on(ev, fn) { (this._h[ev] ||= []).push(fn); return () => this.off(ev, fn); }
  off(ev, fn) { const a = this._h[ev]; if (a) this._h[ev] = a.filter((f) => f !== fn); }
  emit(ev, ...args) { const a = this._h[ev]; if (a) for (const f of a.slice()) f(...args); }
}

export function isQuestBrowser() {
  return /OculusBrowser|Quest|Pacific/i.test(navigator.userAgent || '');
}

// Colour helpers for canvas drawing.
export function hex(c) { return '#' + c.toString(16).padStart(6, '0'); }
export function shade(c, f) {
  const r = clamp(Math.round(((c >> 16) & 255) * f), 0, 255);
  const g = clamp(Math.round(((c >> 8) & 255) * f), 0, 255);
  const b = clamp(Math.round((c & 255) * f), 0, 255);
  return (r << 16) | (g << 8) | b;
}
