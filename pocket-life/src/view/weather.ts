import * as THREE from 'three';
import { Rng } from '../sim/rng';
import { WORLD_R } from '../sim/terrain';
import type { WeatherType } from '../sim/types';

const DROPS = 2600, FLAKES = 2600;
export const GLOOM: Record<WeatherType, number> = { clear: 0, cloudy: 0.5, rain: 0.75, storm: 1, snow: 0.5, fog: 0.6 };

/** Rain, snow and lightning. Covers the whole island from above, or a box around you at street level. */
export class WeatherView {
  readonly group = new THREE.Group();
  onThunder: () => void = () => {};
  private rain: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private snow: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private bolt: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private amount = { rain: 0, snow: 0 };
  private next = 2;

  constructor() {
    const r = new Rng(5), uniforms = () => ({ time: { value: 0 }, centre: { value: new THREE.Vector3() }, extent: { value: new THREE.Vector3() }, amount: { value: 0 }, streak: { value: 1 }, limit: { value: WORLD_R }, px: { value: 1 } });
    const place = `uniform float time, streak, limit, px; uniform vec3 centre, extent; attribute vec4 seed; varying float keep;
      vec3 at(float speed, vec2 drift){ vec3 s = seed.xyz; s.y = fract(s.y - time * speed * (0.8 + 0.4 * seed.w)); s.xz = fract(s.xz + drift * s.y - centre.xz / extent.xz); vec3 p = (s - vec3(0.5, 0.0, 0.5)) * extent + centre; keep = step(length(p.xz), limit); return p; }`;
    const lines = new Float32Array(DROPS * 8), ends = new Float32Array(DROPS * 2);
    for (let i = 0; i < DROPS; i++) { const s = [r.next(), r.next(), r.next(), r.next()]; lines.set(s, i * 8); lines.set(s, i * 8 + 4); ends[i * 2 + 1] = 1; }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * 6), 3)); lg.setAttribute('seed', new THREE.BufferAttribute(lines, 4)); lg.setAttribute('end', new THREE.BufferAttribute(ends, 1));
    this.rain = new THREE.LineSegments(lg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: uniforms(),
      vertexShader: `${place} attribute float end; varying float fade; void main(){ vec3 p = at(1.5, vec2(0.05, 0.02)); p.y += end * streak; p.x -= end * streak * 0.08; fade = end; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: 'uniform float amount; varying float keep, fade; void main(){ if (keep < 0.5) discard; gl_FragColor = vec4(0.78, 0.87, 0.95, amount * (0.5 - 0.35 * fade)); }' }));
    const flakes = new Float32Array(FLAKES * 4);
    for (let i = 0; i < flakes.length; i++) flakes[i] = r.next();
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FLAKES * 3), 3)); sg.setAttribute('seed', new THREE.BufferAttribute(flakes, 4));
    this.snow = new THREE.Points(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: uniforms(),
      vertexShader: `${place} void main(){ vec3 p = at(0.1, vec2(0.1, 0.06)); p.x += sin(time + seed.w * 40.0) * streak * 0.4; p.z += cos(time * 0.8 + seed.w * 60.0) * streak * 0.4; vec4 v = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = clamp(px / -v.z, 1.5, 14.0) * (0.6 + 0.7 * seed.w); }`,
      fragmentShader: 'uniform float amount; varying float keep; void main(){ float d = length(gl_PointCoord - 0.5); if (keep < 0.5 || d > 0.5) discard; gl_FragColor = vec4(1.0, 1.0, 1.0, amount * smoothstep(0.5, 0.2, d)); }' }));
    this.bolt = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 2 * 26), 3)), new THREE.LineBasicMaterial({ color: '#f4f2ff', transparent: true, opacity: 0 }));
    for (const o of [this.rain, this.snow, this.bolt]) { o.frustumCulled = false; o.renderOrder = 6; this.group.add(o); }
  }
  /** `person` is where you stand, or null when looking down on the island. Returns true when lightning strikes. */
  update(dt: number, seconds: number, type: WeatherType, person: { x: number; y: number; z: number } | null, scale: number, indoors: boolean): boolean {
    const want = { rain: type === 'rain' ? 0.75 : type === 'storm' ? 1 : 0, snow: type === 'snow' ? 1 : 0 }, k = 1 - Math.exp(-dt * 1.5);
    for (const key of ['rain', 'snow'] as const) {
      this.amount[key] += (want[key] - this.amount[key]) * k;
      const o = this[key], u = o.material.uniforms;
      o.visible = this.amount[key] > 0.02 && !indoors;
      u.time!.value = person ? seconds : seconds * 0.5; u.amount!.value = this.amount[key];
      if (person) { u.centre!.value.set(person.x, person.y - 1, person.z); u.extent!.value.set(26, 13, 26); u.streak!.value = 0.55; }
      else { u.centre!.value.set(0, 0, 0); u.extent!.value.set(WORLD_R * 2, 52, WORLD_R * 2); u.streak!.value = 3.4; }
      u.px!.value = person ? 34 : 6 * scale * 150;
    }
    this.bolt.material.opacity *= Math.exp(-dt * 6);
    this.bolt.visible = this.bolt.material.opacity > 0.02 && !indoors;
    if (type !== 'storm' || (this.next -= dt) > 0) return false;
    this.next = 3 + Math.random() * 8;
    const P = this.bolt.geometry.getAttribute('position') as THREE.BufferAttribute, a = Math.random() * 6.28, r = person ? 45 + Math.random() * 50 : Math.random() * 80;
    let x = Math.cos(a) * r + (person?.x ?? 0), z = Math.sin(a) * r + (person?.z ?? 0), y = 62;
    for (let i = 0; i < 26; i++) { P.setXYZ(i * 2, x, y, z); x += (Math.random() - 0.5) * 5; z += (Math.random() - 0.5) * 5; y -= 62 / 26; P.setXYZ(i * 2 + 1, x, Math.max(0, y), z); }
    P.needsUpdate = true;
    this.bolt.material.opacity = 1;
    this.onThunder();
    return true;
  }
}
