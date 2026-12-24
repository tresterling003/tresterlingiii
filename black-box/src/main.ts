import * as THREE from 'three';
import { generate614 } from './core/cases/generate614';
import { ROOM_614 } from './core/cases/room614';
import { SaveFile } from './core/save';
import { Audio3D } from './engine/audio';
import { Materials } from './engine/materials';
import { Game } from './game';
import { loadMaps } from './room614/textures';
import { World } from './room614/world';
import { Hud } from './ui/hud';

const q = new URLSearchParams(location.search), base = import.meta.env.BASE_URL;
const canvas = document.getElementById('view') as HTMLCanvasElement;
let hud: Hud | null = null;
async function boot() {
  const maps = await loadMaps(base, f => hudEarly(f)), mats = new Materials(maps), world = new World(mats, maps);
  hud = new Hud(document.getElementById('ui')!, world.scene); hud.progress(0.85);
  if (q.has('export')) { (window as never as Record<string, unknown>).__bakeExport = () => world.exportForBake(); return; }
  await world.loadBake(base + 'bake/room614.bin'); hud.progress(0.92);
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1; r.xr.enabled = true; r.xr.setReferenceSpaceType('local-floor');
  const cam = new THREE.PerspectiveCamera(74, 1, 0.02, 60);
  const size = () => { if (r.xr.isPresenting) return; r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = cam.aspect < 1 ? 88 : 70; cam.updateProjectionMatrix(); };
  size(); addEventListener('resize', size);
  const seed = q.get('seed'), data = seed ? generate614(seed.slice(0, 40)).data : ROOM_614;
  world.captureEnvironment(r);
  const game = await Game.create(r, cam, world, mats, hud, new Audio3D(), new SaveFile(), data);
  game.takePhotographs();
  game.xrReady = !!(await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false));
  if (q.has('test') || import.meta.env.DEV) Object.assign(window, { __game: game, __THREE: THREE });
  let last = performance.now();
  if (!q.has('shot')) r.setAnimationLoop(t => { const dt = Math.min(0.05, Math.max(0, (t - last) / 1000)); last = t; game.update(dt); r.render(world.scene, cam); });
  else Object.assign(window, { __shot: (p: number[], t: number[], fov = 72) => { cam.fov = fov; cam.updateProjectionMatrix(); cam.position.fromArray(p); cam.lookAt(t[0], t[1], t[2]); cam.children.forEach(c => { c.visible = false; }); world.hallOpen = p[2] > 5; world.update(0.016, cam.position); r.render(world.scene, cam); return [r.info.render.calls, r.info.render.triangles, world.stage.vertexCount]; } });
  addEventListener('pagehide', () => game.autosave()); document.addEventListener('visibilitychange', () => { if (document.hidden) game.autosave(); });
  hud.loaded(); if (!q.has('shot')) game.titleMenu();
}
function hudEarly(f: number) { const b = document.querySelector<HTMLElement>('#load b'); if (b) b.style.width = `${f * 80}%`; }
document.getElementById('ui')!.innerHTML = '<div id="load"><h1>THE BLACK BOX</h1><p>Room 614</p><i><b></b></i></div>';
boot().catch(e => { console.error(e); const p = document.querySelector('#load p'); if (p) { p.textContent = `Could not start: ${(e as Error).message}`; (p.parentElement as HTMLElement).hidden = false; } });
