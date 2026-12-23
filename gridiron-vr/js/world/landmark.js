// Ball locator: while a pass or kick is in the air, a glowing ring on the turf (with a short
// light pillar, so it shows up from far away) marks where the ball comes down to catch height.
import * as THREE from 'three';

const CATCH_H = 1.2; // about chest height: where you'd catch it

function ringTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.12, 'rgba(255,255,255,0.15)');
  gr.addColorStop(0.62, 'rgba(255,255,255,0)'); gr.addColorStop(0.74, 'rgba(255,255,255,1)');
  gr.addColorStop(0.86, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}

function pillarTex() {
  const cv = document.createElement('canvas'); cv.width = 4; cv.height = 64;
  const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 64, 0, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
  return new THREE.CanvasTexture(cv);
}

export class BallMarker {
  constructor(scene) {
    const color = new THREE.Color(0xffd400);
    const common = { color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false };
    this.ringMat = new THREE.MeshBasicMaterial({ ...common, map: ringTex(), polygonOffset: true, polygonOffsetFactor: -4 });
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2).rotateX(-Math.PI / 2), this.ringMat);
    this.pillarMat = new THREE.MeshBasicMaterial({ ...common, map: pillarTex(), side: THREE.DoubleSide, opacity: 0.55 });
    this.pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 4, 16, 1, true).translate(0, 2, 0), this.pillarMat);
    this.group = new THREE.Group();
    this.group.add(this.ring, this.pillar);
    this.group.renderOrder = 6;
    this.group.visible = false;
    this.fade = 0;
    this.t = 0;
    scene.add(this.group);
  }

  // show: whether a game is running (not paused, not a menu world). eye: your head, so the
  // marker grows with distance and stays easy to spot downfield.
  update(dt, ball, show, eye) {
    let target = null;
    if (show && ball.state === 'air' && Math.hypot(ball.vel.x, ball.vel.z) > 2) {
      const p = ball.predictAt(CATCH_H) || ball.predictAt(0.1);
      if (p && p.t > 0.08) target = p;
    }
    this.fade = Math.max(0, Math.min(1, this.fade + (target ? dt * 6 : -dt * 5)));
    this.group.visible = this.fade > 0.01;
    if (!this.group.visible) return;
    this.t += dt;
    if (target) this.group.position.set(target.x, 0.03, target.z);
    const pulse = 1 + Math.sin(this.t * 9) * 0.08;
    // the ring tightens as the ball gets close
    const far = eye ? Math.max(1, Math.hypot(this.group.position.x - eye.x, this.group.position.z - eye.z) / 14) : 1;
    const s = (target ? Math.min(1.6, 0.75 + target.t * 0.35) : 0.75) * far;
    this.ring.scale.set(s * pulse, 1, s * pulse);
    this.pillar.scale.set(far, 1, far);
    this.ringMat.opacity = this.fade;
    this.pillarMat.opacity = this.fade * 0.75;
  }

  hide() { this.fade = 0; this.group.visible = false; }
}

// Target cue: a bobbing arrow over the head of whoever the pass is meant for, from the moment
// the quarterback starts the throw until the ball comes down, so you can see who it's going to.
export class TargetCue {
  constructor(scene) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.lineTo(0.32, 0.36); shape.lineTo(0.13, 0.36); shape.lineTo(0.13, 0.66);
    shape.lineTo(-0.13, 0.66); shape.lineTo(-0.13, 0.36); shape.lineTo(-0.32, 0.36); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false }).translate(0, 0, -0.04);
    this.mat = new THREE.MeshBasicMaterial({ color: 0xffd400, transparent: true, depthWrite: false, toneMapped: false, fog: false });
    this.arrow = new THREE.Mesh(geo, this.mat);
    this.edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0x1b1b1b, transparent: true, toneMapped: false, fog: false }));
    this.arrow.add(this.edge);
    this.group = new THREE.Group();
    this.group.add(this.arrow);
    this.group.renderOrder = 7;
    this.group.visible = false;
    this.fade = 0; this.t = 0; this.who = null;
    scene.add(this.group);
  }

  // who: the target athlete (or null). eye: your head, to face the arrow at you and size it.
  update(dt, who, eye) {
    if (who) this.who = who;
    this.fade = Math.max(0, Math.min(1, this.fade + (who ? dt * 7 : -dt * 4)));
    this.group.visible = this.fade > 0.01 && !!this.who;
    if (!this.group.visible) { if (!who) this.who = null; return; }
    this.t += dt;
    const a = this.who, top = 2.35 * (a.scale || 1);
    const far = eye ? Math.max(1, Math.hypot(a.pos.x - eye.x, a.pos.z - eye.z) / 16) : 1;
    this.group.position.set(a.pos.x, top + 0.12 * far + Math.abs(Math.sin(this.t * 6)) * 0.18 * far, a.pos.z);
    if (eye) this.group.rotation.y = Math.atan2(eye.x - a.pos.x, eye.z - a.pos.z);
    this.group.scale.setScalar(far * (0.85 + 0.15 * this.fade));
    this.mat.opacity = this.fade; this.edge.material.opacity = this.fade * 0.8;
  }

  hide() { this.fade = 0; this.who = null; this.group.visible = false; }
}
