import * as THREE from 'three';
import { Item, Mover, type Interactions, type Target } from './interact';

/** Shows the player what they can use: a gold edge on whatever a hand is over, a slow glint on things worth taking, and a beacon for hints. */
export class Highlight {
  private edge = new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color('#ffd07a') } }, side: THREE.BackSide,
    vertexShader: 'void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal); p.xyz += n * (0.0018 + 0.0022 * -p.z); gl_Position = projectionMatrix * p; }', fragmentShader: 'uniform vec3 uC; void main(){ gl_FragColor = vec4(uC, 1.0); }' });
  private on = new Map<Target, THREE.Mesh[]>();
  private sparks: THREE.Sprite[] = []; private beam: THREE.Group; private beamT = 0; private beamAt: (() => THREE.Vector3 | null) | null = null; private t = 0;
  /** Off in hard mode, or when switched off in settings. */
  glint = true;
  constructor(scene: THREE.Scene, private ix: Interactions) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,240,205,1)'); q.addColorStop(0.18, 'rgba(255,215,140,0.55)'); q.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); g.strokeStyle = 'rgba(255,240,210,0.9)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(32, 4); g.lineTo(32, 60); g.moveTo(4, 32); g.lineTo(60, 32); g.stroke();
    const map = new THREE.CanvasTexture(c), mat = () => new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, opacity: 0 });
    for (let i = 0; i < 6; i++) { const s = new THREE.Sprite(mat()); s.visible = false; s.renderOrder = 50; scene.add(s); this.sparks.push(s); }
    this.beam = new THREE.Group(); this.beam.visible = false; scene.add(this.beam);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.0035, 8, 40), new THREE.MeshBasicMaterial({ color: '#ffd07a', depthTest: false, transparent: true })); ring.renderOrder = 60; const dot = new THREE.Sprite(mat()); dot.material.opacity = 0.8; dot.scale.setScalar(0.22); dot.renderOrder = 60; this.beam.add(ring, dot);
  }
  /** Marks a spot for a while after a hint. */
  point(at: () => THREE.Vector3 | null, seconds = 14) { this.beamAt = at; this.beamT = seconds; }
  private add(t: Target) {
    const list: THREE.Mesh[] = [], obj = (t as { obj?: THREE.Object3D }).obj;
    // Big flat doors would become a solid gold sheet from behind, so only small things and drawers get an edge.
    if (obj && !(t instanceof Mover && t.kind === 'hinge')) obj.traverse(o => { if (o instanceof THREE.Mesh && !(o.geometry instanceof THREE.PlaneGeometry) && o.geometry.attributes.normal && !o.userData.target && !o.userData.edge) { const m = new THREE.Mesh(o.geometry, this.edge); m.userData.edge = true; m.matrixAutoUpdate = false; list.push(m); o.add(m); } });
    this.on.set(t, list);
  }
  private drop(t: Target) { for (const m of this.on.get(t) ?? []) m.removeFromParent(); this.on.delete(t); }
  update(dt: number, hover: Set<Target>, eye: THREE.Vector3) {
    this.t += dt;
    for (const t of [...this.on.keys()]) if (!hover.has(t)) this.drop(t);
    for (const t of hover) if (!this.on.has(t)) this.add(t);
    // glints: the nearest untouched things in plain sight
    const near: [number, Item][] = []; const p = new THREE.Vector3(), d = new THREE.Vector3();
    if (this.glint) for (const i of this.ix.items.values()) { if (i.state !== 'home' || i.o.tethered || i.o.dull || i.egg || !i.enabled() || !i.obj.visible) continue; i.obj.getWorldPosition(p); const l = p.distanceTo(eye); if (l < 3.2) near.push([l, i]); }
    near.sort((a, b) => a[0] - b[0]);
    this.sparks.forEach((s, k) => {
      const n = near[k]; if (!n) { s.visible = false; return; } n[1].obj.getWorldPosition(p); d.copy(p).sub(eye).divideScalar(n[0]);
      const w = Math.max(0, Math.sin(this.t * 1.9 + k * 1.7)) ** 10; s.visible = w > 0.02 && this.ix.physics.sight(eye, d, n[0]) > n[0] - 0.09; s.position.copy(p); s.position.y += n[1].o.half[1] + 0.005; s.material.opacity = w * 0.75; s.scale.setScalar(0.07 + n[0] * 0.022);
    });
    this.beamT -= dt; const at = this.beamT > 0 ? this.beamAt?.() ?? null : null; this.beam.visible = !!at;
    if (at) { this.beam.position.copy(at); this.beam.lookAt(eye); this.beam.scale.setScalar((1 + 0.25 * Math.sin(this.t * 4)) * Math.max(0.7, at.distanceTo(eye) * 0.45)); }
  }
}
