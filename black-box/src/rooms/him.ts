import type { G } from '../room614/docs';

const PI = Math.PI;
export interface Him { /** 0 nobody there, 1 all there. */ on: number; /** Talking right now. */ talk: boolean; /** Still hiding behind the trick. */ masked: boolean; /** 0 enjoying himself, 1 coming apart. */ nerves: number }
/** The man on the screen over the prize shelf. A shape against the light first, and a tired person in a waistcoat once he has been found out. */
export function him(g: G, w: number, h: number, t: number, o: Him) {
  g.save(); g.fillStyle = '#050406'; g.fillRect(0, 0, w, h); const n = o.nerves, jit = (k: number) => Math.sin(t * k) * n;
  if (o.on > 0.02) {
    const cx = w / 2 + Math.sin(t * 0.4) * 10 + jit(23) * 3, top = h * 0.16 + Math.sin(t * 0.7) * 3, tilt = Math.sin(t * 0.31) * 0.05 + jit(1.7) * 0.05, s = h / 300, warm = !o.masked;
    const q = g.createRadialGradient(cx, h * 0.42, 10, cx, h * 0.42, w * 0.42); q.addColorStop(0, warm ? '#c08a4e' : '#d8445a'); q.addColorStop(0.35, warm ? '#5a3a24' : '#5c1226'); q.addColorStop(1, '#08050a'); g.globalAlpha = o.on; g.fillStyle = q; g.fillRect(0, 0, w, h);
    g.translate(cx, top + 92 * s); g.rotate(tilt); g.scale(s, s); const dark = warm ? '#1a1210' : '#040305';
    // shoulders, neck, head, ears, and the cap that goes with the job
    g.fillStyle = dark; g.beginPath(); g.moveTo(-190, 260); g.bezierCurveTo(-176, 128, -110, 108, -40, 92); g.lineTo(40, 92); g.bezierCurveTo(110, 108, 176, 128, 190, 260); g.fill(); g.fillRect(-29, 50, 58, 60);
    if (warm) { const f = g.createLinearGradient(-50, 0, 60, 0); f.addColorStop(0, '#5a3b2a'); f.addColorStop(0.55, '#a8765a'); f.addColorStop(1, '#4a2f22'); g.fillStyle = f; } g.beginPath(); g.ellipse(0, 0, 53, 70, 0, 0, 7); g.fill(); for (const k of [-1, 1]) { g.beginPath(); g.ellipse(k * 54, 4, 9, 16, 0, 0, 7); g.fill(); }
    g.fillStyle = warm ? '#6a1f26' : dark; g.beginPath(); g.moveTo(-58, -30); g.bezierCurveTo(-60, -92, 60, -92, 58, -30); g.closePath(); g.fill(); g.fillStyle = warm ? '#2a0e12' : dark; g.beginPath(); g.ellipse(0, -30, 66, 10, 0, 0, 7); g.fill(); if (warm) { g.fillStyle = '#d8b45c'; g.font = 'bold 15px Georgia'; g.textAlign = 'center'; g.fillText('ARCADE', 0, -48); }
    g.fillStyle = warm ? '#b03040' : '#1c0a10'; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(0, 104); g.lineTo(k * 36, 86); g.lineTo(k * 36, 122); g.fill(); }
    // eyes: two coins of light at first, real ones later
    const blink = t % (4.3 - n * 2) < 0.14 ? 0.1 : 1; for (const k of [-1, 1]) {
      if (o.masked) { g.fillStyle = 'rgba(255,236,220,0.92)'; g.beginPath(); g.ellipse(k * 21, -8, 11, 11 * blink, 0, 0, 7); g.fill(); }
      else { g.fillStyle = 'rgba(40,20,16,0.55)'; g.beginPath(); g.ellipse(k * 21, 2, 15, 13, 0, 0, 7); g.fill(); g.fillStyle = '#e8dccb'; g.beginPath(); g.ellipse(k * 21, -4, 10, 6 * blink, 0, 0, 7); g.fill(); g.fillStyle = '#1c120e'; g.beginPath(); g.arc(k * 21 + Math.sin(t * 0.9) * 3 + jit(6), -4, 4.4 * blink, 0, 7); g.fill(); g.strokeStyle = '#2a1810'; g.lineWidth = 4; g.beginPath(); g.moveTo(k * 9, -17 - n * 5); g.lineTo(k * 33, -17 + n * 4); g.stroke(); }
    }
    // the mouth, which is the only part of him that ever moves much
    const open = o.talk ? 3 + Math.abs(Math.sin(t * 11) * Math.sin(t * 6.3 + 1)) * 15 : 0, wide = 30 - n * 8, smile = o.masked ? 13 : 8 - n * 13; g.lineCap = 'round';
    if (o.masked) { g.fillStyle = '#ffe9dc'; g.beginPath(); g.moveTo(-wide, 26); g.quadraticCurveTo(0, 26 + smile * 1.2, wide, 26); g.quadraticCurveTo(0, 30 + smile * 2.4 + open, -wide, 26); g.fill(); g.strokeStyle = '#1c0a10'; g.lineWidth = 1.6; for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(i * 8, 28); g.lineTo(i * 8, 58 + open); g.stroke(); } }
    else { g.fillStyle = '#2a0f0e'; g.beginPath(); g.ellipse(0, 36, wide * 0.7, 2 + open * 0.7, 0, 0, 7); g.fill(); g.strokeStyle = '#5a3022'; g.lineWidth = 3; g.beginPath(); g.moveTo(-wide * 0.75, 36 - smile * 0.4); g.quadraticCurveTo(0, 36 + smile, wide * 0.75, 36 - smile * 0.4); g.stroke(); g.strokeStyle = 'rgba(60,34,24,0.7)'; g.lineWidth = 2; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(k * 26, 14); g.quadraticCurveTo(k * 36, 26, k * 32, 42); g.stroke(); } }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  // an old tube: lines, a slow band, and snow when it is losing him
  g.globalAlpha = 1; const snow = (1 - o.on) * 0.5 + 0.05 + n * 0.05; for (let i = 0; i < 220; i++) { const v = 120 + Math.random() * 135; g.fillStyle = `rgba(${v},${v},${v},${snow})`; g.fillRect(Math.random() * w, Math.random() * h, 3 + Math.random() * 26 * (1 - o.on), 2); }
  g.fillStyle = 'rgba(0,0,0,0.2)'; for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1.8); g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, (t * 60) % (h + 60) - 60, w, 50); const v = g.createRadialGradient(w / 2, h / 2, h * 0.4, w / 2, h / 2, w * 0.6); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.75)'); g.fillStyle = v; g.fillRect(0, 0, w, h); g.restore(); void PI;
}
/** What a cabinet shows once its game is over: the open door, or whoever was left in there. */
export function after(g: G, w: number, h: number, t: number, saved: boolean, seed: number) {
  if (saved) { g.fillStyle = '#0a0c10'; g.fillRect(0, 0, w, h); const q = g.createLinearGradient(0, 40, 0, h); q.addColorStop(0, '#fff2cc'); q.addColorStop(1, '#ffb860'); g.fillStyle = q; g.beginPath(); g.moveTo(104, 44); g.lineTo(156, 44); g.lineTo(156, 150); g.lineTo(104, 150); g.fill(); g.fillStyle = 'rgba(255,214,140,0.22)'; g.beginPath(); g.moveTo(104, 150); g.lineTo(156, 150); g.lineTo(220, h); g.lineTo(40, h); g.fill(); g.fillStyle = '#ffe9b8'; g.font = 'bold 17px Arial,sans-serif'; g.textAlign = 'center'; g.fillText('NOBODY HOME', w / 2, 28); return; }
  g.fillStyle = '#0a0d10'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { const v = 60 + Math.random() * 120; g.fillStyle = `rgba(${v},${v},${v + 10},0.28)`; g.fillRect(Math.random() * w, Math.random() * h, 4, 2); }
  const k = (t * 0.5 + seed * 0.37) % 4, near = k < 2.4 ? Math.min(1, k * 1.4) : Math.max(0, 1 - (k - 2.4) * 2); g.save(); g.translate(w / 2 + Math.sin(seed * 9) * 22, h * 0.56); g.globalAlpha = 0.25 + near * 0.6; g.fillStyle = '#c8d4d8';
  g.beginPath(); g.ellipse(0, 14, 24, 28, 0, 0, 7); g.fill(); for (let i = 0; i < 4; i++) { const a = -0.42 + i * 0.26; g.save(); g.rotate(a); g.beginPath(); g.ellipse(0, -44 + Math.abs(i - 1.4) * 5, 6.5, 26, 0, 0, 7); g.fill(); g.restore(); } g.save(); g.rotate(-1.15); g.beginPath(); g.ellipse(0, -30, 7, 20, 0, 0, 7); g.fill(); g.restore(); g.restore();
  g.globalAlpha = 1; if (Math.sin(t * 3) > -0.2) { g.fillStyle = '#e8eef0'; g.font = 'bold 17px "Courier New",monospace'; g.textAlign = 'center'; g.fillText('STILL HERE', w / 2, h - 12); }
}
