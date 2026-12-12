import * as THREE from 'three';
import { CharacterModel } from '../three/character';
import { CLIPS, weaponMoves, type LocoParams } from '../three/anim';
import { MENTORS } from '../data/creator';
import { ENEMIES } from '../data/enemies';

const r = new THREE.WebGLRenderer({ antialias: true });
r.setSize(1600, 900);
r.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(r.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8fc6ff);
scene.add(new THREE.HemisphereLight(0xffffff, 0x556644, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.8);
sun.position.set(3, 6, 5);
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshLambertMaterial({ color: 0x6fae4f }));
ground.rotation.x = -Math.PI / 2;
scene.add(ground);
const params = new URLSearchParams(location.search);
const mode = params.get('mode') ?? 'poses';
const cam = new THREE.PerspectiveCamera(35, 16 / 9, 0.1, 100);
const base: LocoParams = { speed: 0, grounded: true, vy: 0, airTime: 0, glide: false, wall: 'none', block: false, combat: false, sprint: false, meditate: false, turn: 0, localVel: { x: 0, z: 0 }, weapon: 'katana' };
const chars: { c: CharacterModel; p: LocoParams; clip?: string; t?: number }[] = [];
const looks = [...MENTORS.map((m) => ({ look: m.look, w: m.weapon })), { look: ENEMIES.agent.look, w: 'kunai' }, { look: ENEMIES.brute.look, w: 'club' }, { look: ENEMIES.wraith.look, w: 'none' }];
if (mode === 'close') {
  const which = (params.get('p') ?? 'ninja').split(',');
  const pm: Record<string, Partial<LocoParams>> = { idle: {}, stance: { combat: true }, ninja: { speed: 12, sprint: true, localVel: { x: 0, z: 12 } }, run: { speed: 6, localVel: { x: 0, z: 6 } }, glide: { grounded: false, glide: true, localVel: { x: 0, z: 10 } }, block: { block: true } };
  which.forEach((w, i) => {
    const l = looks[(i + 1) % looks.length];
    const c = new CharacterModel(l.look, { weapon: l.w, outline: true });
    c.root.position.set((i - (which.length - 1) / 2) * 1.6, 0, 0);
    c.root.rotation.y = 0.7;
    scene.add(c.root);
    chars.push({ c, p: { ...base, ...(pm[w] ?? {}) } });
  });
  cam.position.set(0, 1.5, 4.2);
  cam.lookAt(0, 1.0, 0);
} else if (mode === 'looks') {
  looks.forEach((l, i) => {
    const c = new CharacterModel(l.look, { weapon: l.w, outline: true });
    c.root.position.set((i - (looks.length - 1) / 2) * 1.3, 0, 0);
    scene.add(c.root);
    chars.push({ c, p: { ...base, combat: i % 2 === 1 } });
  });
  cam.position.set(0, 1.6, 9);
  cam.lookAt(0, 1.0, 0);
} else {
  const moves = weaponMoves('katana');
  const list: [string, Partial<LocoParams>, string?, number?][] = [
    ['idle', {}], ['stance', { combat: true }], ['run', { speed: 6 }], ['ninja', { speed: 12, sprint: true, localVel: { x: 0, z: 12 } }],
    ['block', { block: true }], ['jump', { grounded: false, vy: 6 }], ['glide', { grounded: false, glide: true }], ['meditate', { meditate: true }],
    ['seal', {}, 'seal', 0.12], ['l1', {}, 'l1', 0.15], ['l2', {}, 'l2', 0.15], ['l3', {}, 'l3', 0.18], ['heavy', {}, 'h1', 0.3], ['up', {}, 'up', 0.22], ['cast', {}, 'cast', 0.12], ['down', {}, 'knockdown', 0.6],
  ];
  const clipMap: Record<string, any> = { ...CLIPS, l1: moves.light[0].clip, l2: moves.light[1].clip, l3: moves.light[2].clip, h1: moves.heavy.clip, up: moves.launcher.clip };
  list.forEach(([name, p, clip, t], i) => {
    const l = looks[i % 3];
    const c = new CharacterModel(l.look, { weapon: 'katana', outline: true });
    const col = i % 8, row = Math.floor(i / 8);
    c.root.position.set((col - 3.5) * 1.5, 0, -row * 2.6);
    c.root.rotation.y = 0.5;
    scene.add(c.root);
    chars.push({ c, p: { ...base, ...p }, clip, t });
  });
  cam.position.set(0, 3.2, 12);
  cam.lookAt(0, 0.6, -1.5);
}
// settle
for (const ch of chars) {
  for (let i = 0; i < 60; i++) ch.c.update(1 / 60, ch.p);
  if (ch.clip) {
    const moves = weaponMoves('katana');
    const clipMap: Record<string, any> = { ...CLIPS, l1: moves.light[0].clip, l2: moves.light[1].clip, l3: moves.light[2].clip, h1: moves.heavy.clip, up: moves.launcher.clip };
    ch.c.anim.play(clipMap[ch.clip]);
    const steps = Math.round((ch.t ?? 0) / (1 / 120));
    for (let i = 0; i < steps; i++) ch.c.update(1 / 120, ch.p);
  }
}
r.render(scene, cam);
(window as any).__ready = true;
