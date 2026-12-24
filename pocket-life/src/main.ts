import '@fontsource-variable/bricolage-grotesque';
import * as THREE from 'three';
import './ui/style.css';
import { DesktopInput } from './input/desktop';
import { HeadsetInput } from './input/headset';
import { TOOLS, Toolbox } from './input/tools';
import { loadWorld, saveWorld, type SaveFile, type ViewState } from './sim/save';
import { World } from './sim/world';
import { WorldStore } from './storage/store';
import { Sound } from './ui/audio';
import { DevPanel } from './ui/dev';
import { Ui } from './ui/ui';
import { Stage, type Placement } from './view/stage';

const AUTOSAVE = 45_000, params = new URLSearchParams(location.search);
const canvas = document.getElementById('view') as HTMLCanvasElement;
/** ?quality=low drops shadows, smoothing and resolution for weak machines. */
const low = params.get('quality') === 'low';
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(low ? 0.6 : Math.min(devicePixelRatio, 2));
renderer.xr.enabled = true;
const camera = new THREE.PerspectiveCamera(38, 1, 0.02, 90);
const stage = new Stage(renderer), tools = new Toolbox(stage), sound = new Sound();
stage.scene.add(camera);
stage.sky.sun.castShadow = !low;
const desktop = new DesktopInput(stage, camera, canvas, tools), headset = new HeadsetInput(stage, tools), store = await WorldStore.open();

const packed = (p: Placement) => [p.x, p.y, p.z, p.yaw, p.scale];
const unpack = (a: number[]): Placement => ({ x: a[0]!, y: a[1]!, z: a[2]!, yaw: a[3]!, scale: a[4]! });
let away: Placement | null = null, broken = false;
const viewState = (): ViewState => ({ desktop: packed(headset.mode === 'none' || !away ? stage.place : away).concat(desktop.pitch), headset: headset.mode !== 'none' ? packed(stage.place) : headset.saved ? packed(headset.saved) : undefined });
const snapshot = () => saveWorld(stage.world, JSON.parse(JSON.stringify(viewState())));

let backedUp = 0;
async function save(): Promise<void> {
  const deep = Date.now() - backedUp > 5 * 60_000;
  await store.put(snapshot(), deep);
  if (deep) backedUp = Date.now();
  broken = false;
}
/** Background saves complain once, not every time. */
const autosave = () => { if (stage.world) save().catch((e: Error) => { if (!broken) ui.toast(`Not saved: ${e.message}`); broken = true; }); };

function show(world: World, view: ViewState = {}): void {
  tools.end();
  stage.show(world);
  if (view.desktop?.length === 6) { Object.assign(stage.place, unpack(view.desktop)); desktop.pitch = view.desktop[5]!; }
  else { Object.assign(stage.place, { x: 0, y: 0.9, z: 0, yaw: -0.5, scale: desktop.homeScale() }); desktop.pitch = 0.6; }
  headset.saved = view.headset?.length === 5 ? unpack(view.headset) : null;
  ui.update(true);
  ui.syncTools();
}
const read = (file: unknown) => { const { world, view } = loadWorld(file); show(world, view); };

const NAMES = ['Heron Rock', 'Marlow Isle', 'Thistle Key', 'Pebble Holm', 'Linden Skerry', 'Quill Island', 'Saffron Bay', 'Otter Holm'];
const ui: Ui = new Ui(document.getElementById('ui')!, stage, tools, {
  undo: () => { if (stage.world.undo()) ui.toast('Undone'); ui.update(true); },
  morning: () => { stage.world.advanceToMorning(); ui.update(true); },
  home: () => desktop.home(),
  save: async () => { await save(); ui.toast('Saved'); },
  sound: () => { sound.wake(); return sound.toggle(); },
  create: async (name, seed) => { if (store.works) await save(); show(World.create(name || NAMES[Math.floor(Math.random() * NAMES.length)]!, seed || Math.random().toString(36).slice(2))); backedUp = 0; if (store.works) await save(); },
  open: async (id) => { if (id === stage.world.id) return; await save(); const f = await store.get(id); if (f) read(f); await save(); },
  slots: () => store.list(),
  exportFile: () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(snapshot())], { type: 'application/json' }));
    a.download = `${stage.world.name.replace(/[^\w-]+/g, '-').toLowerCase()}.pocketlife.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
  importFile: async (f) => {
    let data: SaveFile;
    try { data = JSON.parse(await f.text()); } catch { throw new Error('This is not a Pocket Life save.'); }
    const { world, view } = loadWorld(data);
    if (store.works) { await save(); const had = await store.get(world.id); if (had) await store.put(had, true); }
    show(world, view);
    if (store.works) await store.put(snapshot(), true);
    ui.toast(`${world.name} is back`);
  },
  restore: async () => {
    const [last] = await store.backups(stage.world.id);
    if (!last) throw new Error('There is no earlier save of this island yet.');
    await store.put(snapshot(), true);
    read(last);
    ui.toast('Went back to the earlier save');
  },
  enter: async (kind) => { away = { ...stage.place }; sound.wake(); await headset.start(kind); },
  follow: (id) => { stage.selected = id ?? stage.selected; stage.followed = id; const e = stage.world.entities.get(id); if (e) desktop.focus(e.x, e.z, Math.max(stage.place.scale, 1 / 26)); ui.update(true); },
  select: (id) => { stage.selected = id; const e = stage.world.entities.get(id); stage.followed = null; if (e) desktop.focus(e.x, e.z); ui.update(true); },
});
tools.onChange = () => { ui.syncTools(); headset.palette.refresh(); };
tools.onRefused = (why) => { ui.toast(why); headset.palette.message = why; headset.palette.refresh(); };
tools.onUsed = (t) => sound.use(t);
desktop.onPick = (o, d) => { const e = stage.pick(o, d); stage.selected = e?.id ?? null; if (!e) stage.followed = null; ui.update(true); };
headset.onStart = () => { desktop.enabled = false; document.body.classList.add('in-headset'); };
headset.onEnd = () => { desktop.enabled = true; away = null; document.body.classList.remove('in-headset'); resize(); autosave(); };
addEventListener('pointerdown', () => sound.wake(), { capture: true });

function resize(): void {
  if (renderer.xr.isPresenting) return;
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = 38;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (stage.world.undo()) ui.toast('Undone'); ui.update(true); return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === '[') tools.set({ radius: tools.radius / 1.2 });
  else if (e.key === ']') tools.set({ radius: tools.radius * 1.2 });
  else if (e.key === 'h') desktop.home();
  else if (e.key === 'Escape') { stage.selected = stage.followed = null; tools.set({ tool: 'look' }); ui.update(true); }
  else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); stage.world.execute({ do: 'speed', speed: stage.world.speed ? 0 : 1 }); ui.update(true); }
  else if (/^\d$/.test(e.key)) { const t = [...'1234567890'].indexOf(e.key); tools.set({ tool: TOOLS[t]! }); }
});

// Reopen the last island, stepping back through backups if the newest save is damaged.
async function begin(): Promise<void> {
  const seed = params.get('seed');
  const slot = seed ? undefined : (await store.list())[0];
  if (slot) {
    for (const f of [await store.get(slot.id), ...(await store.backups(slot.id))]) {
      try { read(f); return; } catch (e) { console.warn('Save skipped:', e); ui.toast('The latest save was damaged, so an earlier one was opened.'); }
    }
  }
  show(World.create('Heron Rock', seed ?? 'heron rock'));
  if (!store.works) ui.toast('This browser is not letting the game save. Use Export to keep your island.');
}
await begin();
const dev = new DevPanel(stage, renderer);

document.addEventListener('visibilitychange', () => { if (document.hidden) autosave(); });
addEventListener('pagehide', autosave);
setInterval(autosave, AUTOSAVE);
void HeadsetInput.support().then((s) => ui.offerXr(s));

let last = performance.now();
const eye = new THREE.Vector3();
renderer.setAnimationLoop((now) => {
  // After a hidden tab the world resumes; it does not race to catch up.
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)), t0 = performance.now();
  last = now;
  stage.world.advance(dt);
  const simMs = performance.now() - t0;
  if (headset.mode === 'none') { desktop.update(dt); eye.copy(camera.position); }
  else { headset.update(dt, camera); eye.setFromMatrixPosition(camera.matrixWorld); }
  stage.update(dt, eye);
  ui.update();
  sound.tick(stage.sky.night, stage.world.speed === 0);
  renderer.render(stage.scene, camera);
  dev.frame(dt, simMs);
});
document.body.classList.add('ready');
// For automated checks and the browser console.
Object.assign(window, { pocket: { stage, tools, desktop, headset, save, snapshot, renderer } });
