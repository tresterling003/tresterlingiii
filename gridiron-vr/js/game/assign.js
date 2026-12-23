// "Your job" on the field, drawn big enough to read in a headset:
//  - man coverage: a glowing ribbon from you to your man that follows him, a pulsing ring
//    under him and a YOUR MAN marker over his head;
//  - zone: your area shaded on the turf; whoever runs into it gets the ring and marker;
//  - blitz / rush: an arrow ribbon to the quarterback;
//  - offense: thick route ribbons (yours only when you aren't the QB).
// Ribbons scroll chevrons toward where you're meant to go.
import * as THREE from 'three';

const RED = 0xff3b3b, GOLD = 0xffd400;
const ROUTE_COLORS = [0xffd400, 0x3ddcff, 0xff5ad1, 0x7dff6a, 0xff8a3d];
const ZONE_LABEL = {
  deepHalfL: 'DEEP HALF', deepHalfR: 'DEEP HALF', deepThirdL: 'DEEP THIRD', deepMid: 'DEEP MIDDLE', deepThirdR: 'DEEP THIRD',
  quarterLL: 'DEEP QUARTER', quarterL: 'DEEP QUARTER', quarterR: 'DEEP QUARTER', quarterRR: 'DEEP QUARTER',
  flatL: 'FLAT', flatR: 'FLAT', hookL: 'HOOK', hookM: 'MIDDLE HOOK', hookR: 'HOOK', curlFlatL: 'CURL / FLAT', curlFlatR: 'CURL / FLAT',
};

function chevronTexture() {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,0.42)'; g.fillRect(0, 0, 128, 64);
  g.fillStyle = 'rgba(255,255,255,1)';
  for (const x0 of [8, 72]) { // two chevrons pointing along +u
    g.beginPath(); g.moveTo(x0, 6); g.lineTo(x0 + 26, 32); g.lineTo(x0, 58); g.lineTo(x0 + 14, 58); g.lineTo(x0 + 40, 32); g.lineTo(x0 + 14, 6); g.closePath(); g.fill();
  }
  // soft edges across the ribbon
  const e = g.createLinearGradient(0, 0, 0, 64);
  e.addColorStop(0, 'rgba(0,0,0,1)'); e.addColorStop(0.12, 'rgba(0,0,0,0)'); e.addColorStop(0.88, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = e; g.fillRect(0, 0, 128, 64);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function labelTexture(text, color) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128;
  const g = cv.getContext('2d');
  g.font = '700 88px Teko, Impact, "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(500, g.measureText(text).width + 60);
  g.fillStyle = 'rgba(8,10,16,0.78)';
  g.beginPath(); g.moveTo(256 - w / 2 + 18, 14); g.lineTo(256 + w / 2, 14); g.lineTo(256 + w / 2 - 18, 114); g.lineTo(256 - w / 2, 114); g.closePath(); g.fill();
  g.strokeStyle = color; g.lineWidth = 6; g.stroke();
  g.fillStyle = '#ffffff'; g.fillText(text, 256, 66);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Resamples a polyline into short steps (about a metre), keeping its corners. Long thin
// triangles lying on the ground and reaching back under the camera interpolate their texture
// coordinates badly, which left most of a route ribbon blank; short pieces avoid that.
function densify(pts, skip, max) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  const L = cum[cum.length - 1];
  if (pts.length < 2 || L < 0.05) return [];
  const s0 = Math.min(skip, L * 0.3);
  let step = 1;
  const corners = cum.slice(1).filter((c) => c > s0 + 0.05);
  if (L / step + corners.length + 1 > max) step = L / Math.max(1, max - corners.length - 2);
  const ds = [s0];
  for (const c of corners) {
    const last = ds[ds.length - 1], k = Math.ceil((c - last) / step);
    for (let j = 1; j < k; j++) ds.push(last + (c - last) * j / k);
    ds.push(c);
  }
  const out = [];
  let seg = 1;
  for (const dd of ds.slice(0, max)) {
    while (seg < pts.length - 1 && cum[seg] < dd) seg++;
    const a = pts[seg - 1], b = pts[seg], l = cum[seg] - cum[seg - 1] || 1, t = Math.min(1, Math.max(0, (dd - cum[seg - 1]) / l));
    out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, d: dd });
  }
  return out;
}

// A flat strip along a polyline, with u running along its length in metres.
class Ribbon {
  constructor(tex, color, width, max = 48) {
    this.width = width; this.max = max;
    this.pos = new Float32Array(max * 2 * 3); this.uv = new Float32Array(max * 2 * 2);
    const idx = [];
    for (let i = 0; i < max - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2));
    this.geo.setIndex(idx);
    this.mat = new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, fog: false });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4;
  }

  // skip: metres left off the start, so a ribbon from your own feet begins just ahead of you.
  set(pts, y = 0.045, skip = 0) {
    const d = densify(pts, skip, this.max);
    const n = d.length;
    if (n < 2) { this.mesh.visible = false; return; }
    this.mesh.visible = true;
    for (let i = 0; i < n; i++) {
      const p = d[i], a = d[Math.max(0, i - 1)], b = d[Math.min(n - 1, i + 1)];
      let tx = b.x - a.x, tz = b.z - a.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const nx = -tz * this.width / 2, nz = tx * this.width / 2;
      this.pos.set([p.x + nx, y, p.z + nz, p.x - nx, y, p.z - nz], i * 6);
      this.uv.set([p.d / 1.6, 1, p.d / 1.6, 0], i * 4);
    }
    this.geo.setDrawRange(0, (n - 1) * 6);
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.uv.needsUpdate = true;
  }
}

// A low glowing wall along a closed outline: easy to see from across the field, where a
// flat line on the turf all but disappears.
class Curtain {
  constructor(color, height, max = 64) {
    this.max = max; this.h = height;
    this.pos = new Float32Array(max * 2 * 3); this.uv = new Float32Array(max * 2 * 2);
    const idx = [];
    for (let i = 0; i < max - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2));
    this.geo.setIndex(idx);
    const cv = document.createElement('canvas'); cv.width = 4; cv.height = 64;
    const g = cv.getContext('2d'); const gr = g.createLinearGradient(0, 64, 0, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
    const tex = new THREE.CanvasTexture(cv);
    this.mat = new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4;
  }

  set(pts) {
    const n = Math.min(pts.length, this.max);
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      this.pos.set([p.x, 0.02, p.z, p.x, this.h, p.z], i * 6);
      this.uv.set([i / (n - 1), 0, i / (n - 1), 1], i * 4);
    }
    this.geo.setDrawRange(0, (n - 1) * 6);
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.uv.needsUpdate = true;
    this.mesh.visible = n > 1;
  }
}

export class AssignmentView {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.tex = chevronTexture();
    this.job = new Ribbon(this.tex, RED, 0.55);
    this.group.add(this.job.mesh);
    this.routes = [];
    // ring under your man
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.0, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: RED, transparent: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide }));
    this.ring.renderOrder = 4;
    // marker over his head: a downward arrow and a label
    this.marker = new THREE.Group();
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: RED, toneMapped: false, fog: false }));
    this.labelMat = new THREE.SpriteMaterial({ map: labelTexture('YOUR MAN', '#ff3b3b'), transparent: true, depthTest: false, toneMapped: false, fog: false });
    this.label = new THREE.Sprite(this.labelMat); this.label.scale.set(1.5, 0.375, 1); this.label.position.y = 0.55; this.label.renderOrder = 6;
    this.marker.add(cone, this.label);
    // your zone, shaded on the turf
    this.zone = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.24, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide }));
    this.zoneEdge = new Ribbon(this.tex, RED, 0.7, 90);
    this.zoneWall = new Curtain(RED, 0.9, 50);
    this.zoneLabel = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, toneMapped: false, fog: false }));
    this.zoneLabel.scale.set(2.4, 0.6, 1); this.zoneLabel.renderOrder = 6;
    this.group.add(this.ring, this.marker, this.zone, this.zoneEdge.mesh, this.zoneWall.mesh, this.zoneLabel);
    this.clear();
  }

  clear() {
    this.active = null;
    this.group.visible = false;
    this.ring.visible = this.marker.visible = this.zone.visible = this.zoneEdge.mesh.visible = this.zoneWall.mesh.visible = this.zoneLabel.visible = false;
    this.job.mesh.visible = false;
    for (const r of this.routes) r.mesh.visible = false;
    this.alpha = 1; this.fade = 0;
  }

  setLabel(sprite, text, color = '#ff3b3b') {
    if (sprite.userData.text === text) return;
    if (sprite.material.map) sprite.material.map.dispose();
    sprite.material.map = labelTexture(text, color); sprite.material.needsUpdate = true;
    sprite.userData.text = text;
  }

  // Called when the play is set (presnap). role: QB | RB | WR | DEF
  setup(play, role, showAllRoutes) {
    this.clear();
    if (!play) return;
    this.play = play; this.role = role;
    this.group.visible = true;
    const me = play.userAth;
    if (play.userDef) {
      if (!me || !me.job) return;
      const j = me.job;
      this.active = j.type === 'man' && j.target ? 'man' : j.type === 'zone' ? 'zone' : 'rush';
      if (this.active === 'zone') {
        // deep zones are wide bands; short zones are circles
        const rx = j.deep ? Math.min(j.w, 13) * 0.75 : 4.2, rz = j.deep ? 7 : 3.6;
        this.zone.scale.set(rx, 1, rz); this.zone.position.set(j.x, 0.04, j.z); this.zone.visible = true;
        const pts = [];
        for (let i = 0; i <= 48; i++) { const a = (i / 48) * Math.PI * 2; pts.push({ x: j.x + Math.cos(a) * rx, z: j.z + Math.sin(a) * rz }); }
        this.zoneEdge.set(pts, 0.05);
        this.zoneWall.set(pts);
        this.setLabel(this.zoneLabel, ZONE_LABEL[j.name] || 'YOUR ZONE');
        this.zoneLabel.position.set(j.x, 1.4, j.z); this.zoneLabel.visible = true;
      }
      this.setLabel(this.label, this.active === 'rush' ? 'GET THE QB' : this.active === 'zone' ? 'IN YOUR ZONE' : 'YOUR MAN');
      this.job.mat.color.setHex(RED);
      return;
    }
    // offense: route ribbons
    let i = 0;
    for (const a of play.offense) {
      if (!a.route || a.role === 'OL') continue;
      if (role !== 'QB' && !a.isUser) continue;
      if (role === 'QB' && !showAllRoutes && !(play.hot && play.hot[a.slot])) continue; // hot routes always show
      if (!this.routes[i]) { this.routes[i] = new Ribbon(this.tex, GOLD, 0.4); this.group.add(this.routes[i].mesh); }
      const r = this.routes[i];
      r.width = a.isUser ? 0.6 : 0.38;
      r.mat.color.setHex(a.isUser ? GOLD : ROUTE_COLORS[i % ROUTE_COLORS.length]);
      r.set([{ x: a.pos.x, z: a.pos.z }, ...a.route.map((p) => ({ x: p.x, z: p.z }))], 0.045, 0.8);
      i++;
    }
    this.active = i ? 'routes' : null;
    if (!i) this.group.visible = false;
  }

  // the receiver in your zone right now, if any
  zoneThreat(play, j) {
    let best = null, bd = 1e9;
    for (const r of play.offense) {
      if (r.role === 'OL' || r.down || r === play.qb) continue;
      const dx = Math.abs(r.pos.x - j.x), dz = Math.abs(r.pos.z - j.z);
      const inside = j.deep ? dx < Math.min(j.w, 13) * 0.75 && play.losZ - r.pos.z > 8 : (dx / 4.6) ** 2 + (dz / 4.2) ** 2 < 1.4;
      if (!inside) continue;
      const d = dx + dz;
      if (d < bd) { bd = d; best = r; }
    }
    return best;
  }

  update(dt, play, time) {
    if (!this.group.visible || !play || play !== this.play) return;
    this.tex.offset.x -= dt * 1.4;
    // stay bright before the snap; afterwards keep showing your job until the ball is thrown
    // or someone is carrying it upfield, then fade away
    const ball = play.ball;
    const live = play.phase === 'live' || play.phase === 'snap';
    let target = 1;
    if (this.active === 'routes') target = play.phase === 'presnap' ? 1 : (this.role === 'QB' ? 0 : 0.55);
    else if (live) target = this.active === 'zone' ? 0.85 : 0.65;
    if (play.phase === 'dead' || (live && ball && (ball.state === 'air' || ball.state === 'ground')) || (live && play.carrier && play.carrier !== play.qb && play.crossedLOS)) target = 0;
    if (this.active === 'routes' && play.phase !== 'presnap' && play.liveT > 1.6) target = Math.min(target, this.role === 'QB' ? 0 : 0.35);
    this.alpha += (target - this.alpha) * Math.min(1, dt * (target < this.alpha ? 4 : 8));
    if (this.alpha < 0.02 && target === 0) { this.group.visible = false; return; }
    const a = this.alpha;
    for (const r of this.routes) r.mat.opacity = a;
    this.job.mat.opacity = a; this.zoneEdge.mat.opacity = a; this.zoneWall.mat.opacity = a * 0.7; this.zone.material.opacity = 0.24 * a;
    // once the play is on, the zone's name only gets in the way: the outline stays, the label fades
    this.labelMat.opacity = a; this.zoneLabel.material.opacity = live ? a * 0.25 : a;
    if (!play.userDef) return;
    const me = play.userPos();
    const j = play.userAth && play.userAth.job;
    if (!j) return;
    let tgt = null, to = null;
    if (this.active === 'man') { tgt = j.target; to = tgt && tgt.pos; }
    else if (this.active === 'zone') { tgt = this.zoneThreat(play, j); to = play.phase === 'presnap' ? { x: j.x, z: j.z } : tgt && tgt.pos; }
    else { const q = play.qbPos(); to = q; }
    if (to) this.job.set([{ x: me.x, z: me.z }, { x: to.x, z: to.z }], 0.045, 0.8); else this.job.mesh.visible = false;
    // ring and marker on whoever you're responsible for (the QB on a blitz)
    const who = this.active === 'rush' ? play.qbPos() : tgt && !tgt.down ? tgt.pos : null;
    if (who) {
      const pulse = 1 + 0.12 * Math.sin(time * 6);
      this.ring.visible = true; this.ring.position.set(who.x, 0.05, who.z); this.ring.scale.setScalar(pulse);
      this.ring.material.opacity = a;
      this.marker.visible = true; this.marker.position.set(who.x, 2.45 + 0.08 * Math.sin(time * 3), who.z);
    } else { this.ring.visible = false; this.marker.visible = false; }
  }

  dispose(scene) { scene.remove(this.group); }
}
