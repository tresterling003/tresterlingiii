import '@fontsource-variable/bricolage-grotesque';
import * as THREE from 'three';
import './ui/style.css';
import { DesktopInput } from './input/desktop';
import { HeadsetInput } from './input/headset';
import { GROUPS, Toolbox } from './input/tools';
import { Walker } from './input/walker';
import { Life } from './life/life';
import { makeLook } from './sim/people';
import { current, entries, place } from './life/guide';
import { Rng } from './sim/rng';
import { loadWorld, saveWorld, type SaveFile, type ViewState } from './sim/save';
import { stride } from './sim/walk';
import { World } from './sim/world';
import { WorldStore } from './storage/store';
import { Sound } from './ui/audio';
import { DevPanel } from './ui/dev';
import { Hud } from './ui/hud';
import { Ui } from './ui/ui';
import { LOOK, loadLook } from './view/look';
import { Governor, Lens } from './view/post';
import { Stage, type Placement } from './view/stage';

const AUTOSAVE = 45_000, params = new URLSearchParams(location.search);
const canvas = document.getElementById('view') as HTMLCanvasElement;
/** ?quality=low drops pictures, shadows, smoothing and resolution for weak machines; medium drops the camera effects; high never eases off. */
const wanted = params.get('quality'), low = wanted === 'low', handheld = /OculusBrowser|Quest|Android|iPhone|iPad|Mobile/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
LOOK.rich = !low; LOOK.lite = handheld; LOOK.fixed = wanted === 'high'; LOOK.post = !low && wanted !== 'medium' && (LOOK.fixed || !handheld);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !low, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(low ? 0.6 : Math.min(devicePixelRatio, handheld ? 1.75 : 2));
renderer.xr.enabled = true;
const camera = new THREE.PerspectiveCamera(38, 1, 0.02, 90);
const stage = new Stage(renderer), tools = new Toolbox(stage), life = new Life(stage), sound = new Sound();
stage.scene.add(camera);
stage.sky.sun.castShadow = !low;
const desktop = new DesktopInput(stage, camera, canvas, tools), headset = new HeadsetInput(stage, tools, life), walker = new Walker(stage, camera, canvas, life), store = await WorldStore.open();

const packed = (p: Placement) => [p.x, p.y, p.z, p.yaw, p.scale];
const unpack = (a: number[]): Placement => ({ x: a[0]!, y: a[1]!, z: a[2]!, yaw: a[3]!, scale: a[4]! });
let away: Placement | null = null, broken = false;
/** The miniature's own placement, whatever is on screen right now. */
const desk = () => away ?? walker.home ?? stage.place;
const viewState = (): ViewState => ({ desktop: packed(desk()).concat(desktop.pitch), headset: headset.mode !== 'none' && !life.active ? packed(stage.place) : headset.saved ? packed(headset.saved) : undefined });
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
  tools.cancel();
  walker.abort();
  stage.show(world);
  if (view.desktop?.length === 6) { Object.assign(stage.place, unpack(view.desktop)); desktop.pitch = view.desktop[5]!; }
  else { Object.assign(stage.place, { x: 0, y: 0.9, z: 0, yaw: -0.5, scale: desktop.homeScale() }); desktop.pitch = 0.6; }
  headset.saved = view.headset?.length === 5 ? unpack(view.headset) : null;
  ui.update(true);
  ui.syncTools();
}
const read = (file: unknown) => { const { world, view } = loadWorld(file); show(world, view); };

const NAMES = ['Heron Rock', 'Marlow Isle', 'Thistle Key', 'Pebble Holm', 'Linden Skerry', 'Quill Island', 'Saffron Bay', 'Otter Holm'];
const settle = (r: { ok: true; say?: string } | { ok: false; why: string }, done?: string) => { ui.toast(r.ok ? r.say ?? done ?? '' : r.why); ui.update(true); };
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
  live: (name, look) => {
    if (!stage.world.player && !life.arrive(name, look)) return;
    stage.selected = stage.followed = null;
    tools.set({ tool: 'look' });
    desktop.enabled = false;
    document.body.classList.add('living');
    walker.dive();
    ui.update(true);
  },
  freshLook: () => makeLook(new Rng(Math.floor(Math.random() * 1e9)), Math.floor(Math.random() * 6), 30),
  trade: (id) => { const r = stage.world.execute({ do: 'live', action: { act: 'trade', id } }); if (r.ok) sound.play('coin'); settle(r, 'It is yours'); },
  remove: (id) => { const name = stage.world.entities.get(id)?.name; settle(stage.world.execute({ do: 'remove', id }), `${name ?? 'The animal'} is gone. Undo brings ${name ? 'them' : 'it'} back`); if (!stage.world.entities.get(id)) stage.selected = stage.followed = null; ui.update(true); },
  makeHome: (id) => settle(stage.world.execute({ do: 'live', action: { act: 'moveHome', id } })),
  restyle: (name, look) => settle(stage.world.execute({ do: 'live', action: { act: 'style', name, look } })),
  track: (t) => {
    life.chosen = t.key;
    if (walker.mode !== 'off') { if (t.tool) ui.toast('Go back to the miniature for this one'); return; }
    if (t.tool) { tools.set({ tool: t.tool as never }); if (t.pick) tools.set({ building: t.pick as never }); ui.toast(t.how); const at = place(stage.world, t).at; if (at) desktop.focus(at.x, at.z); }
    else ui.toast(stage.world.player ? 'Step inside to do this one' : 'Step inside and move in to do this one');
  },
  accept: (id) => { const r = stage.world.execute({ do: 'quest', action: { act: 'accept', id } }); if (r.ok) life.chosen = id; settle(r); return r.ok; },
  drop: (id) => { stage.world.execute({ do: 'quest', action: { act: 'drop', id } }); if (life.chosen === id) life.chosen = null; },
  followed: () => life.chosen,
  living: () => walker.mode !== 'off',
  enter: async (kind) => { walker.abort(); away = { ...stage.place }; sound.wake(); await headset.start(kind); },
  follow: (id) => { stage.selected = id ?? stage.selected; stage.followed = id; const e = stage.world.entities.get(id); if (e) desktop.focus(e.x, e.z, Math.max(stage.place.scale, 1 / 26)); ui.update(true); },
  select: (id) => { stage.selected = id; const e = stage.world.entities.get(id); stage.followed = null; if (e) desktop.focus(e.x, e.z); ui.update(true); },
});
const hud = new Hud(life, walker, matchMedia('(pointer: coarse)').matches);
document.getElementById('ui')!.prepend(hud.root);
walker.deskCamera = () => desktop.camPose();
walker.onArrive = () => { ui.toast(matchMedia('(pointer: coarse)').matches ? 'Left thumb walks, right thumb looks. Tap to use things' : 'WASD to walk, mouse to look, E to use, B for your bag. Click to hide the cursor'); void save().catch(() => {}); };
walker.onLeft = () => { desktop.enabled = headset.mode === 'none'; document.body.classList.remove('living'); ui.update(true); autosave(); };
life.onSay = (t) => { ui.toast(t); headset.palette.message = t; headset.palette.refresh(); };
life.onSound = (n) => sound.play(n);
walker.onGoals = () => ui.showJournal();
headset.palette.onGoals = () => life.goals(entries(stage.world, true));
stage.onNotice = (n) => { ui.fanfare.add(n); sound.play(n.kind === 'chapter' || n.kind === 'rank' ? 'fanfare' : 'win'); headset.palette.message = `${n.title}. ${n.text}`; headset.palette.refresh(); if (n.kind === 'chapter') stage.delight.fireworks(8); ui.syncTools(); };
stage.delight.onBang = () => sound.play('bang');
stage.onThunder = () => sound.play('thunder');
tools.onChange = () => { ui.syncTools(); headset.palette.refresh(); };
tools.onRefused = (why) => { ui.toast(why); headset.palette.message = why; headset.palette.refresh(); };
tools.onUsed = (t) => sound.use(t);
const pick = (o: THREE.Vector3, d: THREE.Vector3) => {
  const e = stage.pick(o, d);
  if (tools.tool === 'remove') {
    if (!e || e.kind === 'player') return;
    const r = stage.world.execute({ do: 'remove', id: e.id });
    tools[r.ok ? 'onUsed' : 'onRefused'](r.ok ? 'remove' as never : r.why as never);
    if (r.ok) ui.toast('Gone. Undo brings it back');
    ui.update(true);
    return;
  }
  stage.selected = e?.id ?? null;
  if (!e) stage.followed = null;
  ui.update(true);
};
desktop.onPick = pick;
headset.onPick = (o, d) => { pick(o, d); headset.palette.refresh(); };
headset.onStart = () => { desktop.enabled = false; document.body.classList.add('in-headset'); };
headset.onEnd = () => { desktop.enabled = true; away = null; document.body.classList.remove('in-headset'); resize(); autosave(); };
addEventListener('pointerdown', () => sound.wake(), { capture: true });

function resize(): void {
  if (renderer.xr.isPresenting) return;
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  if (walker.mode === 'off') camera.fov = 38;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || walker.mode !== 'off') return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (stage.world.undo()) ui.toast('Undone'); ui.update(true); return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === '[') tools.set({ radius: tools.radius / 1.2 });
  else if (e.key === ']') tools.set({ radius: tools.radius * 1.2 });
  else if (e.key === 'r' && tools.tool === 'build') tools.set({ turn: tools.turn + Math.PI / 8 });
  else if (e.key === 'h') desktop.home();
  else if (e.key === 'Escape') { stage.selected = stage.followed = null; tools.set({ tool: 'look' }); ui.update(true); }
  else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); stage.world.execute({ do: 'speed', speed: stage.world.speed ? 0 : 1 }); ui.update(true); }
  else if (GROUPS[Number(e.key) - 1]) tools.open(GROUPS[Number(e.key) - 1]!.id);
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
await loadLook(renderer);
await begin();
const dev = new DevPanel(stage, renderer);

document.addEventListener('visibilitychange', () => { if (document.hidden) autosave(); });
addEventListener('pagehide', autosave);
setInterval(autosave, AUTOSAVE);
void HeadsetInput.support().then((s) => ui.offerXr(s));

const lens = LOOK.post ? new Lens(renderer) : null;
if (lens) stage.sky.sun.shadow.mapSize.set(4096, 4096);
/** What to give up, dearest first, when a machine cannot keep up. */
const density = (d: number) => () => { if (renderer.getPixelRatio() > d) { renderer.setPixelRatio(d); resize(); } };
let effects = true;
const governor = new Governor([density(1.5), () => { if (lens) lens.contact = false; }, density(1), () => { effects = false; stage.sky.sun.shadow.mapSize.set(2048, 2048); stage.sky.sun.shadow.map?.dispose(); stage.sky.sun.shadow.map = null; }, () => { stage.shadowEvery = 3; }, density(0.75), () => { stage.sky.sun.castShadow = false; density(0.6)(); }]);
let last = performance.now(), seek = 0;
const eye = new THREE.Vector3(), aim = new THREE.Vector3();
renderer.setAnimationLoop((now) => {
  // After a hidden tab the world resumes; it does not race to catch up.
  const gap = now - last, dt = Math.min(0.1, Math.max(0, gap / 1000)), t0 = performance.now();
  last = now;
  stage.world.advance(dt);
  const simMs = performance.now() - t0;
  if (headset.mode === 'none') { if (walker.mode === 'off') desktop.update(dt); else walker.update(dt); eye.copy(camera.position); }
  else { headset.update(dt, camera); eye.setFromMatrixPosition(camera.matrixWorld); }
  if (!life.active && (seek -= dt) <= 0) {
    // On the miniature the arrow only appears for a goal you picked that has a place.
    seek = 0.5;
    const t = life.chosen ? current(stage.world, life.chosen, false) : null, at = t?.key === life.chosen && t?.favour ? place(stage.world, t).at : null;
    stage.delight.play.guide = at && { x: at.x, y: stage.world.terrain.heightAt(at.x, at.z) + 4 * stage.folk.exaggerate, z: at.z };
  }
  stage.update(dt, eye);
  ui.update();
  hud.update();
  const tip = life.active && walker.mode === 'walk' ? life.advice() : null;
  if (tip) life.onSay(tip);
  const rain = stage.world.weather.type;
  sound.rain((rain === 'storm' ? 1 : rain === 'rain' ? 0.7 : 0) * (stage.person ? (stage.person.indoors ? 0.35 : 1) : 0.4));
  sound.tick(stage.sky.night, stage.world.speed === 0);
  if (lens && effects && headset.mode === 'none') {
    const near = walker.mode === 'off', focus = near ? eye.distanceTo(stage.shadowCentre ?? aim.set(stage.place.x, stage.place.y, stage.place.z)) : 6;
    lens.draw(stage.scene, camera, focus, near ? 1 - stage.depth : 0, stage.place.scale);
  } else renderer.render(stage.scene, camera);
  if (headset.mode === 'none' && walker.mode !== 'dive') governor.frame(gap);
  dev.frame(dt, simMs);
});
document.body.classList.add('ready');
// For automated checks and the browser console.
Object.assign(window, { pocket: { stage, tools, desktop, headset, life, walker, stride, save, snapshot, renderer, governor, lens, LOOK } });
