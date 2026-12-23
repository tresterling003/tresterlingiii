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
