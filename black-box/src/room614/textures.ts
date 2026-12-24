import * as THREE from 'three';
import type { Maps } from '../engine/materials';

const load = (url: string) => new Promise<HTMLImageElement>((ok, no) => {
  const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(`Could not load ${url}`)); i.src = url;
});
export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: false })!];
}
export function texture(src: TexImageSource, srgb = true, aniso = 8): THREE.Texture {
  const t = new THREE.Texture(src as HTMLCanvasElement);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}

/** Ogee damask on a deep ground. Tiles in both directions. */
function wallpaper(): HTMLCanvasElement {
  const S = 1024, [c, g] = canvas(S, S);
  g.fillStyle = '#38514b'; g.fillRect(0, 0, S, S);
  const motif = (cx: number, cy: number) => {
    g.save(); g.translate(cx, cy); g.scale(S / 512 * 0.98, S / 512 * 0.98);
    const leaf = (rot: number, len: number, wid: number, y: number, a: number) => {
      g.save(); g.rotate(rot); g.translate(0, y); g.globalAlpha = a;
      g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(wid, -len * 0.3, wid * 0.7, -len * 0.75, 0, -len); g.bezierCurveTo(-wid * 0.7, -len * 0.75, -wid, -len * 0.3, 0, 0); g.fill();
      g.globalAlpha = 1; g.strokeStyle = '#38514b'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, -4); g.lineTo(0, -len * 0.85); g.stroke(); g.restore();
    };
    g.fillStyle = '#66776a';
    for (const k of [-1, 1]) { leaf(k * 0.5, 74, 20, -12, 0.8); leaf(k * 1.05, 62, 17, -10, 0.75); leaf(k * 1.65, 50, 14, -8, 0.7); leaf(k * 2.3, 56, 15, -8, 0.75); }
    g.fillStyle = '#8a8a68'; leaf(0, 96, 24, -8, 0.9); leaf(Math.PI, 70, 16, -6, 0.85);
    g.fillStyle = '#9c956c'; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill();
    g.strokeStyle = '#6f7d69'; g.lineWidth = 3.2; g.globalAlpha = 0.85;
    for (const k of [-1, 1]) {
      g.beginPath(); g.moveTo(0, -128); g.bezierCurveTo(k * 20, -98, k * 122, -62, k * 126, 0); g.bezierCurveTo(k * 122, 62, k * 20, 98, 0, 128); g.stroke();
      for (let i = 1; i < 6; i++) { const t = i / 6, x = k * 126 * Math.sin(t * Math.PI / 2) ** 1.3, y = -128 * Math.cos(t * Math.PI / 2); g.beginPath(); g.arc(x * 0.93, y * 0.93, 3.6, 0, 7); g.fillStyle = '#8a8a68'; g.fill(); g.beginPath(); g.arc(x * 0.93, -y * 0.93, 3.6, 0, 7); g.fill(); }
    }
    g.restore();
  };
  for (const x of [0, S / 2, S]) for (const y of [0, S / 2, S]) if ((x + y) / (S / 2) % 2 === 0) { motif(x, y); }
  for (const [x, y] of [[S / 2, 0], [0, S / 2], [S, S / 2], [S / 2, S]]) { g.globalAlpha = 0.75; motif(x, y); g.globalAlpha = 1; }
  // woven grain and faint age
  const d = g.getImageData(0, 0, S, S), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const x = (i / 4) % S, y = Math.floor(i / 4 / S), n = (((x * 7919 + y * 104729) ^ (x * y)) & 15) / 15 - 0.5, w = (x % 4 < 2 ? 1 : -1) * 2.2 + (y % 6 < 3 ? 1 : -1) * 1.4 + n * 9;
    p[i] += w; p[i + 1] += w; p[i + 2] += w * 0.9;
  }
  g.putImageData(d, 0, 0);
  return c;
}

/** Art-deco fan pattern woven into a real carpet texture. */
function carpet(base: HTMLImageElement, ground: string, line: string, soft: string): HTMLCanvasElement {
  const S = 1024, [c, g] = canvas(S, S), n = 4, r = S / n / 2;
  g.fillStyle = ground; g.fillRect(0, 0, S, S);
  for (let row = -1; row <= n * 2 + 1; row++) for (let k = -1; k <= n; k++) {
    const x = k * r * 2 + (row & 1 ? r : 0) + r, y = row * r;
    g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip();
    g.fillStyle = ground; g.fillRect(x - r, y - r, r * 2, r * 2);
    for (const [q, w, col] of [[0.97, 6, line], [0.8, 4, soft], [0.62, 4, soft], [0.44, 5, line], [0.24, 4, soft]] as const) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(x, y, r * q, 0, 7); g.stroke(); }
    g.strokeStyle = soft; g.lineWidth = 2.5;
    for (let a = 0; a < 9; a++) { const t = Math.PI + a / 8 * Math.PI; g.beginPath(); g.moveTo(x + Math.cos(t) * r * 0.44, y + Math.sin(t) * r * 0.44); g.lineTo(x + Math.cos(t) * r * 0.97, y + Math.sin(t) * r * 0.97); g.stroke(); }
    g.restore();
  }
  // pile: luminance of the photographed carpet
  const [b, bg] = canvas(S, S); bg.filter = 'grayscale(1) brightness(2.6) contrast(1.5)'; bg.drawImage(base, 0, 0, S, S);
  g.globalCompositeOperation = 'multiply'; g.drawImage(b, 0, 0); g.globalCompositeOperation = 'source-over';
  return c;
}

export async function loadMaps(base: string, onProgress: (f: number) => void): Promise<Maps> {
  const names = ['carpet', 'walnut', 'linen', 'weave', 'leather', 'marble', 'checker', 'tile', 'metal', 'plaster', 'paper'];
  const maps: Maps = {}; let done = 0;
  await Promise.all(names.flatMap(n => (['c', 'n', 'r'] as const).map(async k => {
    const img = await load(`${base}tex/${n}_${k}.jpg`);
    let src: HTMLImageElement | HTMLCanvasElement = img;
    // Tinted fabrics start neutral, so vertex colour alone decides their colour.
    const lift: Record<string, string> = { linen: 'grayscale(1) brightness(1.3)', weave: 'grayscale(1) brightness(1.75)', leather: 'grayscale(1) brightness(3.4)', metal: 'grayscale(1) brightness(1.5)', plaster: 'grayscale(1) brightness(1.12)', paper: 'brightness(1.08)', walnut: 'brightness(1.8) saturate(0.42)' };
    if (k === 'c' && lift[n]) { const [c, g] = canvas(img.width, img.height); g.filter = lift[n]; g.drawImage(img, 0, 0); src = c; }
    if (n === 'carpet' && k === 'c') {
      maps.hallCarpet = { ...maps.hallCarpet, c: texture(carpet(img, '#5a1f22', '#b98d4e', '#7a3230')) };
      src = carpet(img, '#33465a', '#a89263', '#4a6078');
    }
    (maps[n] ??= {})[k] = texture(src, k === 'c');
    onProgress(++done / (names.length * 3));
  })));
  maps.hallCarpet.n = maps.carpet.n!.clone(); maps.hallCarpet.r = maps.carpet.r!.clone();
  maps.wallpaper = { c: texture(wallpaper()), n: maps.linen.n!.clone() };
  return maps;
}
