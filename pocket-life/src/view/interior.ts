import * as THREE from 'three';
import { SKIN, matter } from './look';
import { fixturesOf, roomOf, type Fixture } from '../sim/fixtures';
import { WARES } from '../sim/player';
import { FISH } from '../sim/quests';
import { Rng } from '../sim/rng';
import type { Entity } from '../sim/types';
import type { World } from '../sim/world';
import { Geo, blob } from './geo';
import type { Opening } from './village';

const WOOD = '#a67a50', DARKWOOD = '#7a5638', CREAM = '#f3ead6', STEEL = '#c9ced0', DARK = '#3d342d';

/** Small things you can carry, sitting on y = 0. */
export function ware(type: string): THREE.BufferGeometry {
  const g = new Geo(), c = WARES[type]!.color;
  switch (type) {
    case 'apple': g.add(blob(0.05, 2), c, { y: 0.046, sy: 0.92, shade: [0.8, 1.1] }).post(0.004, 0.004, 0.03, DARK, 0, 0.085, 0, 4).add(blob(0.016, 1), '#6f9a42', { x: 0.016, y: 0.105, sy: 0.4 }); break;
    case 'bread': g.add(blob(0.085, 2), c, { y: 0.055, sx: 1.6, sy: 0.72, shade: [0.8, 1.15] }); for (let i = 0; i < 3; i++) g.box(0.012, 0.01, 0.09, '#ecc98f', -0.06 + i * 0.06, 0.114 - Math.abs(i - 1) * 0.008, 0, { ry: 0.4 }); break;
    case 'cheese': g.add(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 10, 1, false, 0, 1.1), c, { y: 0.035, z: -0.05 }).ball(0.012, '#cfa32e', 0.03, 0.06, 0.03, 1); g.box(0.1, 0.066, 0.004, '#f3d873', 0.046, 0.034, 0.0, { ry: 1.1 }); break;
    case 'milk': g.post(0.042, 0.042, 0.13, c, 0, 0, 0, 12).post(0.042, 0.02, 0.05, c, 0, 0.13, 0, 12).post(0.022, 0.022, 0.018, '#4c7fb0', 0, 0.18, 0, 10).post(0.0425, 0.0425, 0.045, '#86b5d8', 0, 0.045, 0, 12); break;
    case 'carrots': for (let i = 0; i < 3; i++) g.add(new THREE.ConeGeometry(0.022, 0.17, 8), c, { x: (i - 1) * 0.036, y: 0.022, rx: Math.PI / 2, rz: (i - 1) * 0.12 }).add(blob(0.028, 1), '#6f9a42', { x: (i - 1) * 0.036, y: 0.026, z: -0.1, sz: 1.6, sy: 0.7 }); break;
    case 'cake': g.post(0.1, 0.1, 0.07, c, 0, 0.006, 0, 18).post(0.102, 0.102, 0.018, '#fff4ea', 0, 0.07, 0, 18).post(0.13, 0.13, 0.006, CREAM, 0, 0, 0, 18); for (let i = 0; i < 6; i++) g.ball(0.013, '#c23b44', Math.cos(i * 1.05) * 0.07, 0.096, Math.sin(i * 1.05) * 0.07, 1); break;
    case 'flowers': g.post(0.03, 0.045, 0.13, '#8fb7b6', 0, 0, 0, 12); for (let i = 0; i < 7; i++) { const a = i * 2.4, r = 0.02 + i * 0.008; g.post(0.003, 0.003, 0.14, '#5f8f42', Math.cos(a) * r, 0.1, Math.sin(a) * r, 4).add(blob(0.026, 1), ['#c7669a', '#f2b84b', '#fff4d6', '#d9584b'][i % 4]!, { x: Math.cos(a) * r * 1.3, y: 0.25 - r * 0.4, z: Math.sin(a) * r * 1.3, sy: 0.75 }); } break;
    case 'mug': g.post(0.036, 0.04, 0.085, c, 0, 0, 0, 14).post(0.034, 0.034, 0.002, '#4a2e1e', 0, 0.0845, 0, 14).add(new THREE.TorusGeometry(0.024, 0.007, 6, 12), c, { x: 0.05, y: 0.044 }); break;
    case 'radishes': for (let i = 0; i < 5; i++) { const a = i * 1.26; g.add(blob(0.028, 1), c, { x: Math.cos(a) * 0.035, y: 0.03, z: Math.sin(a) * 0.035, sy: 1.15 }).add(blob(0.022, 1), i % 2 ? '#6f9f45' : '#86b552', { x: Math.cos(a) * 0.04, y: 0.1, z: Math.sin(a) * 0.04, sy: 2.4, sx: 0.6 }); } break;
    case 'tomatoes': g.post(0.085, 0.1, 0.05, '#b98a55', 0, 0, 0, 16); for (let i = 0; i < 7; i++) { const a = i * 1.05, r = i ? 0.058 : 0; g.ball(0.036, c, Math.cos(a) * r, 0.072 + (i ? 0 : 0.03), Math.sin(a) * r, 2).ball(0.01, '#5f8f42', Math.cos(a) * r, 0.108 + (i ? 0 : 0.03), Math.sin(a) * r, 0); } break;
    case 'strawberries': g.post(0.085, 0.1, 0.05, '#cfe0d4', 0, 0, 0, 16); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.02 + i * 0.006; g.add(new THREE.ConeGeometry(0.024, 0.045, 8), c, { x: Math.cos(a) * r, y: 0.075, z: Math.sin(a) * r, rx: Math.PI + 0.3 }).ball(0.011, '#5f8f42', Math.cos(a) * r, 0.1, Math.sin(a) * r, 0); } break;
    case 'sunflowers': for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.08, y = 0.24 + (i % 2) * 0.05; g.post(0.006, 0.006, y, '#6f9a42', x, 0, 0, 5).ball(0.026, '#6d4a2c', x, y, 0.01, 1, { sz: 0.5 }); for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.283; g.ball(0.018, c, x + Math.cos(a) * 0.038, y + Math.sin(a) * 0.038, 0, 1, { sz: 0.4 }); } } break;
    case 'pumpkin': for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; g.ball(0.055, i % 2 ? c : '#f0953f', Math.cos(a) * 0.045, 0.062, Math.sin(a) * 0.045, 2, { sy: 1.1 }); } g.post(0.013, 0.008, 0.04, '#6d7a3a', 0, 0.115, 0, 6); break;
    case 'parcel': g.box(0.26, 0.18, 0.2, c, 0, 0.09, 0).box(0.262, 0.182, 0.025, '#f1e4c8', 0, 0.09, 0).box(0.025, 0.182, 0.202, '#f1e4c8', 0, 0.09, 0).add(new THREE.TorusGeometry(0.03, 0.009, 5, 10), '#c8553d', { x: 0.03, y: 0.19, rx: 1.2 }).add(new THREE.TorusGeometry(0.03, 0.009, 5, 10), '#c8553d', { x: -0.03, y: 0.19, rx: 1.2 }); break;
    case 'sardine': case 'mackerel': case 'bream': case 'flounder': case 'moonfish': case 'goldfin': {
      const L = { sardine: 0.7, mackerel: 0.95, bream: 1, flounder: 1.05, moonfish: 1.1, goldfin: 1.2 }[type], H = { sardine: 0.4, mackerel: 0.45, bream: 0.75, flounder: 0.95, moonfish: 1, goldfin: 0.7 }[type];
      g.add(blob(0.09, 2), c, { y: 0.03, sx: 1.7 * L, sy: 0.32, sz: H, shade: [0.65, 1.15] }).add(new THREE.ConeGeometry(0.055, 0.09, 3), c, { x: -0.18 * L, y: 0.03, rz: -Math.PI / 2, sz: 1.2, sy: 1, rx: 0 }).add(new THREE.ConeGeometry(0.04, 0.07, 3), c, { y: 0.03, z: -0.085 * H, rx: -Math.PI / 2, sx: 1.6 }).ball(0.01, DARK, 0.11 * L, 0.052, 0.02, 1).ball(0.01, DARK, 0.11 * L, 0.052, -0.02, 1); break;
    }
    default: g.box(0.13, 0.032, 0.18, c, 0, 0.018, 0).box(0.124, 0.024, 0.176, '#f7f0df', 0.004, 0.018, 0).box(0.07, 0.002, 0.03, '#e8cf9a', 0, 0.035, -0.03);
  }
  return g.build();
}

function furniture(g: Geo, f: Fixture, b: Entity): void {
  const w = f.w, d = f.d, put = g.base.clone();
  g.base = put.clone().multiply(new THREE.Matrix4().makeRotationY(f.ry).setPosition(f.x, roomOf(b.building!).floor, f.z));
  const cab = (color = '#dfe3d8') => { g.box(w, 0.84, d, color, 0, 0.42, 0).box(w + 0.02, 0.06, d + 0.05, WOOD, 0, 0.88, 0.01).box(w, 0.09, d - 0.05, DARK, 0, 0.045, -0.03); };
  switch (f.type) {
    case 'bed': g.box(w, 0.3, d, DARKWOOD, 0, 0.2, 0).box(w - 0.08, 0.2, d - 0.1, CREAM, 0, 0.43, 0).box(w - 0.02, 0.13, d * 0.64, '#5f86a0', 0, 0.51, d * 0.16).box(w, 1.05, 0.08, DARKWOOD, 0, 0.55, -d / 2).box(w - 0.02, 0.05, 0.22, '#dfe9ec', 0, 0.565, -d * 0.13); for (const s of [-1, 1]) g.add(blob(0.2, 2), '#ffffff', { x: s * w * 0.24, y: 0.58, z: -d / 2 + 0.3, sx: 1.4, sy: 0.42, shade: [0.85, 1] }); break;
    case 'table': g.box(w, 0.06, d, WOOD, 0, f.h - 0.03, 0); if (w === d) g.post(0.05, 0.05, f.h, DARK, 0, 0, 0, 8).post(0.26, 0.26, 0.03, DARK, 0, 0, 0, 14); else for (const x of [-1, 1]) for (const z of [-1, 1]) g.box(0.07, f.h, 0.07, DARKWOOD, x * (w / 2 - 0.07), f.h / 2, z * (d / 2 - 0.07)); break;
    case 'chair': g.box(w, 0.05, d, WOOD, 0, 0.45, 0).box(w, 0.09, 0.04, WOOD, 0, 0.86, -d / 2 + 0.02).box(w, 0.07, 0.04, WOOD, 0, 0.68, -d / 2 + 0.02); for (const x of [-1, 1]) for (const z of [-1, 1]) g.box(0.04, z < 0 ? 0.9 : 0.45, 0.04, DARKWOOD, x * (w / 2 - 0.03), z < 0 ? 0.45 : 0.22, z * (d / 2 - 0.03)); break;
    case 'sofa': { const c = '#c4694c'; g.box(w, 0.3, d, c, 0, 0.25, 0, { shade: [0.8, 1] }).box(w, 0.55, 0.2, c, 0, 0.6, -d / 2 + 0.1); for (const s of [-1, 1]) g.box(0.16, 0.5, d, c, s * (w / 2 - 0.08), 0.42, 0).box(w / 2 - 0.2, 0.12, d - 0.26, '#d57d5e', s * (w / 4 - 0.05), 0.46, 0.08); g.add(blob(0.17, 2), '#e8c04a', { x: -w / 2 + 0.36, y: 0.66, z: 0, sz: 0.5 }); break; }
    case 'fridge': g.box(w, f.h, 0.05, '#e7ecea', 0, f.h / 2, -d / 2 + 0.03).box(w, 0.05, d, '#e7ecea', 0, f.h - 0.03, 0).box(w, 0.12, d, '#e7ecea', 0, 0.06, 0); for (const s of [-1, 1]) g.box(0.05, f.h, d - 0.06, '#e7ecea', s * (w / 2 - 0.025), f.h / 2, -0.03); for (const y of [0.45, 0.85, 1.25]) g.box(w - 0.1, 0.02, d - 0.14, '#bcd3da', 0, y, -0.04); break;
    case 'drawers': case 'dresser': { const c = f.type === 'dresser' ? WOOD : '#dfe3d8'; g.box(w, 0.48, d, c, 0, 0.3, 0).box(w, 0.05, d + 0.04, f.type === 'dresser' ? DARKWOOD : WOOD, 0, f.h - 0.03, 0.01).box(w, f.h - 0.6, 0.04, c, 0, f.h * 0.75, -d / 2 + 0.02); for (const s of [-1, 1]) g.box(0.04, f.h - 0.55, d, c, s * (w / 2 - 0.02), f.h * 0.75, 0).box(w / 2 - 0.05, 0.38, 0.03, c, s * w / 4, 0.32, d / 2 + 0.005).ball(0.02, DARK, s * 0.08, 0.32, d / 2 + 0.03, 1); break; }
    case 'sink': cab(); g.box(w * 0.7, 0.02, d * 0.6, STEEL, 0, 0.915, 0).box(w * 0.6, 0.012, d * 0.48, '#8b9599', 0, 0.922, 0).post(0.018, 0.018, 0.26, STEEL, 0, 0.91, -d * 0.36, 8).box(0.03, 0.03, 0.2, STEEL, 0, 1.17, -d * 0.36 + 0.09); break;
    case 'stove': g.box(w, 0.9, d, '#ece7da', 0, 0.45, 0).box(w - 0.12, 0.4, 0.02, DARK, 0, 0.4, d / 2 + 0.01).box(w - 0.2, 0.03, 0.04, STEEL, 0, 0.68, d / 2 + 0.03); for (const x of [-1, 1]) for (const z of [-1, 1]) g.post(0.1, 0.1, 0.015, DARK, x * 0.18, 0.9, z * 0.15, 14); g.post(0.12, 0.13, 0.13, '#4b7f86', 0.18, 0.915, -0.15, 14).post(0.135, 0.12, 0.02, '#3d6a70', 0.18, 1.045, -0.15, 14); break;
    case 'switch': g.box(0.1, 0.15, 0.02, '#fffaf0', 0, 1.2, 0).box(0.035, 0.06, 0.03, CREAM, 0, 1.2, 0.012); break;
    case 'rug': g.box(w, 0.012, d, '#b65c4a', 0, 0.006, 0).box(w - 0.18, 0.014, d - 0.18, '#ecd8ae', 0, 0.007, 0).box(w - 0.34, 0.016, d - 0.34, '#3f7f7c', 0, 0.008, 0); break;
    case 'plant': g.post(0.12, 0.17, 0.32, '#c0714f', 0, 0, 0, 14); for (let i = 0; i < 9; i++) { const a = i * 2.4; g.add(blob(0.1, 1), i % 2 ? '#5f8f42' : '#7aa650', { x: Math.cos(a) * 0.13, y: 0.5 + (i % 4) * 0.13, z: Math.sin(a) * 0.13, sx: 0.6, sy: 1.6, rx: Math.sin(a) * 0.6, rz: -Math.cos(a) * 0.6 }); } break;
    case 'tv': break;
    case 'fireplace': { const s = '#b9a891'; for (const q of [-1, 1]) g.box(0.24, f.h - 0.1, d, s, q * (w / 2 - 0.12), (f.h - 0.1) / 2, 0); g.box(w, 0.32, d, s, 0, f.h - 0.26, 0).box(w + 0.16, 0.08, d + 0.1, WOOD, 0, f.h - 0.05, 0.03).box(w - 0.4, f.h - 0.4, 0.04, '#2b2420', 0, 0.4, -d / 2 + 0.03).box(w, 0.05, d + 0.24, '#8f8372', 0, 0.025, 0.1); for (let i = 0; i < 3; i++) g.add(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8), DARKWOOD, { x: 0, y: 0.1 + (i === 2 ? 0.08 : 0), z: i === 2 ? 0 : (i - 0.5) * 0.13, rz: Math.PI / 2, ry: 0 }); g.post(0.06, 0.08, 0.16, '#5f86a0', -0.4, f.h - 0.01, 0, 12).box(0.18, 0.24, 0.02, '#e5bd5a', 0.3, f.h + 0.11, -0.06, { rx: -0.12 }).box(0.13, 0.19, 0.022, '#9cc3b5', 0.3, f.h + 0.11, -0.055, { rx: -0.12 }); break; }
    case 'piano': { const c = '#4b2f24'; g.box(w, f.h, 0.3, c, 0, f.h / 2, -d / 2 + 0.15, { shade: [0.85, 1.2] }).box(w + 0.05, 0.04, 0.36, '#5d3b2d', 0, f.h, -d / 2 + 0.17).box(w, 0.12, 0.34, c, 0, 0.7, 0.12).box(w - 0.12, 0.02, 0.17, '#fffaf0', 0, 0.77, 0.18).box(0.34, 0.24, 0.015, '#fffaf0', 0, 0.98, -d / 2 + 0.33, { rx: -0.18 }); for (let i = 0; i < 22; i++) if (i % 7 !== 2 && i % 7 !== 6) g.box(0.022, 0.018, 0.1, DARK, -w / 2 + 0.13 + i * ((w - 0.2) / 22), 0.785, 0.14); for (const q of [-1, 1]) g.box(0.08, 0.66, 0.08, c, q * (w / 2 - 0.05), 0.33, 0.24); break; }
    case 'aquarium': { g.box(w, 0.52, d, WOOD, 0, 0.26, 0).box(w - 0.04, 0.03, d - 0.04, '#e6d3a2', 0, 0.55, 0); for (const x of [-1, 1]) for (const z of [-1, 1]) g.box(0.03, 0.6, 0.03, DARK, x * (w / 2 - 0.02), 0.82, z * (d / 2 - 0.02)); g.box(w, 0.05, d, DARK, 0, 1.13, 0).box(w - 0.02, 0.52, 0.01, '#6fb7c4', 0, 0.82, -d / 2 + 0.03); for (let i = 0; i < 5; i++) g.add(blob(0.05, 1), i % 2 ? '#5f9a62' : '#d9775f', { x: -0.4 + i * 0.2, y: 0.62 + (i % 2) * 0.06, z: -0.06 + (i % 3) * 0.05, sy: i % 2 ? 2.4 : 0.8 }); ['#f0913f', '#f4cf4d', '#e2705f', '#7a68b0'].forEach((c, i) => g.add(blob(0.04, 1), c, { x: -0.32 + i * 0.22, y: 0.78 + ((i * 7) % 4) * 0.07, z: 0.05 - (i % 2) * 0.09, sx: 1.7, sz: 0.5 }).add(new THREE.ConeGeometry(0.03, 0.05, 4), c, { x: -0.4 + i * 0.22, y: 0.78 + ((i * 7) % 4) * 0.07, z: 0.05 - (i % 2) * 0.09, rz: -Math.PI / 2, sz: 0.4 })); break; }
    case 'gramophone': g.box(w, 0.66, d, WOOD, 0, 0.33, 0).box(0.4, 0.14, 0.4, DARKWOOD, 0, 0.73, 0).post(0.16, 0.16, 0.015, '#231d1a', 0, 0.8, 0, 24).post(0.05, 0.05, 0.018, '#c8553d', 0, 0.8, 0, 16).add(new THREE.CylinderGeometry(0.24, 0.03, 0.36, 18, 1, true), '#e5bd5a', { x: -0.05, y: 1.05, z: -0.06, rx: 0.75, shade: [0.7, 1.15] }).add(new THREE.CylinderGeometry(0.03, 0.24, 0.36, 18, 1, true).scale(1, -1, 1), '#a9812c', { x: -0.05, y: 1.05, z: -0.055, rx: 0.75 }); break;
    case 'trophies': g.box(w, f.h, 0.04, DARKWOOD, 0, f.h / 2, -d / 2 + 0.02); for (const q of [-1, 1]) g.box(0.05, f.h, d, DARKWOOD, q * (w / 2 - 0.025), f.h / 2, 0); for (const y of [0.05, 0.42, 0.8, 1.18, 1.57]) g.box(w, 0.04, d, WOOD, 0, y, 0); break;
    case 'bar': g.box(w, 0.96, d - 0.1, '#2f6a69', 0, 0.48, 0).box(w + 0.1, 0.07, d + 0.06, WOOD, 0, 0.985, 0); for (let i = 0; i < 9; i++) g.box(0.03, 0.8, 0.02, '#27585a', -w / 2 + 0.35 + i * ((w - 0.7) / 8), 0.48, d / 2 - 0.04); break;
    case 'register': g.box(0.36, 0.12, 0.34, DARK, 0, 1.08, 0).box(0.32, 0.24, 0.04, DARK, 0, 1.28, -0.04, { rx: -0.35 }).box(0.27, 0.18, 0.045, '#8fc2b4', 0, 1.285, -0.035, { rx: -0.35 }); break;
    case 'cups': case 'machine': case 'urn': case 'pastries':
      g.box(w, 0.92, d, '#8a5f40', 0, 0.46, 0).box(w + 0.03, 0.06, d + 0.05, CREAM, 0, 0.95, 0.01);
      if (f.type === 'cups') for (let i = 0; i < 12; i++) g.post(0.034, 0.042, 0.09, i % 3 ? '#fbf6ea' : '#c8553d', -0.3 + (i % 6) * 0.12, 0.98 + (i > 5 ? 0.09 : 0), i % 2 ? 0.05 : -0.1, 12);
      if (f.type === 'machine') g.box(0.8, 0.44, 0.42, '#b9483a', 0, 1.24, -0.03, { shade: [0.85, 1.1] }).box(0.84, 0.05, 0.46, STEEL, 0, 1.47, -0.03).box(0.8, 0.04, 0.44, STEEL, 0, 1.0, 0.02).post(0.05, 0.05, 0.07, STEEL, -0.18, 1.1, 0.2, 10).post(0.05, 0.05, 0.07, STEEL, 0.18, 1.1, 0.2, 10).box(0.02, 0.02, 0.16, DARK, -0.18, 1.15, 0.28).box(0.02, 0.02, 0.16, DARK, 0.18, 1.15, 0.28);
      if (f.type === 'urn') g.post(0.17, 0.17, 0.42, '#c9763f', 0, 0.99, 0, 18).add(blob(0.17, 2), '#c9763f', { y: 1.41, sy: 0.5 }).ball(0.03, DARK, 0, 1.51, 0, 1).box(0.03, 0.04, 0.09, STEEL, 0, 1.08, 0.2);
      if (f.type === 'pastries') { g.box(w - 0.1, 0.03, d - 0.1, WOOD, 0, 1.0, 0).box(w - 0.08, 0.03, d - 0.08, STEEL, 0, 1.4, 0); for (const x of [-1, 1]) for (const z of [-1, 1]) g.box(0.025, 0.4, 0.025, STEEL, x * (w / 2 - 0.06), 1.2, z * (d / 2 - 0.06)); for (let i = 0; i < 6; i++) if (i < 3) g.add(new THREE.TorusGeometry(0.06, 0.03, 7, 12, 4.4), '#d9984a', { x: -0.42 + i * 0.17, y: 1.05, z: 0.05, rx: Math.PI / 2 }); else g.post(0.04, 0.055, 0.06, '#7a5236', 0.02 + (i - 3) * 0.17, 1.02, 0.05, 12).add(blob(0.06, 1), '#a9704a', { x: 0.02 + (i - 3) * 0.17, y: 1.1, z: 0.05, sy: 0.7 }); }
      break;
    case 'shelf': {
      g.box(w, f.h, 0.05, DARKWOOD, 0, f.h / 2, -d / 2 + 0.03); for (const s of [-1, 1]) g.box(0.05, f.h, d, WOOD, s * (w / 2 - 0.025), f.h / 2, 0);
      for (const y of [0.25, 0.7, 1.15]) g.box(w - 0.06, 0.04, d - 0.04, WOOD, 0, y, 0);
      g.box(0.44, 0.14, 0.02, '#fffaf0', 0, 1.42, d / 2).box(0.3, 0.02, 0.022, DARK, 0, 1.44, d / 2);
      const item = ware(f.ware!), flip = new Rng(f.x * 100);
      for (const y of [0.27, 0.72, 1.17]) for (let i = 0; i < 6; i++) g.add(item, null, { sx: 1.45, sy: 1.45, sz: 1.45, x: -w / 2 + 0.2 + i * ((w - 0.4) / 5), y, z: 0.05 + flip.range(-0.03, 0.03), ry: f.ware === 'book' ? 0 : flip.range(-0.4, 0.4) });
      break;
    }
    case 'checkout': g.box(w, 0.92, d, '#4d7a4a', 0, 0.46, 0).box(w + 0.06, 0.06, d + 0.06, WOOD, 0, 0.95, 0).box(0.36, 0.12, 0.3, DARK, 0.5, 1.04, 0).box(0.3, 0.2, 0.04, '#8fc2b4', 0.5, 1.2, 0); break;
  }
  g.base = put;
}

/** A wall seen from inside, with holes where the windows are. Runs along x, faces +z. */
function wall(g: Geo, len: number, y0: number, y1: number, holes: { x: number; y: number; w: number; h: number }[], color: string, at: THREE.Matrix4): void {
  const keep = g.base.clone();
  g.base = keep.clone().multiply(at);
  const rect = (x0: number, x1: number, a: number, b: number, c = color) => { if (x1 - x0 > 0.001 && b - a > 0.001) g.add(new THREE.PlaneGeometry(x1 - x0, b - a), c, { x: (x0 + x1) / 2, y: (a + b) / 2 }); };
  let x = -len / 2;
  for (const h of holes.sort((p, q) => p.x - q.x)) {
    const l = Math.max(x, h.x - h.w / 2), r = Math.min(len / 2, h.x + h.w / 2), t = Math.min(y1, h.y + h.h / 2);
    rect(x, l, y0, y1); rect(l, r, y0, h.y - h.h / 2); rect(l, r, t, y1);
    g.box(r - l + 0.12, 0.05, 0.16, '#fbf6ea', (l + r) / 2, h.y - h.h / 2 - 0.02, 0.06).box(r - l + 0.12, 0.07, 0.03, '#fbf6ea', (l + r) / 2, t + 0.03, 0.015);
    for (const e of [l - 0.03, r + 0.03]) g.box(0.07, t - h.y + h.h / 2, 0.03, '#fbf6ea', e, (t + h.y - h.h / 2) / 2, 0.015);
    x = r;
  }
  rect(x, len / 2, y0, y1);
  g.box(len, 0.1, 0.03, '#fbf6ea', 0, y0 + 0.05, 0.015);
  g.base = keep;
}

/** The room behind a building's real walls, built only while somebody is inside to see it. */
export class InteriorView {
  readonly group = new THREE.Group();
  private loose = new THREE.Group();
  private mat = matter({ vertexColors: true });
  private fire = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  private shapes = new Map<string, THREE.BufferGeometry>();
  private key = '';

  readonly stamp: string;
  static stamp(b: Entity): string { return `${b.building!.extras?.join() ?? ''}|${b.building!.paper ?? ''}`; }
  constructor(private world: World, readonly building: Entity, openings: Opening[]) {
    this.stamp = InteriorView.stamp(building);
    const b = building.building!, r = roomOf(b), g = new Geo(), rng = new Rng(b.style + 7), home = b.type === 'house';
    const paper = home ? b.paper ?? rng.pick(['#eadfc6', '#cfdcd2', '#e8cfbf', '#c9d6de', '#ece2b8']) : b.type === 'cafe' ? '#efdfc4' : '#e6ead8', len = { x: r.x1 - r.x0, z: r.z1 - r.z0 }, cz = (r.z0 + r.z1) / 2;
    g.wear(paper, SKIN.plaster).wear('#f7f1e2', SKIN.plaster);
    for (let i = 0, n = Math.round(len.x / 0.42); i < n; i++) g.add(new THREE.PlaneGeometry(len.x / n - 0.008, len.z).rotateX(-Math.PI / 2), ['#b98a5c', '#ad7e52', '#c19464', '#b38558'][(i * 7) % 4]!, { x: r.x0 + (i + 0.5) * (len.x / n), y: r.floor, z: cz });
    g.add(new THREE.PlaneGeometry(len.x, len.z).rotateX(-Math.PI / 2), '#6f4f35', { y: r.floor - 0.006, z: cz });
    g.add(new THREE.PlaneGeometry(len.x, len.z).rotateX(Math.PI / 2), '#f7f1e2', { y: r.top, z: cz });
    for (let i = 1; i < 4; i++) g.box(0.14, 0.12, len.z, '#c79f72', r.x0 + (i * len.x) / 4, r.top - 0.06, cz);
    const sides: [number, number, number, number, (o: Opening) => number][] = [[0, 0, r.z0, len.x, (o) => o.x], [Math.PI, 0, r.z1, len.x, (o) => -o.x], [Math.PI / 2, r.x0, cz, len.z, (o) => -(o.z - cz)], [-Math.PI / 2, r.x1, cz, len.z, (o) => o.z - cz]];
    for (const [ry, x, z, l, along] of sides) {
      // An opening belongs to the wall whose outside it faces.
      const holes = openings.filter((o) => o.y < r.top - 0.3 && Math.abs(Math.sin(o.ry) + Math.sin(ry)) < 0.01 && Math.abs(Math.cos(o.ry) + Math.cos(ry)) < 0.01).map((o) => ({ x: along(o), y: o.y, w: o.w, h: o.h }));
      wall(g, l, r.floor, r.top, holes, paper, new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z));
    }
    g.box(1.3, 2.3, 0.05, '#fbf6ea', 0, r.floor + 1.12, r.z1 - 0.02).box(1.08, 2.16, 0.07, '#7b5a3e', 0, r.floor + 1.08, r.z1 - 0.03).ball(0.035, '#e5bd5a', -0.42, r.floor + 1.02, r.z1 - 0.09, 1).box(0.9, 0.015, 0.55, '#8a7a5c', 0, r.floor + 0.01, r.z1 - 0.4);
    if (home) { const px = r.x1 - 0.02; g.box(0.03, 0.55, 0.75, DARKWOOD, px, 2.0, r.z0 + 1.1).box(0.035, 0.43, 0.63, ['#7fa7dc', '#e2a27a', '#86ad8c'][b.style % 3]!, px - 0.003, 2.0, r.z0 + 1.1).box(0.04, 0.14, 0.63, '#5f8f5a', px - 0.004, 1.86, r.z0 + 1.1); }
    for (const f of fixturesOf(b)) furniture(g, f, building);
    g.post(0.01, 0.01, 0.35, DARK, 0, r.top - 0.35, cz, 5).add(new THREE.ConeGeometry(0.24, 0.2, 18, 1, true), '#d9a23c', { y: r.top - 0.42, z: cz });
    const mesh = new THREE.Mesh(g.build(), this.mat);
    mesh.receiveShadow = true;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff0c8' }));
    bulb.position.set(0, r.top - 0.48, cz);
    bulb.name = 'bulb';
    this.group.add(mesh, this.loose, bulb);
    this.group.position.set(building.x, building.y, building.z);
    this.group.rotation.y = building.ry;
    this.refresh();
  }
  shape(type: string): THREE.BufferGeometry { let g = this.shapes.get(type); if (!g) this.shapes.set(type, (g = ware(type))); return g; }

  /** Where the k-th thing kept in a fixture sits, in the room's frame. */
  static seat(f: Fixture, k: number, floor: number): THREE.Vector3 {
    const p = new THREE.Vector3();
    if (f.type === 'fridge') p.set(-0.2 + (k % 3) * 0.2, [1.27, 0.87, 0.47][Math.floor(k / 3)]!, 0.02);
    else if (f.type === 'table') p.set(((k % 3) - 1) * f.w * 0.28, f.h, k < 3 ? 0.12 : -0.2);
    else p.set(-f.w / 2 + 0.17 + (k % 3) * ((f.w - 0.34) / 2), f.h * 0.75 - 0.08, (k < 3 ? 0.12 : -0.05) + 0.3);
    return p.applyAxisAngle(new THREE.Vector3(0, 1, 0), f.ry).add(new THREE.Vector3(f.x, floor, f.z));
  }
  refresh(): void {
    const b = this.building.building!, floor = roomOf(b).floor, open = b.open ?? [], fixtures = fixturesOf(b).filter((f) => f.holds);
    const stock = fixtures.map((f) => this.world.itemsAt(this.building.id, f.id)), q = this.world.quests, prizes = b.extras?.includes('trophies') ? [q.counts.shell ?? 0, q.medals.length, Object.keys(q.fish).length] : [], key = JSON.stringify([open, b.lightsOn, prizes, stock.map((l) => l.map((i) => i.id))]);
    if (key === this.key) return;
    this.key = key;
    for (const o of [...this.loose.children]) { this.loose.remove(o); if (o.userData.own) (o as THREE.Mesh).geometry.dispose(); }
    fixtures.forEach((f, n) => {
      const isOpen = open.includes(f.id);
      if (f.closes) {
        const g = new Geo(), c = f.type === 'dresser' ? WOOD : f.type === 'fridge' ? '#f1f5f2' : '#dfe3d8';
        if (f.type === 'fridge') { const a = isOpen ? -1.9 : 0, hw = f.w / 2; g.base.makeTranslation(-hw, 0, f.d / 2 - 0.02).multiply(new THREE.Matrix4().makeRotationY(a)); g.box(f.w, f.h - 0.04, 0.07, c, hw, f.h / 2, 0.02).box(0.03, 0.4, 0.05, STEEL, f.w - 0.08, 1.15, 0.07).box(f.w, 0.02, 0.075, '#c4cfcb', hw, 0.62, 0.021); }
        else { const o = isOpen ? 0.34 : 0, y = f.h * 0.75 + 0.01, hh = f.h - 0.62; g.box(f.w - 0.04, hh, 0.04, c, 0, y, f.d / 2 + o).box(f.w - 0.1, 0.02, f.d - 0.06, WOOD, 0, y - hh / 2 + 0.02, o).box(0.2, 0.025, 0.03, DARK, 0, y, f.d / 2 + 0.035 + o); for (const s of [-1, 1]) g.box(0.02, hh * 0.7, f.d - 0.06, WOOD, s * (f.w / 2 - 0.05), y - 0.02, o); }
        const m = new THREE.Mesh(g.build(), this.mat);
        m.position.set(f.x, floor, f.z); m.rotation.y = f.ry; m.userData.own = true;
        this.loose.add(m);
      }
      if (!f.closes || isOpen) stock[n]!.forEach((i, k) => { const m = new THREE.Mesh(this.shape(i.item!.type), this.mat); m.position.copy(InteriorView.seat(f, k, floor)); m.rotation.y = f.ry + (k % 2) * 0.4; this.loose.add(m); });
    });
    const own = (g: Geo, f: Fixture, glow = false) => { const m = new THREE.Mesh(g.build(), glow ? this.fire : this.mat); m.position.set(f.x, floor, f.z); m.rotation.y = f.ry; m.userData.own = true; this.loose.add(m); }, all = fixturesOf(b), hearth = all.find((f) => f.type === 'fireplace'), show = all.find((f) => f.type === 'trophies');
    if (hearth && open.includes('fireplace')) { const g = new Geo(); for (let i = 0; i < 7; i++) g.add(new THREE.ConeGeometry(0.07 - (i % 3) * 0.012, 0.26 + (i % 3) * 0.09, 7), ['#ff9a3d', '#ffc65a', '#ff7a2e'][i % 3]!, { x: -0.18 + i * 0.06, y: 0.3 + (i % 3) * 0.03, z: 0.02 + (i % 2) * 0.05 }); own(g, hearth, true); }
    if (show) {
      const g = new Geo(), step = (show.w - 0.2) / 5, [shells, , kinds] = prizes as [number, number, number];
      for (let i = 0; i < Math.min(12, shells); i++) g.add(blob(0.035, 1), '#f4c04a', { x: -show.w / 2 + 0.1 + (i % 6) * step, y: 1.25, z: i < 6 ? 0.07 : -0.05, sz: 0.5 });
      ['bronze', 'silver', 'gold'].forEach((m, i) => { if (q.medals.includes(m)) { const c = { bronze: '#b9774a', silver: '#c9ced0', gold: '#f4c04a' }[m]!, x = (i - 1) * 0.24; g.post(0.05, 0.05, 0.02, DARK, x, 0.82, 0, 12).post(0.015, 0.015, 0.07, c, x, 0.84, 0, 8).post(0.03, 0.065, 0.1, c, x, 0.91, 0, 14); } });
      Object.keys(FISH).filter((k) => q.fish[k] !== undefined).slice(0, kinds).forEach((k, i) => g.add(this.shape(k), null, { x: ((i % 3) - 1) * 0.24, y: i < 3 ? 0.46 : 0.09, z: 0, sx: 0.62, sy: 0.62, sz: 0.62, ry: 0.3 }));
      own(g, show);
    }
    const bulb = this.group.getObjectByName('bulb') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    bulb.material.color.set(b.lightsOn ? '#fff0c8' : '#9a9385');
  }
  dispose(): void { this.group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); for (const g of this.shapes.values()) g.dispose(); }
}
