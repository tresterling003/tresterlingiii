import * as THREE from 'three';
import { App } from './app';
import { loadStage } from './rooms/load';
import { Hud } from './ui/hud';

const q = new URLSearchParams(location.search), canvas = document.getElementById('view') as HTMLCanvasElement;
const hud = new Hud(document.getElementById('ui')!), at = q.get('room') ?? 'arcade';
async function boot() {
  if (q.has('export')) { const s = await loadStage(at, import.meta.env.BASE_URL); (window as never as Record<string, unknown>).__bakeExport = s; return; }
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  r.toneMapping = THREE.ACESFilmicToneMapping; r.xr.enabled = true; r.xr.setReferenceSpaceType('local-floor');
  const cam = new THREE.PerspectiveCamera(74, 1, 0.02, 60);
  const size = () => { if (r.xr.isPresenting) return; r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = cam.aspect < 1 ? 88 : 70; cam.updateProjectionMatrix(); };
  size(); addEventListener('resize', size);
  const app = new App(r, cam, hud, q);
  app.xrReady = !!(await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false));
  await app.go(at, q.get('seed')?.slice(0, 40) ?? null);
  let last = performance.now(); const shot = q.has('shot');
  if (!shot) r.setAnimationLoop(t => { const dt = Math.min(0.05, Math.max(0, (t - last) / 1000)); last = t; app.frame(dt); });
  // Developer screenshots: any viewpoint, no interface.
  else { hud.close(); Object.assign(window, { __shot: (p: number[], t: number[], fov = 72) => { const g = app.room!; g.phase = 'shot'; for (let i = 0; i < 3; i++) g.update(0.016); cam.fov = fov; cam.updateProjectionMatrix(); cam.position.fromArray(p); cam.lookAt(t[0], t[1], t[2]); app.dark(0); g.update(0); app.dark(0); cam.position.fromArray(p); cam.lookAt(t[0], t[1], t[2]); app.draw(g.scene, 0, q.has('film')); return [r.info.render.calls, r.info.render.triangles, g.stage.vertexCount]; } }); }
  addEventListener('pagehide', () => app.room?.autosave()); document.addEventListener('visibilitychange', () => { if (document.hidden) app.room?.autosave(); });
}
boot().catch(e => { console.error(e); hud.fatal(`Could not start: ${(e as Error).message}`); });
