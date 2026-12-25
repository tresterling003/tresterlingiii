import { EntityStore } from './entities';
import { freshFete, type Fete } from './fete';
import { hashString } from './rng';
import { MAX_H, MIN_H, N, RIM_H } from './terrain';
import { freshQuests, seedQuests, type Quests } from './quests';
import type { Road } from './town';
import { SURFACES, type Entity, type LedgerEntry, type Weather, type WorldEvent } from './types';
import { World } from './world';
import type { SpeedIndex } from './clock';

export const SAVE_VERSION = 4;

/** Where the player left the island, kept with the world so it reopens the same way. */
export interface ViewState { desktop?: number[]; headset?: number[] }

export interface SaveFile {
  format: 'pocket-life'; version: number; checksum: number;
  body: {
    id: string; name: string; seed: number; createdOn: string; savedOn: string;
    time: number; speed: SpeedIndex; rng: number; nextEntity: number; nextEvent: number;
    heights: string; surface: string; roads: Road[]; entities: Entity[]; history: WorldEvent[]; weather: Weather; ledger: LedgerEntry[]; quests: Quests; fete: Fete; view: ViewState;
  };
}

function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromBase64(s: string): Uint8Array<ArrayBuffer> {
  const raw = atob(s), out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function saveWorld(w: World, view: ViewState = {}): SaveFile {
  const body: SaveFile['body'] = {
    id: w.id, name: w.name, seed: w.seed, createdOn: w.createdOn, savedOn: new Date().toISOString(),
    time: w.time, speed: w.speed, rng: w.rng.state, nextEntity: w.entities.nextId, nextEvent: w.nextEventId,
    heights: toBase64(new Uint8Array(w.terrain.heights.buffer)), surface: toBase64(w.terrain.surface),
    roads: w.roads, entities: [...w.entities.values()], history: w.history, weather: w.weather, ledger: w.ledger, quests: w.quests, fete: w.fete, view,
  };
  return structuredClone({ format: 'pocket-life' as const, version: SAVE_VERSION, checksum: hashString(JSON.stringify(body)), body });
}

export class SaveError extends Error {}

/** One entry per old version: turns a version-N body into version N+1. */
export const MIGRATIONS: Record<number, (body: any) => any> = {
  // Version 2 widened the sea from 193 to 257 points a side, and added weather and money.
  1: (b) => {
    const OLD = 193, pad = (N - OLD) / 2, h0 = new Float32Array(fromBase64(b.heights).buffer), s0 = fromBase64(b.surface);
    const h = new Float32Array(N * N).fill(RIM_H), s = new Uint8Array(N * N);
    for (let z = 0; z < OLD; z++) for (let x = 0; x < OLD; x++) { h[(z + pad) * N + x + pad] = h0[z * OLD + x]!; s[(z + pad) * N + x + pad] = s0[z * OLD + x]!; }
    return { ...b, heights: toBase64(new Uint8Array(h.buffer)), surface: toBase64(s), weather: { type: 'clear', until: 0, snow: 0 }, ledger: [] };
  },
  // Version 3 added goals, favours and treasure. The shells are hidden once the island is standing again.
  2: (b) => ({ ...b, quests: freshQuests() }),
  // Version 4 added gardens, parties, purses for residents and places you can own.
  3: (b) => ({ ...b, fete: freshFete() }),
};

export function loadWorld(file: unknown, migrations = MIGRATIONS, target = SAVE_VERSION): { world: World; view: ViewState } {
  const f = file as SaveFile;
  if (!f || f.format !== 'pocket-life' || !f.body) throw new SaveError('This is not a Pocket Life save.');
  if (f.version > target) throw new SaveError('This save was made by a newer version of the game.');
  if (hashString(JSON.stringify(f.body)) !== f.checksum) throw new SaveError('This save is damaged.');
  let body: any = structuredClone(f.body);
  for (let v = f.version; v < target; v++) {
    const step = migrations[v];
    if (!step) throw new SaveError(`No upgrade path from save version ${v}.`);
    body = step(body);
  }
  const b = body as SaveFile['body'], w = new World(b.id, b.name, b.seed);
  const heights = fromBase64(b.heights), surface = fromBase64(b.surface);
  if (heights.length !== N * N * 4 || surface.length !== N * N) throw new SaveError('The land in this save is the wrong size.');
  w.terrain.heights.set(new Float32Array(heights.buffer));
  w.terrain.surface.set(surface);
  w.createdOn = b.createdOn; w.time = b.time; w.speed = b.speed; w.rng.state = b.rng;
  w.roads = b.roads; w.history = b.history; w.weather = b.weather; w.ledger = b.ledger; w.quests = b.quests; w.fete = b.fete; w.nextEventId = b.nextEvent;
  w.entities = new EntityStore(b.nextEntity);
  for (const e of b.entities) w.entities.add(e);
  const problems = checkWorld(w);
  if (problems.length) throw new SaveError(`This save does not add up: ${problems[0]}`);
  w.forgetCaches();
  w.refreshGround();
  seedQuests(w);
  return { world: w, view: b.view ?? {} };
}

/** Every rule a healthy world obeys. Empty means healthy. */
export function checkWorld(w: World): string[] {
  const bad: string[] = [], ids = w.entities;
  for (const h of w.terrain.heights) if (!(h >= MIN_H - 0.01 && h <= MAX_H + 0.01)) { bad.push('land height out of range'); break; }
  for (const s of w.terrain.surface) if (s >= SURFACES.length) { bad.push('unknown ground type'); break; }
  for (const f of w.quests.favours) if (!ids.get(f.from)?.citizen || (f.to && !ids.get(f.to))) bad.push(`${f.id} is asked by nobody known`);
  if (!Number.isInteger(w.quests.owed) || w.quests.owed < 0) bad.push('prize money is wrong');
  for (const e of ids.values()) {
    if (![e.x, e.y, e.z, e.ry].every(Number.isFinite)) bad.push(`${e.id} has no valid position`);
    if (Number(e.id.split('-')[1]) >= ids.nextId) bad.push(`${e.id} is ahead of the id counter`);
    if (e.ownerId && !ids.get(e.ownerId)) bad.push(`${e.id} is owned by nobody known`);
    if (!e[e.kind]) bad.push(`${e.id} is missing its ${e.kind} data`);
    const p = e.player;
    if (p) {
      if (!ids.get(p.homeId)?.building) bad.push('you have no home');
      if (p.insideId && !ids.get(p.insideId)?.building) bad.push('you are inside something missing');
      let sum = 0;
      for (const l of w.ledger) sum += (l.to === e.id ? l.cents : 0) - (l.from === e.id ? l.cents : 0);
      if (sum !== p.money || !Number.isInteger(p.money) || p.money < 0) bad.push('your money does not match the ledger');
    }
    if (e.item && !ids.get(e.item.at.in)) bad.push(`${e.id} is kept somewhere missing`);
    if (e.bed && !(e.bed.grown >= 0 && e.bed.grown <= 1)) bad.push(`${e.id} grew wrong`);
    if (e.building?.yours && !w.player) bad.push(`${e.id} is run by nobody`);
    const c = e.citizen;
    if (c && !((c.money ?? 0) >= 0)) bad.push(`${e.id} has an impossible purse`);
    if (!c) continue;
    if (!ids.get(c.homeId)?.building) bad.push(`${e.id} has no home`);
    if (c.workId && !ids.get(c.workId)) bad.push(`${e.id} works nowhere known`);
    if (c.insideId && !ids.get(c.insideId)?.building) bad.push(`${e.id} is inside something missing`);
    if (c.path.length % 2) bad.push(`${e.id} has a broken path`);
    for (const id of Object.keys(c.relations)) if (!ids.get(id)) bad.push(`${e.id} knows a missing person`);
  }
  return bad;
}
