import * as THREE from 'three';
import { clamp } from '../sim/rng';
import { WORLD_R } from '../sim/terrain';
import { MAX_SCALE, MIN_SCALE, type Placement, type Spot, type Stage } from '../view/stage';
import { Palette } from './palette';
import type { Life } from '../life/life';
import type { Toolbox } from './tools';

interface Hand {
  index: number; ray: THREE.Group; grip: THREE.Group; line: THREE.Line; tip: THREE.Mesh;
  source: XRInputSource | null; trigger: boolean; grab: boolean; using: boolean; startY: number; spot: Spot | null; stickReady: boolean;
}
const UP = new THREE.Vector3(0, 1, 0);

/** VR and mixed reality: tracked controllers, or bare hands where pinching acts as the trigger. */
export class HeadsetInput {
  readonly rig = new THREE.Group();
  readonly palette: Palette;
  readonly deck: THREE.Group;
  mode: 'none' | 'vr' | 'mr' = 'none';
  /** Where the island sat last time, kept separately from the desktop view. */
  saved: Placement | null = null;
  onEnd: () => void = () => {};
  onStart: () => void = () => {};
  onPick: (origin: THREE.Vector3, dir: THREE.Vector3) => void = () => {};
  onFeel: (hand: THREE.Vector3) => void = () => {};
  private hands: Hand[] = [];
  private hold: { ids: string; mid: THREE.Vector3; angle: number; dist: number; from: Placement } | null = null;
  private desktop: Placement | null = null;
  private needsPlacing = false;
  private buzz = 0;

  private veil = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), new THREE.MeshBasicMaterial({ color: '#17130f', side: THREE.BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
  private step: { to: 'in' | 'out'; t: number } | null = null;
  private miniature: Placement | null = null;
  private lastEye: THREE.Vector3 | null = null;
  private snapped = true;

  constructor(private stage: Stage, private tools: Toolbox, private life: Life) {
    this.palette = new Palette(stage, tools, life);
    this.veil.renderOrder = 100;
    this.veil.visible = false;
    this.palette.onLive = () => { if (!this.step) this.step = { to: life.active ? 'out' : 'in', t: 0 }; };
    this.palette.board.visible = false;
    this.palette.onLeave = () => void stage.renderer.xr.getSession()?.end();
    this.palette.onRecentre = () => { this.needsPlacing = true; this.saved = null; };
    this.deck = deck();
    this.deck.visible = false;
    stage.scene.add(this.rig, this.deck, this.veil);
    const xr = stage.renderer.xr;
    for (let i = 0; i < 2; i++) {
      const ray = xr.getController(i), grip = xr.getControllerGrip(i);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), new THREE.LineBasicMaterial({ color: '#fff1d0', transparent: true, opacity: 0.55 }));
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.006, 12, 8), new THREE.MeshBasicMaterial({ color: '#f2a73d' }));
      line.frustumCulled = false;
      const h: Hand = { index: i, ray, grip, line, tip, source: null, trigger: false, grab: false, using: false, startY: 0, spot: null, stickReady: true };
      ray.add(line);
      grip.add(wand());
      this.rig.add(ray, grip, tip);
      ray.addEventListener('connected', (e) => { h.source = (e as unknown as { data: XRInputSource }).data; this.arrange(); });
      ray.addEventListener('disconnected', () => { this.drop(h); h.source = null; this.arrange(); });
      ray.addEventListener('selectstart', () => this.triggerDown(h));
      ray.addEventListener('selectend', () => this.triggerUp(h));
      ray.addEventListener('squeezestart', () => { h.grab = true; if (this.life.active && !this.carrier(h)) this.life.use(true); });
      ray.addEventListener('squeezeend', () => { h.grab = false; });
      this.hands.push(h);
    }
  }
  static async support(): Promise<{ vr: boolean; mr: boolean }> {
    const xr = navigator.xr, ask = async (m: XRSessionMode) => { try { return !!(await xr?.isSessionSupported(m)); } catch { return false; } };
    return { vr: await ask('immersive-vr'), mr: await ask('immersive-ar') };
  }

  async start(kind: 'vr' | 'mr'): Promise<void> {
    const session = await navigator.xr!.requestSession(kind === 'vr' ? 'immersive-vr' : 'immersive-ar', { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking', 'bounded-floor'] });
    const { stage } = this, xr = stage.renderer.xr;
    this.mode = kind;
    this.desktop = { ...stage.place };
    this.deck.visible = stage.sky.dome.visible = kind === 'vr';
    this.palette.board.visible = true;
    this.palette.message = 'Hold a grip to move the island, both to turn and resize';
    stage.shadowEvery = 3;
    stage.shadowCentre = null;
    this.needsPlacing = true;
    xr.setReferenceSpaceType('local-floor');
    xr.setFoveation(0.6);
    session.addEventListener('end', () => {
      if (this.life.active) this.stepOut();
      this.step = null; this.veil.visible = false;
      this.saved = { ...stage.place };
      for (const h of this.hands) this.drop(h);
      this.mode = 'none';
      this.hold = null;
      this.deck.visible = this.palette.board.visible = false;
      stage.sky.dome.visible = true;
      stage.shadowEvery = 1;
      if (this.desktop) Object.assign(stage.place, this.desktop);
      this.tools.preview(null);
      this.onEnd();
    });
    await xr.setSession(session);
    this.onStart();
  }

  /** Board in the left hand, or in whichever hand is not the only one tracked. */
  private arrange(): void {
    const left = this.hands.find((h) => h.source?.handedness === 'left');
    const holder = left ?? null;
    this.palette.board.removeFromParent();
    if (holder) (holder.source!.hand ? holder.ray : holder.grip).add(this.palette.board);
    else this.rig.add(this.palette.board);
    for (const h of this.hands) h.grip.visible = !h.source?.hand;
  }
  private drop(h: Hand): void { if (h.using) { h.using = false; this.tools.end(); } h.trigger = h.grab = false; }
  private carrier(h: Hand): boolean { return this.palette.board.parent === h.ray || this.palette.board.parent === h.grip; }

  private aim(h: Hand): THREE.Ray {
    const r = new THREE.Ray();
    r.origin.setFromMatrixPosition(h.ray.matrixWorld);
    r.direction.set(0, 0, -1).transformDirection(h.ray.matrixWorld);
    return r;
  }
  private triggerDown(h: Hand): void {
    h.trigger = true;
    // Two bare hands pinching together means "hold the island", so let go of any tool.
    if (h.source?.hand && this.hands.every((o) => o.trigger)) { for (const o of this.hands) if (o.using) { o.using = false; this.tools.end(); } return; }
    if (this.carrier(h)) return;
    const ray = this.aim(h);
    if (this.palette.hover(ray) !== null) { if (this.palette.press()) this.pulse(h, 0.5, 25); return; }
    if (this.life.active) { this.life.use(); this.pulse(h, 0.3, 20); return; }
    if (this.hands.some((o) => o.using) || this.hold) return;
    if (!this.tools.usesGround) { this.onPick(ray.origin, ray.direction); this.palette.refresh(); this.pulse(h, 0.3, 20); return; }
    const at = this.touch(h) ?? this.stage.ground(ray.origin, ray.direction);
    if (!at) return;
    h.using = true; h.spot = at; h.startY = ray.origin.y;
    this.tools.begin(at);
    this.pulse(h, 0.4, 30);
  }
  private triggerUp(h: Hand): void { h.trigger = false; if (h.using) { h.using = false; this.tools.end(); } }

  /** Reaching right into the island uses the ground under the fingertip instead of the pointing ray. */
  private touch(h: Hand): Spot | null {
    const o = new THREE.Vector3().setFromMatrixPosition(h.ray.matrixWorld), p = this.stage.toWorld(o.x, o.y, o.z), T = this.stage.world.terrain;
    if (Math.hypot(p.x, p.z) > WORLD_R) return null;
    const y = Math.max(0, T.heightAt(p.x, p.z)), gap = (p.y - y) * this.stage.place.scale;
    return gap < 0.035 && gap > -0.12 ? { x: p.x, y, z: p.z } : null;
  }
  private pulse(h: Hand, strength: number, ms: number): void {
    const a = h.source?.gamepad?.hapticActuators?.[0] as { pulse?(v: number, ms: number): Promise<boolean> } | undefined;
    void a?.pulse?.(strength, ms)?.catch(() => {});
  }

  update(dt: number, head: THREE.Object3D): void {
    if (this.mode === 'none') return;
    const { stage, tools, palette } = this, eye = new THREE.Vector3().setFromMatrixPosition(head.matrixWorld);
    if (this.needsPlacing && eye.y > 0.2) {
      this.needsPlacing = false;
      if (this.saved) Object.assign(stage.place, this.saved);
      else {
        // At a comfortable table height, within reach, in front of wherever the player is facing.
        const f = new THREE.Vector3(0, 0, -1).transformDirection(head.matrixWorld).setY(0).normalize();
        Object.assign(stage.place, { x: eye.x + f.x * 0.92, y: clamp(eye.y - 0.58, 0.5, 1.15), z: eye.z + f.z * 0.92, yaw: Math.atan2(-f.x, -f.z), scale: 1 / 190 });
      }
      this.deck.position.set(eye.x, 0, eye.z);
    }
    // With one hand or no controllers the board floats to the player's left.
    if (palette.board.parent === this.rig) {
      const f = new THREE.Vector3(0, 0, -1).transformDirection(head.matrixWorld).setY(0).normalize(), side = new THREE.Vector3().crossVectors(UP, f);
      palette.board.position.lerp(eye.clone().addScaledVector(f, 0.42).addScaledVector(side, 0.28).setY(eye.y - 0.28), 1 - Math.exp(-dt * 4));
      palette.board.lookAt(eye);
    } else if (palette.board.parent) {
      palette.board.position.set(0.02, 0.1, -0.07);
      palette.board.rotation.set(-0.85, 0, 0);
    }
    this.blink(dt, eye);
    if (this.life.active) { this.live(dt, eye, head); return; }
    this.manipulate();
    this.sticks(dt);

    let brush: Spot | null = null, hovering = false;
    for (const h of this.hands) {
      const seen = !!h.source && !this.carrier(h);
      h.line.visible = h.tip.visible = seen;
      if (!seen) continue;
      const ray = this.aim(h), board = palette.hover(ray);
      hovering ||= board !== null;
      const near = this.touch(h), at = board === null ? near ?? stage.ground(ray.origin, ray.direction) : null;
      const reach = board ?? (near ? 0.01 : at ? stage.toRoom(at.x, at.y, at.z).distanceTo(ray.origin) : 0.6);
      h.line.scale.z = reach;
      h.tip.position.copy(ray.origin).addScaledVector(ray.direction, reach);
      if (h.using) {
        // Pulling is exaggerated a little so a small lift makes a real hill.
        tools.update(at, ((ray.origin.y - h.startY) / stage.place.scale) * 1.15, dt);
        this.buzz -= dt;
        if (this.buzz < 0) { this.buzz = 0.09; this.pulse(h, 0.16, 18); this.onFeel(ray.origin); }
        brush = tools.tool === 'pull' ? h.spot : at;
      } else if (!brush && tools.usesGround && board === null) brush = at;
    }
    if (!hovering) palette.hover(null);
    tools.preview(brush);
    palette.update();
  }

  /** Step between the miniature and full size behind a short blackout, because flying would feel sick. */
  private blink(dt: number, eye: THREE.Vector3): void {
    const s = this.step;
    if (s) {
      s.t += dt;
      if (s.t > 0.35) {
        this.step = null;
        this.life.fade = 1;
        if (s.to === 'in') {
          if (!this.life.world.player && !this.life.arrive()) { this.palette.message = 'Build a house first'; return; }
          this.miniature = { ...this.stage.place };
          Object.assign(this.stage.place, { scale: 1 });
          this.stage.applyPlacement(true);
          this.life.start(); this.life.turned = true; this.life.fade = 1;
          this.stage.depth = 1; this.stage.lamp.visible = true;
          this.stage.sky.dome.visible = true; this.deck.visible = false;
          this.lastEye = null;
          this.tools.preview(null);
          this.palette.message = 'Left stick walks, right stick turns. Trigger to use, grip for the second choice';
        } else { this.stepOut(); this.life.fade = 1; }
      }
    } else if (!this.life.active) this.life.fade = Math.max(0, this.life.fade - dt / 0.35);
    this.veil.position.copy(eye);
    this.veil.material.opacity = Math.max(this.life.fade, s ? s.t / 0.35 : 0);
    this.veil.visible = this.veil.material.opacity > 0.01;
  }
  private stepOut(): void {
    this.life.hand.removeFromParent();
    this.life.stop();
    this.stage.depth = 0; this.stage.lamp.visible = false;
    if (this.miniature) Object.assign(this.stage.place, this.miniature);
    this.stage.applyPlacement();
    this.stage.shadowCentre = null;
    this.stage.sky.dome.visible = this.deck.visible = this.mode === 'vr';
    this.palette.message = 'Back with the miniature';
    this.palette.refresh();
  }
  /** Walking about at full size. Your real steps and the stick both move you; walls stop both. */
  private live(dt: number, eye: THREE.Vector3, head: THREE.Object3D): void {
    const { life, stage } = this, p = stage.place, look = new THREE.Vector3(0, 0, -1).transformDirection(head.matrixWorld), facing = Math.atan2(look.x, look.z);
    if (life.turned) { p.yaw = facing - life.me.ry; life.turned = false; }
    const into = (x: number, z: number): [number, number] => { const c = Math.cos(p.yaw), s = Math.sin(p.yaw); return [x * c - z * s, x * s + z * c]; };
    let mx = 0, mz = 0;
    if (this.lastEye && !life.seat) { mx = eye.x - this.lastEye.x; mz = eye.z - this.lastEye.z; }
    this.lastEye = eye.clone();
    for (const h of this.hands) {
      const ax = h.source?.gamepad?.axes;
      if (!ax || ax.length < 4) continue;
      const x = Math.abs(ax[2]!) > 0.15 ? ax[2]! : 0, y = Math.abs(ax[3]!) > 0.15 ? ax[3]! : 0;
      if (h.source!.handedness === 'left') { const v = (life.riding ? 6.5 : life.race && Math.hypot(x, y) > 0.9 ? 4.4 : 2.1) * dt; mx += (-Math.sin(facing) * y - Math.cos(facing) * x) * v; mz += (-Math.cos(facing) * y + Math.sin(facing) * x) * v; }
      else if (Math.abs(x) > 0.7 && this.snapped) { this.snapped = false; p.yaw += (Math.sign(x) * Math.PI) / 6; }
      else if (Math.abs(x) < 0.3) this.snapped = true;
    }
    if (Math.hypot(mx, mz) > 1e-4) life.move(...into(mx, mz));
    life.face(facing - p.yaw);
    life.update(dt);
    // Slide the whole world so that where you stand in it is under your real feet.
    const s = life.seat, px = s?.x ?? life.me.x, pz = s?.z ?? life.me.z, c = Math.cos(p.yaw), n = Math.sin(p.yaw);
    p.x = eye.x - (px * c + pz * n); p.z = eye.z - (-px * n + pz * c); p.y = -life.floor;
    stage.applyPlacement(true);
    stage.shadowCentre = eye;
    let aimed = false;
    for (const h of this.hands) {
      const seen = !!h.source && !this.carrier(h);
      h.line.visible = h.tip.visible = seen;
      if (!seen) continue;
      const ray = this.aim(h), board = this.palette.hover(ray);
      if (life.hand.parent !== h.ray) { h.ray.add(life.hand); life.hand.position.set(0, 0.02, -0.08); life.hand.rotation.set(0, 0, 0); }
      if (board === null && !aimed) { const r = stage.localRay(ray.origin, ray.direction); life.aim(r.origin.clone(), r.direction.clone()); aimed = true; }
      const reach = board ?? (life.target ? stage.toRoom(life.target.at.x, life.target.at.y, life.target.at.z).distanceTo(ray.origin) : 0.5);
      h.line.scale.z = reach; h.tip.position.copy(ray.origin).addScaledVector(ray.direction, reach);
    }
    this.palette.update();
  }

  /** One grip carries the island; two grips also turn and resize it, like handling a globe. */
  private manipulate(): void {
    const hands = this.hands.filter((h) => h.source && (h.grab || (h.source.hand && h.trigger && !h.using && this.hands.every((o) => o.trigger)))), p = this.stage.place;
    if (!hands.length) { this.hold = null; return; }
    const pos = hands.map((h) => new THREE.Vector3().setFromMatrixPosition(h.ray.matrixWorld)), two = pos.length === 2;
    const mid = two ? pos[0]!.clone().add(pos[1]!).multiplyScalar(0.5) : pos[0]!, d = two ? pos[1]!.clone().sub(pos[0]!) : null;
    const angle = d ? Math.atan2(d.x, d.z) : 0, dist = d ? Math.max(0.04, d.length()) : 1, ids = hands.map((h) => h.index).join();
    if (this.hold?.ids !== ids) { this.hold = { ids, mid: mid.clone(), angle, dist, from: { ...p } }; return; }
    const { from, mid: m0 } = this.hold, scale = clamp((from.scale * dist) / this.hold.dist, MIN_SCALE, MAX_SCALE), k = scale / from.scale, a = angle - this.hold.angle, c = Math.cos(a), s = Math.sin(a);
    const x = (from.x - m0.x) * k, z = (from.z - m0.z) * k;
    p.x = mid.x + x * c + z * s; p.z = mid.z - x * s + z * c; p.y = mid.y + (from.y - m0.y) * k;
    p.yaw = from.yaw + a; p.scale = scale;
  }
  private sticks(dt: number): void {
    const p = this.stage.place;
    for (const h of this.hands) {
      const ax = h.source?.gamepad?.axes;
      if (!ax || ax.length < 4) continue;
      const x = Math.abs(ax[2]!) > 0.2 ? ax[2]! : 0, y = Math.abs(ax[3]!) > 0.2 ? ax[3]! : 0;
      if (h.source!.handedness === 'left') {
        p.yaw += x * dt * 1.3;
        p.scale = clamp(p.scale * Math.exp(-y * dt * 1.1), MIN_SCALE, MAX_SCALE);
      } else {
        if (y) this.tools.set({ radius: this.tools.radius * Math.exp(-y * dt * 1.4) });
        if (Math.abs(x) > 0.7 && h.stickReady) { h.stickReady = false; this.tools.cycle(Math.sign(x)); this.pulse(h, 0.4, 20); }
        else if (Math.abs(x) < 0.3) h.stickReady = true;
      }
    }
  }
}

function wand(): THREE.Group {
  const g = new THREE.Group(), wood = new THREE.MeshLambertMaterial({ color: '#8a6040' }), brass = new THREE.MeshLambertMaterial({ color: '#d9ab55' });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.085, 4, 12), wood), collar = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.0145, 0.012, 14), brass), tip = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.035, 12), brass);
  for (const m of [body, collar, tip]) m.rotation.x = -Math.PI / 2;
  collar.position.z = -0.05; tip.position.z = -0.078;
  g.add(body, collar, tip);
  return g;
}
/** A small round timber platform, so there is a floor to stand on in the sky. */
function deck(): THREE.Group {
  const g = new THREE.Group(), R = 1.7, tones = ['#a47c56', '#977150', '#ad8760', '#8e694a'].map((c) => new THREE.MeshLambertMaterial({ color: c }));
  for (let i = 0; i < 17; i++) {
    const x = -R + (i + 0.5) * ((2 * R) / 17), len = 2 * Math.sqrt(Math.max(0.02, R * R - x * x)), m = new THREE.Mesh(new THREE.BoxGeometry((2 * R) / 17 - 0.008, 0.05, len), tones[i % 4]);
    m.position.set(x, -0.026, 0);
    g.add(m);
  }
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R + 0.02, 0.045, 8, 48).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#6f5039' }));
  rim.position.y = -0.03;
  g.add(rim);
  return g;
}
