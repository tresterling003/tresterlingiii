import type { App } from '../app';
import { generate614 } from '../core/cases/generate614';
import { ROOM_614 } from '../core/cases/room614';
import { LINES } from '../core/lines';
import { Materials } from '../engine/materials';
import { Physics } from '../engine/physics';
import { Game } from '../game';
import { ALBEDO } from '../room614/albedo';
import { loadMaps } from '../room614/textures';
import { World } from '../room614/world';
import type { Shell } from '../shell';
import { Models } from './models';
import { Place } from './place';
import type { RoomSpec } from './room';
import { ARCADE } from './arcade';
import { WESTERN_ROOM } from './western';
import { TECH_ROOM } from './tech';
import { FUNHOUSE_ROOM } from './funhouse';
import { TRAIN_ROOM } from './train';
import { WARD_ROOM } from './ward';
import { PROLOGUE_ROOM } from './prologue';
import { HOTEL_ROOM } from './hotel';

const T614 = ['carpet', 'walnut', 'linen', 'weave', 'leather', 'marble', 'checker', 'tile', 'metal', 'plaster', 'paper', 'wallpaper'];
export const SPECS: Record<string, RoomSpec> = Object.fromEntries([ARCADE, WESTERN_ROOM, TECH_ROOM, FUNHOUSE_ROOM, TRAIN_ROOM, WARD_ROOM, PROLOGUE_ROOM, HOTEL_ROOM].map(s => [s.id, s]));
const spec = (id: string) => { const s = SPECS[id]; if (!s) throw new Error(`There is no room called ${id}`); return s; };

async function setUp(s: RoomSpec, base: string, progress: (f: number) => void) {
  const names = s.models ?? []; let done = 0, a = 0; const show = () => progress((a + done / Math.max(1, names.length)) * 0.42);
  const [maps, models] = await Promise.all([loadMaps(base, s.textures, f => { a = f; show(); }), Models.load(base, names, () => { done++; show(); })]);
  const place = new Place(new Materials(maps), s.place); s.build(place, models); place.stage.finish(); return { place, models };
}
export async function load(id: string, app: App, progress: (f: number) => void): Promise<Shell> {
  if (id === 'room614') {
    const maps = await loadMaps(app.base, T614, f => progress(f * 0.8)), mats = new Materials(maps), world = new World(mats, maps);
    await world.loadBake(app.base + 'bake/room614.bin'); progress(0.92); world.captureEnvironment(app.r); await app.audio.use(['call', 'tape', 'desk']);
    return Game.create(app, world, app.seed ? generate614(app.seed).data : ROOM_614);
  }
  const s = spec(id), { place, models } = await setUp(s, app.base, progress);
  await place.stage.loadBake(`${app.base}bake/${id}.bin`); progress(0.92); place.captureEnvironment(app.r, s.env ?? [0, 1.5, 0]); void app.audio.use(Object.keys(LINES).filter(k => (s.voices ?? '?').split(' ').some(v => k.startsWith(v))));
  return s.make({ app, spec: s, place, models, mats: place.mats, physics: await Physics.create(place.stage.solids, s.ceiling, undefined, s.pits) });
}
/** For the light baker: only the fixed part of a room. */
export async function loadStage(id: string, base: string) {
  if (id === 'room614') { const maps = await loadMaps(base, T614, () => {}), w = new World(new Materials(maps), maps); return () => w.exportForBake(); }
  const { place } = await setUp(spec(id), base, () => {}); return () => place.stage.exportForBake(ALBEDO);
}
