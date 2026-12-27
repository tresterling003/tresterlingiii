import * as THREE from 'three';
import type { Geo } from '../engine/geo';
import type { Materials } from '../engine/materials';
import { Stage, type Zone } from '../engine/stage';
import { canvas, texture } from '../room614/textures';

export interface PlaceOptions { zones?: Zone[]; density?: Record<Zone, number>; probes: { min: number[]; max: number[]; n: number[] }; /** Colour and strength of the four light groups. */ lights: [string, number][]; background?: string }

/** A room as a place: its fixed geometry, its four groups of light and the things that glow. */
export class Place {
  readonly scene = new THREE.Scene(); readonly stage: Stage;
  readonly level = [1, 1, 1, 1]; readonly target = [1, 1, 1, 1]; readonly color: THREE.Vector3[]; readonly gain: number[];
  /** Follows sudden changes at once when true, for flicker made by a room itself. */
  snap = false; reduceFlash = false;
  /** 1 is normal. 0 is a power cut. Rooms set lightsOut and it fades there quickly. */
  lightsOut = 0; power = 1;
  private glows: { m: THREE.MeshBasicMaterial | THREE.SpriteMaterial; base: THREE.Color; group: number }[] = []; private dip = { g: -1, t: 0, dur: 0 }; private halo: THREE.Texture | null = null;
  constructor(readonly mats: Materials, readonly o: PlaceOptions) {
    this.stage = new Stage(mats, o.zones ?? ['main'], o.density); this.stage.probes = o.probes;
    this.color = [0, 1, 2, 3].map(i => { const c = new THREE.Color(o.lights[i]?.[0] ?? '#000'); return new THREE.Vector3(c.r, c.g, c.b); }); this.gain = [0, 1, 2, 3].map(i => o.lights[i]?.[1] ?? 0);
    this.scene.background = new THREE.Color(o.background ?? '#05070b'); for (const z of Object.values(this.stage.zones)) this.scene.add(z);
  }
  /** A thing that shines with one of the light groups. halo: size of its soft glow. */
  glow(group: number, geo: Geo, pos: number[], color: string, gain = 2.5, halo = 0, zone: Zone = Object.keys(this.stage.zones)[0]) {
    const base = new THREE.Color(color).multiplyScalar(gain), mat = new THREE.MeshBasicMaterial({ color: base, side: THREE.DoubleSide }), m = new THREE.Mesh(geo, mat); m.position.fromArray(pos); this.stage.zones[zone].add(m); this.glows.push({ m: mat, base, group });
    if (halo) {
      if (!this.halo) { const [h, g] = canvas(128, 128), q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,0.55)'); q.addColorStop(0.25, 'rgba(255,255,255,0.16)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); this.halo = texture(h); }
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.halo, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5 })); s.position.fromArray(pos); s.scale.setScalar(halo); this.stage.zones[zone].add(s); this.glows.push({ m: s.material, base: s.material.color.clone(), group });
    }
    return m;
  }
  /** Turns everything that shines with these groups, and their light, towards another colour. */
  tint(groups: number[], color: string, k: number) { const c = new THREE.Color(color); for (const g of this.glows) if (groups.includes(g.group)) { const m = Math.max(g.base.r, g.base.g, g.base.b); g.base.lerp(c.clone().multiplyScalar(m), k); } for (const i of groups) this.color[i].lerp(new THREE.Vector3(c.r, c.g, c.b), k); }
  flicker(g: number, dur = 0.8) { this.dip = { g, t: 0, dur }; }
  /** Reflections for metal and glass, captured from the lit room itself. */
  captureEnvironment(r: THREE.WebGLRenderer, at: number[]) { this.update(0); const p = new THREE.PMREMGenerator(r); this.scene.environment = p.fromScene(this.scene, 0.01, 0.05, 40, { position: new THREE.Vector3().fromArray(at) }).texture; p.dispose(); }
  update(dt: number) {
    const k = dt ? 1 - Math.exp(-dt * 12) : 1; let dip = 1; const d = this.dip;
    if (d.t < d.dur) { d.t += dt; dip = this.reduceFlash ? 0.75 : 0.3 + 0.7 * Math.abs(Math.sin(d.t * 31) * Math.sin(d.t * 13)); }
    this.power += ((this.reduceFlash ? 1 - this.lightsOut * 0.6 : 1 - this.lightsOut) - this.power) * (dt ? 1 - Math.exp(-dt * (this.reduceFlash ? 3 : 25)) : 1);
    const eff = (g: number) => this.power * this.level[g] * (d.g === g || d.g === 9 ? dip : 1), G = this.mats.lights.color.room;
    for (let i = 0; i < 4; i++) { this.level[i] += (this.target[i] - this.level[i]) * (this.snap ? 1 : k); G[i].copy(this.color[i]).multiplyScalar(this.gain[i] * eff(i)); }
    for (const g of this.glows) g.m.color.copy(g.base).multiplyScalar(g.group < 0 ? 1 : 0.02 + 0.98 * eff(g.group));
  }
}
