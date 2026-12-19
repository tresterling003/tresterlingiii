// The playing field: canvas-painted turf, end zones, goalposts, pylons and the
// broadcast-style line of scrimmage / first-down lines.
import * as THREE from 'three';
import { YD, FIELD, zOfYard, hex, shade } from '../core/util.js';

const W_YD = 53.333; // field width in yards
const L_YD = 120;    // including end zones

function drawField(home, away, size) {
  const cw = size, ch = size / 2;
  const cv = document.createElement('canvas');
  cv.width = cw; cv.height = ch;
  const g = cv.getContext('2d');
  // canvas x = along field length (yards 0..120 from the far/-Z end line), y = across (0..53.3)
  const px = cw / L_YD, py = ch / W_YD;
  const X = (yd) => yd * px, Y = (yd) => yd * py;

  // Mowed stripes every 5 yards
  for (let i = 0; i < 24; i++) {
    g.fillStyle = i % 2 ? '#2f7a32' : '#357f37';
    g.fillRect(X(i * 5), 0, X(5) + 1, ch);
  }
  // Turf speckle
  const img = g.getImageData(0, 0, cw, ch);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 14;
    d[i] += n * 0.6; d[i + 1] += n; d[i + 2] += n * 0.5;
  }
  g.putImageData(img, 0, 0);

  // End zones (canvas x 0..10 is the opponent's end zone at -Z, 110..120 is ours at +Z)
  const ez = (x0, team, flip) => {
    g.fillStyle = hex(shade(team.primary, 0.85));
    g.fillRect(X(x0), 0, X(10), ch);
    // diagonal pattern
    g.save();
    g.beginPath(); g.rect(X(x0), 0, X(10), ch); g.clip();
    g.strokeStyle = 'rgba(255,255,255,0.07)';
    g.lineWidth = X(0.7);
    for (let k = -60; k < 60; k += 2.5) { g.beginPath(); g.moveTo(X(x0 + k), 0); g.lineTo(X(x0 + k + 30), ch); g.stroke(); }
    g.restore();
    g.save();
    g.translate(X(x0 + 5), ch / 2);
    g.rotate(flip ? -Math.PI / 2 : Math.PI / 2);
    g.font = `900 ${Math.round(Y(7.2))}px Impact, "Arial Black", sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = Y(0.9);
    g.strokeStyle = hex(team.secondary);
    g.fillStyle = '#ffffff';
    const label = team.name.toUpperCase();
    g.strokeText(label, 0, 0);
    g.fillText(label, 0, 0);
    g.restore();
  };
  ez(0, home, false);
  ez(110, home, true);

  g.fillStyle = '#f4f4f4';
  // Boundary (6 ft wide, outside the field) is drawn on the apron mesh; here draw
  // goal lines, yard lines, hashes.
  const line = (x, w) => g.fillRect(X(x) - X(w) / 2, 0, X(w), ch);
  for (let yd = 10; yd <= 110; yd += 5) line(yd, yd === 10 || yd === 110 ? 0.22 : 0.12);
  // Hash marks every yard: sidelines and inbound (NFL-style: 70'9" from each sideline)
  const hashIn = 70.75 / 3;
  for (let yd = 11; yd < 110; yd++) {
    if (yd % 5 === 0) continue;
    const w = X(0.11);
    g.fillRect(X(yd) - w / 2, Y(0.4), w, Y(0.67));
    g.fillRect(X(yd) - w / 2, ch - Y(1.07), w, Y(0.67));
    g.fillRect(X(yd) - w / 2, Y(hashIn) - Y(0.67), w, Y(0.67));
    g.fillRect(X(yd) - w / 2, ch - Y(hashIn), w, Y(0.67));
  }
  // Two-point marks
  g.fillRect(X(12) - X(0.05), ch / 2 - Y(0.5), X(0.11), Y(1));
  g.fillRect(X(108) - X(0.05), ch / 2 - Y(0.5), X(0.11), Y(1));

  // Yard numbers, 12 yards from sideline, 2 yards tall, facing each sideline
  g.font = `bold ${Math.round(Y(2))}px "Arial Narrow", Arial, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let n = 10; n <= 90; n += 10) {
    const label = String(n <= 50 ? n : 100 - n);
    const cx = X(10 + n);
    for (const side of [0, 1]) {
      g.save();
      const cy = side === 0 ? Y(12 - 1) : ch - Y(12 - 1);
      g.translate(cx, cy);
      if (side === 0) g.rotate(Math.PI);
      g.fillStyle = '#f4f4f4';
      g.fillText(label[0] + '  ' + (label[1] || ''), 0, 0);
      // direction arrow toward nearer goal
      if (n !== 50) {
        const toLeft = n < 50; // nearer the -Z end (canvas left)
        const dir = (side === 0 ? -1 : 1) * (toLeft ? -1 : 1);
        g.beginPath();
        const ax = dir * X(2.6);
        g.moveTo(ax + dir * X(0.6), -Y(0.4));
        g.lineTo(ax + dir * X(0.6), Y(0.4));
        g.lineTo(ax + dir * X(1.3), 0);
        g.closePath(); g.fill();
      }
      g.restore();
    }
  }

  // Midfield emblem
  g.save();
  g.translate(X(60), ch / 2);
  g.rotate(-Math.PI / 2);
  const r = Y(5.2);
  g.fillStyle = hex(home.secondary);
  g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
  g.fillStyle = hex(home.primary);
  g.beginPath(); g.arc(0, 0, r * 0.84, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffffff';
  g.font = `900 ${Math.round(r * 0.9)}px Impact, "Arial Black", sans-serif`;
  g.fillText(home.id, 0, r * 0.05);
  g.restore();

  return cv;
}

export class Field {
  constructor(scene, home, away, quality) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.quality = quality;
    this.build(home, away);
  }

  build(home, away) {
    const size = this.quality === 'low' ? 2048 : 4096;
    const tex = new THREE.CanvasTexture(drawField(home, away, size));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    this.fieldTex = tex;
    const L = L_YD * YD, W = W_YD * YD;
    const geo = new THREE.PlaneGeometry(L, W);
    geo.rotateX(-Math.PI / 2);
    geo.rotateY(Math.PI / 2); // length along Z
    // Canvas left (u=0) must be the -Z end (opponent end zone).
    const uv = geo.attributes.uv;
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i), x = pos.getX(i);
      uv.setXY(i, (z + L / 2) / L, (x + W / 2) / W);
    }
    const mat = new THREE.MeshLambertMaterial({ map: tex });
    this.turf = new THREE.Mesh(geo, mat);
    this.turf.position.y = 0.01;
    // Ground layers are a few mm apart, far below depth-buffer precision at range (worse in VR),
    // so they are drawn in a fixed order instead: apron, border, strips, then turf (which writes depth).
    this.turf.renderOrder = -3;
    this.group.add(this.turf);

    // Apron + boundary stripe + team-colour sideline area
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(W + 30, L + 22).rotateX(-Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: 0x2a6a2c, depthWrite: false }));
    apron.renderOrder = -6;
    this.group.add(apron);
    const border = new THREE.Mesh(
      new THREE.PlaneGeometry(W + 3.66, L + 3.66).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xe8e8e8, depthWrite: false }));
    border.position.y = 0.005;
    border.renderOrder = -5;
    this.group.add(border);
    // Coaching box strips along the sidelines (between the 25s)
    const boxMat = new THREE.MeshLambertMaterial({ color: shade(home.primary, 0.7), depthWrite: false });
    for (const sx of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(5, 50 * YD).rotateX(-Math.PI / 2), boxMat);
      strip.position.set(sx * (W / 2 + 4.6), 0.006, 0);
      strip.renderOrder = -4;
      this.group.add(strip);
    }

    // Goalposts at both end lines
    const yellow = new THREE.MeshLambertMaterial({ color: 0xffd400, emissive: 0x332a00 });
    const postGroup = new THREE.Group();
    const mkPost = (z, s) => {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 3.05, 10), new THREE.MeshLambertMaterial({ color: 0x666666 }));
      base.position.set(0, 1.52, z + s * 1.8);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.8, 8), yellow);
      neck.rotation.x = Math.PI / 2; neck.position.set(0, 3.05, z + s * 0.9);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 5.64, 8), yellow);
      bar.rotation.z = Math.PI / 2; bar.position.set(0, 3.05, z);
      g.add(base, neck, bar);
      for (const ux of [-2.82, 2.82]) {
        const up = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 10.7, 8), yellow);
        up.position.set(ux, 3.05 + 5.35, z);
        g.add(up);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 1.1), new THREE.MeshBasicMaterial({ color: 0xff3d00, side: THREE.DoubleSide }));
        flag.position.set(ux, 14.2, z);
        g.add(flag);
      }
      postGroup.add(g);
    };
    mkPost(-FIELD.backZ, -1);
    mkPost(FIELD.backZ, 1);
    this.group.add(postGroup);
    this.uprights = { halfWidth: 2.82, bar: 3.05, z: FIELD.backZ };

    // Pylons
    const pylonGeo = new THREE.BoxGeometry(0.1, 0.46, 0.1);
    const pylonMat = new THREE.MeshLambertMaterial({ color: 0xff6a00, emissive: 0x401800 });
    const pyl = new THREE.InstancedMesh(pylonGeo, pylonMat, 8);
    let k = 0;
    const m = new THREE.Matrix4();
    for (const z of [FIELD.goalZ, FIELD.backZ, -FIELD.goalZ, -FIELD.backZ]) {
      for (const x of [-FIELD.halfWidth - 0.05, FIELD.halfWidth + 0.05]) {
        m.makeTranslation(x, 0.23, z);
        pyl.setMatrixAt(k++, m);
      }
    }
    this.group.add(pyl);

    // Broadcast lines: blue line of scrimmage, yellow line to gain
    const lineGeo = new THREE.PlaneGeometry(W, 0.16).rotateX(-Math.PI / 2);
    const lineOpts = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 };
    this.losLine = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({ color: 0x2f7bff, opacity: 0.85, ...lineOpts }));
    this.fdLine = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({ color: 0xffe600, opacity: 0.9, ...lineOpts }));
    this.losLine.position.y = this.fdLine.position.y = 0.025;
    this.losLine.renderOrder = this.fdLine.renderOrder = 2;
    this.group.add(this.losLine, this.fdLine);
    this.setLines(25, 35, true);
  }

  setLines(losYard, fdYard, show) {
    this.losLine.visible = show;
    this.fdLine.visible = show && fdYard < 100;
    this.losLine.position.z = zOfYard(losYard);
    this.fdLine.position.z = zOfYard(Math.min(100, fdYard));
  }

  repaint(home, away) {
    this.group.clear();
    this.fieldTex && this.fieldTex.dispose();
    this.build(home, away);
  }
}
