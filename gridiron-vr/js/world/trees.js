// A tree line: hand-drawn tree sprites (two leafy broadleaf trees and two pines, painted on a
// canvas at start) on crossed quads. Trees stand 100 m and more away, where a painted canopy
// with a sunlit side reads as a real tree line and costs one draw call for all of them.
import * as THREE from 'three';

let ATLAS = null;
function treeAtlas() {
  if (ATLAS) return ATLAS;
  const CW = 256, CH = 512;
  const cv = document.createElement('canvas'); cv.width = CW * 4; cv.height = CH;
  const g = cv.getContext('2d');
  let sd = 12345;
  const rnd = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
  const hsl = (h, s, l, a = 1) => `hsla(${h * 360},${s * 100}%,${l * 100}%,${a})`;
  // broadleaf: a trunk, then hundreds of leaf clusters in a lumpy crown, darker inside and
  // underneath, lit from the upper left
  const broadleaf = (ox, hue) => {
    g.fillStyle = '#3b2b1f';
    g.beginPath(); g.moveTo(ox + 118, CH); g.lineTo(ox + 124, 300); g.lineTo(ox + 134, 300); g.lineTo(ox + 140, CH); g.fill();
    const lobes = [];
    for (let k = 0; k < 7; k++) lobes.push({ x: ox + 128 + (rnd() - 0.5) * 120, y: 150 + rnd() * 200, r: 55 + rnd() * 45 });
    lobes.push({ x: ox + 128, y: 120, r: 70 });
    const inCrown = (x, y) => lobes.some((L) => (x - L.x) ** 2 + (y - L.y) ** 2 < L.r * L.r);
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < 1400; i++) {
        const x = ox + 10 + rnd() * (CW - 20), y = 20 + rnd() * 400;
        if (!inCrown(x, y)) continue;
        const light = 0.35 - (y - 60) / 1400 - (x - ox - 70) / 1600; // sun from the upper left
        const l = pass === 0 ? 0.08 + rnd() * 0.05 : pass === 1 ? 0.12 + rnd() * 0.08 + light * 0.25 : 0.18 + rnd() * 0.1 + light * 0.45;
        g.fillStyle = hsl(hue + (rnd() - 0.5) * 0.04, 0.38 + rnd() * 0.2, Math.max(0.05, l));
        const r = pass === 2 ? 3 + rnd() * 6 : 6 + rnd() * 10;
        g.beginPath(); g.ellipse(x, y, r, r * (0.7 + rnd() * 0.3), rnd() * 3, 0, Math.PI * 2); g.fill();
      }
    }
  };
  // pine: a thin trunk and drooping tiers of needles, widest near the bottom
  const pine = (ox, hue) => {
    g.fillStyle = '#35281e'; g.fillRect(ox + 124, 380, 8, CH - 380);
    for (let i = 0; i < 2600; i++) {
      const y = 18 + rnd() * 420, t = (y - 18) / 420;
      const half = 10 + t * 100 * (0.85 + 0.15 * Math.sin(y * 0.09));
      const x = ox + 128 + (rnd() * 2 - 1) * half;
      const edge = Math.abs(x - ox - 128) / half;
      const l = 0.07 + rnd() * 0.07 + (x < ox + 128 ? 0.06 * edge : 0) + (1 - t) * 0.03;
      g.strokeStyle = hsl(hue + (rnd() - 0.5) * 0.03, 0.35 + rnd() * 0.15, l);
      g.lineWidth = 2 + rnd() * 3;
      const dx = (x < ox + 128 ? -1 : 1) * (6 + rnd() * 10);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx, y + 4 + rnd() * 8); g.stroke();
    }
  };
  broadleaf(0, 0.25); broadleaf(CW, 0.28); pine(CW * 2, 0.38); pine(CW * 3, 0.35);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  ATLAS = tex;
  return tex;
}

// spots: [{ x, z, s }] (s scales the tree: 1 = a 12-20 m tree).
export function buildTrees(spots, rnd = Math.random) {
  // two crossed quads, 1 x 1, standing on the ground
  const geo = new THREE.BufferGeometry();
  const P = [], U = [], I = [];
  for (const [ax, az] of [[1, 0], [0, 1]]) {
    const b = P.length / 3;
    P.push(-0.5 * ax, 0, -0.5 * az, 0.5 * ax, 0, 0.5 * az, 0.5 * ax, 1, 0.5 * az, -0.5 * ax, 1, -0.5 * az);
    U.push(0, 0, 1, 0, 1, 1, 0, 1);
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  geo.setIndex(I);
  const cell = new Float32Array(spots.length);
  geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 1));
  const mat = new THREE.MeshBasicMaterial({ map: treeAtlas(), alphaTest: 0.45, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCell;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv.x = (vMapUv.x + aCell) * 0.25;');
  };
  mat.customProgramCacheKey = () => 'tree-atlas';
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), tc = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  spots.forEach(({ x, z, s = 1 }, i) => {
    const isPine = rnd() < 0.45;
    cell[i] = (isPine ? 2 : 0) + (rnd() < 0.5 ? 1 : 0);
    const h = (12 + rnd() * 8) * s, w = h * (isPine ? 0.42 : 0.72);
    q.setFromAxisAngle(up, rnd() * Math.PI);
    v.set(x, -0.3, z); sc.set(w, h, w); m.compose(v, q, sc);
    mesh.setMatrixAt(i, m);
    const k = 0.5 + rnd() * 0.22; // (unlit sprites: this is their shade in the sun)
    mesh.setColorAt(i, tc.setRGB(k, k * (0.97 + rnd() * 0.06), k * 0.95));
  });
  return [mesh];
}
