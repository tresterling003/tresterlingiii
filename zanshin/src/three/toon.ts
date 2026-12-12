import * as THREE from 'three';

let gradient3: THREE.DataTexture | null = null;
export function gradientMap(): THREE.DataTexture {
  if (gradient3) return gradient3;
  // 3-band cel shading with a bright rim band
  const data = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]);
  gradient3 = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  gradient3.minFilter = THREE.NearestFilter;
  gradient3.magFilter = THREE.NearestFilter;
  gradient3.generateMipmaps = false;
  gradient3.needsUpdate = true;
  return gradient3;
}

const matCache = new Map<string, THREE.Material>();
export function toon(color: THREE.ColorRepresentation, opts: { emissive?: THREE.ColorRepresentation; emissiveIntensity?: number; transparent?: boolean; opacity?: number; side?: THREE.Side; map?: THREE.Texture | null } = {}): THREE.MeshToonMaterial {
  const key = `${new THREE.Color(color).getHexString()}|${opts.emissive ?? ''}|${opts.emissiveIntensity ?? ''}|${opts.transparent ?? ''}|${opts.opacity ?? ''}|${opts.side ?? ''}|${opts.map?.uuid ?? ''}`;
  const hit = matCache.get(key);
  if (hit) return hit as THREE.MeshToonMaterial;
  const m = new THREE.MeshToonMaterial({
    color,
    gradientMap: gradientMap(),
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 1,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
    map: opts.map ?? null,
  });
  matCache.set(key, m);
  return m;
}

/** Shared vertex-coloured toon material used by all merged static scenery. */
let envMat: THREE.MeshToonMaterial | null = null;
export function envMaterial(): THREE.MeshToonMaterial {
  if (!envMat) envMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradientMap() });
  return envMat;
}
let envMatGlow: THREE.MeshBasicMaterial | null = null;
/** Unlit vertex-coloured material for lanterns, windows and other glowing scenery. */
export function glowMaterial(): THREE.MeshBasicMaterial {
  if (!envMatGlow) envMatGlow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  return envMatGlow;
}

/** Inverted-hull ink outline; works on skinned meshes because the offset is applied before skinning. */
export function outlineMaterial(width = 0.022, color: THREE.ColorRepresentation = 0x0d0a14): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uOutline = { value: width };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uOutline;')
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3( position ) + normalize( normal ) * uOutline;');
  };
  m.customProgramCacheKey = () => 'outline' + width;
  return m;
}

// ---------------- canvas textures ----------------
function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const texCache = new Map<string, THREE.Texture>();
function cached(key: string, make: () => THREE.Texture) {
  let t = texCache.get(key);
  if (!t) {
    t = make();
    texCache.set(key, t);
  }
  return t;
}

export const tex = {
  glow: () =>
    cached('glow', () =>
      canvasTex(128, 128, (g) => {
        const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        r.addColorStop(0, 'rgba(255,255,255,1)');
        r.addColorStop(0.25, 'rgba(255,255,255,0.75)');
        r.addColorStop(0.6, 'rgba(255,255,255,0.18)');
        r.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = r;
        g.fillRect(0, 0, 128, 128);
      }),
    ),
  /** Anime impact star */
  star: () =>
    cached('star', () =>
      canvasTex(256, 256, (g) => {
        g.translate(128, 128);
        const spikes = 14;
        g.beginPath();
        for (let i = 0; i < spikes * 2; i++) {
          const a = (i / (spikes * 2)) * Math.PI * 2;
          const r = i % 2 === 0 ? 118 - (i % 4 === 0 ? 0 : 30) : 34;
          g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        g.closePath();
        g.fillStyle = '#fff';
        g.fill();
        const r = g.createRadialGradient(0, 0, 0, 0, 0, 60);
        r.addColorStop(0, 'rgba(255,255,255,1)');
        r.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = r;
        g.beginPath();
        g.arc(0, 0, 60, 0, Math.PI * 2);
        g.fill();
      }),
    ),
  spark: () =>
    cached('spark', () =>
      canvasTex(64, 64, (g) => {
        const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        r.addColorStop(0, 'rgba(255,255,255,1)');
        r.addColorStop(0.35, 'rgba(255,255,255,0.9)');
        r.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = r;
        g.fillRect(0, 0, 64, 64);
      }),
    ),
  smoke: () =>
    cached('smoke', () =>
      canvasTex(128, 128, (g) => {
        for (let i = 0; i < 9; i++) {
          const x = 64 + Math.cos(i * 0.7) * 24 * Math.random(), y = 64 + Math.sin(i * 1.3) * 24 * Math.random();
          const r = g.createRadialGradient(x, y, 0, x, y, 40);
          r.addColorStop(0, 'rgba(255,255,255,0.55)');
          r.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = r;
          g.fillRect(0, 0, 128, 128);
        }
      }),
    ),
  /** Slash smear: a crescent that is bright on the leading edge and fades out behind. */
  slash: () =>
    cached('slash', () =>
      canvasTex(256, 64, (g) => {
        const lg = g.createLinearGradient(0, 0, 256, 0);
        lg.addColorStop(0, 'rgba(255,255,255,0)');
        lg.addColorStop(0.7, 'rgba(255,255,255,0.55)');
        lg.addColorStop(1, 'rgba(255,255,255,1)');
        g.fillStyle = lg;
        g.beginPath();
        g.moveTo(0, 32);
        g.quadraticCurveTo(128, 8, 256, 4);
        g.lineTo(256, 60);
        g.quadraticCurveTo(128, 56, 0, 32);
        g.fill();
      }),
    ),
  ring: () =>
    cached('ring', () =>
      canvasTex(256, 256, (g) => {
        const r = g.createRadialGradient(128, 128, 70, 128, 128, 128);
        r.addColorStop(0, 'rgba(255,255,255,0)');
        r.addColorStop(0.75, 'rgba(255,255,255,0.9)');
        r.addColorStop(0.85, 'rgba(255,255,255,1)');
        r.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = r;
        g.fillRect(0, 0, 256, 256);
      }),
    ),
  /** Jutsu circle drawn under the caster. */
  sigil: (glyph: string, color: string) =>
    cached('sigil' + glyph + color, () =>
      canvasTex(512, 512, (g) => {
        g.translate(256, 256);
        g.strokeStyle = color;
        g.fillStyle = color;
        g.shadowColor = color;
        g.shadowBlur = 18;
        g.lineWidth = 10;
        g.beginPath();
        g.arc(0, 0, 236, 0, Math.PI * 2);
        g.stroke();
        g.lineWidth = 4;
        g.beginPath();
        g.arc(0, 0, 206, 0, Math.PI * 2);
        g.stroke();
        for (let i = 0; i < 12; i++) {
          g.save();
          g.rotate((i / 12) * Math.PI * 2);
          g.font = 'bold 26px serif';
          g.textAlign = 'center';
          g.fillText('卍火水雷風土心刃影月星龍'[i], 0, -214);
          g.restore();
        }
        g.lineWidth = 5;
        g.beginPath();
        for (let i = 0; i <= 6; i++) {
          const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
          const a2 = ((i + 2) / 6) * Math.PI * 2 - Math.PI / 2;
          g.moveTo(Math.cos(a) * 190, Math.sin(a) * 190);
          g.lineTo(Math.cos(a2) * 190, Math.sin(a2) * 190);
        }
        g.stroke();
        g.beginPath();
        g.arc(0, 0, 96, 0, Math.PI * 2);
        g.stroke();
        g.font = 'bold 120px serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(glyph, 0, 6);
      }),
    ),
  speedLines: () =>
    cached('speed', () =>
      canvasTex(64, 256, (g) => {
        const lg = g.createLinearGradient(0, 0, 0, 256);
        lg.addColorStop(0, 'rgba(255,255,255,0)');
        lg.addColorStop(0.5, 'rgba(255,255,255,1)');
        lg.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = lg;
        g.fillRect(28, 0, 8, 256);
      }),
    ),
  /** Swirly noise strip used for tornadoes, water and fire columns. */
  swirl: () =>
    cached('swirl', () => {
      const t = canvasTex(128, 256, (g) => {
        g.fillStyle = 'rgba(255,255,255,0)';
        g.fillRect(0, 0, 128, 256);
        for (let i = 0; i < 40; i++) {
          const y = Math.random() * 256;
          const w = 20 + Math.random() * 90;
          const x = Math.random() * 128;
          g.strokeStyle = `rgba(255,255,255,${0.3 + Math.random() * 0.7})`;
          g.lineWidth = 2 + Math.random() * 7;
          g.beginPath();
          g.moveTo(x, y);
          g.quadraticCurveTo(x + w / 2, y - 10, x + w, y - 4);
          g.stroke();
          g.beginPath();
          g.moveTo(x - 128, y);
          g.quadraticCurveTo(x - 128 + w / 2, y - 10, x - 128 + w, y - 4);
          g.stroke();
        }
      });
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    }),
};

export function makeCanvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  return canvasTex(w, h, draw);
}
