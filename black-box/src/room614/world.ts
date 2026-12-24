import * as THREE from 'three';
import type { Materials, Maps } from '../engine/materials';
import { Stage } from '../engine/stage';
import { ALBEDO } from './albedo';
import { buildArchitecture, SPOTS } from './architecture';
import { buildFurniture, type Glow } from './furniture';
import { L } from './layout';
import { canvas, texture } from './textures';
import { RainWindow } from './window';

/** Full-power colour of each light group. */
const ROOM_LIGHT = [[1.0, 0.56, 0.25], [1.0, 0.66, 0.36], [1.0, 0.84, 0.66], [0.3, 0.44, 0.78]].map(c => new THREE.Vector3(...(c as [number, number, number])));
const ROOM_GAIN = [5.4, 5.2, 4.2, 1.1];
const HALL_LIGHT = new THREE.Vector3(1.0, 0.6, 0.3).multiplyScalar(5.5);

/** The suite as a place: fixed geometry, light, weather and the room inside the mirror. No puzzle knowledge. */
export class World {
  readonly stage: Stage;
  readonly scene = new THREE.Scene();
  readonly rain = new RainWindow();
  readonly mirrorRoom = new THREE.Group();
  /** Current and target level of each light group. */
  readonly level = { room: [1, 1, 1, 1], hall: [1, 1, 1, 1] };
  readonly target = { room: [1, 1, 1, 1], hall: [1, 1, 1, 1] };
  private glows: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; g: Glow; base: THREE.Color }[] = [];
  private twins: { from: THREE.Object3D; to: THREE.Object3D }[] = [];
  private flicker = { group: -1, t: 0, dur: 0 };
  hallOpen = false;
  baked = false;

  constructor(readonly mats: Materials, readonly maps: Maps) {
    this.stage = new Stage(mats);
    buildArchitecture(this.stage);
    const glows = buildFurniture(this.stage);
    this.stage.finish();
    for (const z of Object.values(this.stage.zones)) this.scene.add(z);
    this.scene.add(this.rain.mesh, this.mirrorRoom);
    this.scene.background = new THREE.Color('#05070b');
    this.addGlows(glows);
    this.buildMirrorRoom();
  }

  async loadBake(url: string) {
    this.stage.applyFallback();
    try {
      const r = await fetch(url);
      if (!r.ok || !r.body) return;
      let buf = await r.arrayBuffer();
      // Some servers unpack gzip on their own; only do it when the magic bytes are still there.
      const b = new Uint8Array(buf);
      if (b[0] === 0x1f && b[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      this.baked = this.stage.applyBake(buf);
      if (!this.baked) console.warn('[black box] Light bake does not match the geometry. Run "npm run bake".');
    } catch (e) { console.warn('[black box] No baked light:', e); }
  }
  exportForBake() { return this.stage.exportForBake(ALBEDO); }

  private addGlows(glows: Glow[]) {
    const [c, g] = canvas(8, 128), q = g.createLinearGradient(0, 0, 0, 128);
    q.addColorStop(0, '#d9a05c'); q.addColorStop(0.45, '#ffe2b0'); q.addColorStop(1, '#c98d4c'); g.fillStyle = q; g.fillRect(0, 0, 8, 128);
    const shadeTex = texture(c); shadeTex.wrapS = THREE.RepeatWrapping;
    const [h, hg] = canvas(128, 128), rq = hg.createRadialGradient(64, 64, 0, 64, 64, 64);
    rq.addColorStop(0, 'rgba(255,255,255,0.55)'); rq.addColorStop(0.25, 'rgba(255,255,255,0.16)'); rq.addColorStop(1, 'rgba(255,255,255,0)'); hg.fillStyle = rq; hg.fillRect(0, 0, 128, 128);
    const halo = texture(h);
    for (const k of glows) {
      const base = k.kind === 'shade' ? new THREE.Color(1.5, 1.05, 0.62) : k.group === 2 ? new THREE.Color(3, 2.7, 2.2) : new THREE.Color(4, 2.9, 1.7);
      if (k.kind === 'shade') { const uv = k.geo.attributes.uv; k.geo.computeBoundingBox(); const b = k.geo.boundingBox!, p = k.geo.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), (p.getY(i) - b.min.y) / (b.max.y - b.min.y)); }
      const m = new THREE.Mesh(k.geo, new THREE.MeshBasicMaterial({ color: base, map: k.kind === 'shade' ? shadeTex : null, side: THREE.DoubleSide }));
      m.position.fromArray(k.pos); m.updateMatrix(); m.matrixAutoUpdate = false;
      this.stage.zones[k.group === 2 ? 'bath' : 'main'].add(m);
      this.glows.push({ mesh: m, g: k, base });
      if (k.kind === 'bulb') {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: k.group === 2 ? '#ffe9c8' : '#ffb867', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }));
        s.position.fromArray(k.pos); s.scale.setScalar(k.group === 2 ? 0.55 : k.group === 0 ? 1.15 : 0.6);
        this.stage.zones[k.group === 2 ? 'bath' : 'main'].add(s);
        this.glows.push({ mesh: s as unknown as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>, g: k, base: s.material.color.clone() });
      }
    }
    for (const l of this.stage.lights.filter(x => x.region === 'hall')) { // hall sconce glass
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.08, 6, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.1, 1.2) }));
      m.position.set(l.pos[0], l.pos[1] - 0.01, l.pos[2] + (l.pos[2] < 6.9 ? -0.03 : 0.03));
      this.stage.zones.hall.add(m);
      this.glows.push({ mesh: m, g: { group: l.group, region: 'hall', geo: m.geometry, pos: l.pos, kind: 'bulb' }, base: m.material.color.clone() });
    }
    for (const [x, z, zone, grp] of [[2.2, 3.1, 'corridor', 1], [2.2, 4.9, 'corridor', 1], [0.2, 4.4, 'bath', 2], ...SPOTS.map(p => [p[0], p[1], 'main', 1] as const)] as const) { // recessed lamps
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.045, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 2.8, 2) }));
      m.rotation.x = Math.PI / 2; m.position.set(x, (zone === 'main' ? 2.8 : 2.5) - 0.0015, z); this.stage.zones[zone].add(m);
      this.glows.push({ mesh: m, g: { group: grp, region: 'room', geo: m.geometry, pos: [], kind: 'bulb' }, base: m.material.color.clone() });
    }
  }

  /**
   * The bathroom mirror is a doorway into a reversed copy of the bathroom and corridor. That costs
   * one extra pass over cheap baked geometry, is exact for both eyes, and leaves the player out of it.
   */
  private buildMirrorRoom() {
    const mx = L.mirror, x = L.bath.x0;
    this.mirrorRoom.matrixAutoUpdate = false;
    this.mirrorRoom.matrix.makeScale(-1, 1, 1).setPosition(2 * x, 0, 0);
    this.mats.mirrorX.value = x;
    for (const z of ['bath', 'corridor'] as const) for (const o of this.stage.zones[z].children) {
      if (o instanceof THREE.Sprite) continue;
      const c = o.clone(); c.matrixAutoUpdate = false; c.matrix.copy(o.matrix); if (o.matrixAutoUpdate) { o.updateMatrix(); c.matrix.copy(o.matrix); }
      this.mirrorRoom.add(c);
    }
    const [cv, g] = canvas(512, 384); g.clearRect(0, 0, 512, 384);
    for (let i = 0; i < 240; i++) { const a = Math.random(), px = Math.random() * 512, py = Math.random() * 384; g.fillStyle = `rgba(220,228,225,${a * 0.05})`; g.beginPath(); g.ellipse(px, py, 2 + a * 22, 2 + a * 9, a * 6, 0, 7); g.fill(); }
    const e = g.createRadialGradient(256, 192, 150, 256, 192, 330); e.addColorStop(0, 'rgba(12,18,16,0.05)'); e.addColorStop(1, 'rgba(12,18,16,0.5)'); g.fillStyle = e; g.fillRect(0, 0, 512, 384);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(mx.z1 - mx.z0, mx.y1 - mx.y0), new THREE.MeshBasicMaterial({ map: texture(cv), transparent: true, depthWrite: false }));
    glass.rotation.y = Math.PI / 2; glass.position.set(x + 0.001, (mx.y0 + mx.y1) / 2, (mx.z0 + mx.z1) / 2);
    this.stage.zones.bath.add(glass);
  }
  /** Gives a moving object a reflection that follows it. */
  reflect(from: THREE.Object3D, twin: THREE.Object3D) { twin.matrixAutoUpdate = false; this.mirrorRoom.add(twin); this.twins.push({ from, to: twin }); }

  /** Reflections for metal and glass, captured from the lit room itself. */
  captureEnvironment(renderer: THREE.WebGLRenderer) {
    this.update(0, new THREE.Vector3(0.6, 1.5, 0.6));
    const p = new THREE.PMREMGenerator(renderer);
    this.scene.environment = p.fromScene(this.scene, 0.01, 0.05, 40, { position: new THREE.Vector3(0.7, 1.45, 0.7) }).texture;
    p.dispose();
  }

  /** Brief power dip on a light group. */
  flickerLights(group: number, dur = 0.8) { this.flicker = { group, t: 0, dur }; }

  update(dt: number, cam: THREE.Vector3) {
    this.rain.update(dt);
    const lv = this.level, k = 1 - Math.exp(-dt * 14);
    for (const r of ['room', 'hall'] as const) for (let i = 0; i < 4; i++) lv[r][i] += (this.target[r][i] - lv[r][i]) * (dt ? k : 1);
    let dip = 1;
    if (this.flicker.t < this.flicker.dur) { this.flicker.t += dt; dip = this.rain.reduceFlash ? 0.75 : 0.35 + 0.65 * Math.abs(Math.sin(this.flicker.t * 31) * Math.sin(this.flicker.t * 13)); }
    const eff = (g: number) => lv.room[g] * (this.flicker.group === g || this.flicker.group === 9 ? dip : 1);
    const G = this.mats.lights.color;
    for (let i = 0; i < 4; i++) G.room[i].copy(ROOM_LIGHT[i]).multiplyScalar(ROOM_GAIN[i] * (i === 3 ? lv.room[3] : eff(i)));
    G.room[3].addScaledVector(new THREE.Vector3(0.8, 0.9, 1.2), this.rain.flash * 5);
    for (let i = 0; i < 4; i++) G.hall[i].copy(HALL_LIGHT).multiplyScalar(lv.hall[i]);
    for (const g of this.glows) g.mesh.material.color.copy(g.base).multiplyScalar(0.02 + 0.98 * (g.g.region === 'hall' ? lv.hall[g.g.group] : eff(g.g.group)));
    this.rain.warm.value = eff(0);

    // Only draw the parts of the suite that can be seen from here.
    const Z = this.stage.zones, inHall = cam.z > 5.8, inBath = cam.x < 1.35 && cam.z > 2.6 && !inHall, inCorr = !inBath && cam.z > 2.5 && !inHall;
    Z.hall.visible = inHall || this.hallOpen;
    Z.main.visible = !inBath || cam.x > 0.4;
    this.rain.mesh.visible = Z.main.visible;
    this.mirrorRoom.visible = inBath || (inCorr && cam.z > 2.9 && cam.z < 5.2);
    if (this.mirrorRoom.visible) for (const t of this.twins) { t.from.updateWorldMatrix(true, false); t.to.matrix.copy(t.from.matrixWorld); }
  }
}
