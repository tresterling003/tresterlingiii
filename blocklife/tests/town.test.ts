import { describe, expect, test } from 'vitest';
import { B, SOLID } from '../src/world/blocks';
import { cellKey, type World } from '../src/world/world';
import { KIT_BY_ID, CARVE } from '../src/build/kits';
import { oriented } from '../src/build/builder';
import { PropManager, type PropInst } from '../src/sim/propmgr';
import { PROP_BY_ID } from '../src/sim/props';
import { classify, scanUnits } from '../src/sim/buildings';
import { Town, type DayReport } from '../src/sim/town';
import { Economy } from '../src/sim/economy';

/** Flat test world: ground at y < 10, everything else from a map. */
class FakeWorld {
  blocks = new Map<number, number>();
  propCells = new Map<number, number>();
  getBlock(x: number, y: number, z: number): number {
    const b = this.blocks.get(cellKey(x, y, z));
    if (b !== undefined) return b;
    return y < 10 ? B.GRASS : B.AIR;
  }
  setBlock(x: number, y: number, z: number, b: number): void {
    this.blocks.set(cellKey(x, y, z), b);
  }
  isSolid(x: number, y: number, z: number): boolean {
    return SOLID[this.getBlock(x, y, z)] === 1 || this.propCells.has(cellKey(x, y, z));
  }
}

function stampKit(w: FakeWorld, id: string, ax: number, ay: number, az: number, f = 0, mat = B.PLASTER): void {
  const o = oriented(KIT_BY_ID.get(id)!, mat, f);
  for (let i = 0; i < o.all.length; i += 4) {
    const b = o.all[i + 3];
    w.setBlock(ax + o.all[i], ay + o.all[i + 1], az + o.all[i + 2], b === CARVE ? B.AIR : b);
  }
}

function setup() {
  const w = new FakeWorld();
  const props = new PropManager();
  props.setWorld(w as unknown as World);
  return { w, props };
}

let nextId = 1;
function place(props: PropManager, type: string, x: number, y: number, z: number, f = 0, owner?: 'you'): PropInst {
  const def = PROP_BY_ID.get(type)!;
  const why = props.check(def, x, y, z, f, () => false);
  if (why) throw new Error(`${type} at ${x},${y},${z}: ${why}`);
  const p: PropInst = { id: nextId++, type, x, y, z, f, paid: def.price, owner };
  props.add(p);
  return p;
}

// Room kit placed with facing 0 at anchor (100, 10, 100): floor at y 9, walls kit x -5..6 and
// z 0..11 -> interior world x 96..105, z 90..99 (the kit grows toward -z for facing 0).
function roomInterior(w: FakeWorld) {
  stampKit(w, 'room', 100, 10, 100, 0);
  return { x0: 96, x1: 105, z0: 90, z1: 99 };
}

describe('buildings', () => {
  test('a room kit with bed, toilet and fridge is a valid home', () => {
    const { w, props } = setup();
    const r = roomInterior(w);
    expect(r.x1 - r.x0).toBeGreaterThan(6);
    place(props, 'bed', r.x0, 10, r.z0);
    place(props, 'toilet', r.x1 - 1, 10, r.z0);
    place(props, 'fridge', r.x1 - 1, 10, r.z0 + 3);
    const units = scanUnits(w, props.list.values());
    classify(units, props.list);
    expect(units).toHaveLength(1);
    const u = units[0];
    expect(u.enclosed).toBe(true);
    expect(u.type).toBe('home');
    expect(u.valid).toBe(true);
    expect(u.beds).toBe(1);
    expect(u.props).toHaveLength(3);
  });

  test('missing furniture is listed', () => {
    const { w, props } = setup();
    const r = roomInterior(w);
    place(props, 'bed', r.x0, 10, r.z0);
    const units = scanUnits(w, props.list.values());
    classify(units, props.list);
    expect(units[0].valid).toBe(false);
    expect(units[0].missing).toEqual(['Toilet', 'Fridge or stove']);
  });

  test('a bed in the open (or under a tree) is not a home', () => {
    const { w, props } = setup();
    for (let x = 195; x < 210; x++) for (let z = 195; z < 210; z++) w.setBlock(x, 16, z, B.LEAVES);
    place(props, 'bed', 200, 10, 200);
    place(props, 'toilet', 204, 10, 200);
    place(props, 'fridge', 204, 10, 203);
    const units = scanUnits(w, props.list.values());
    classify(units, props.list);
    expect(units[0].enclosed).toBe(false);
    expect(units[0].valid).toBe(false);
    expect(units[0].missing[0]).toBe('Walls and a roof');
  });

  test('desks make an office, counter + shelf a shop', () => {
    const { w, props } = setup();
    const r = roomInterior(w);
    place(props, 'desk', r.x0, 10, r.z0);
    place(props, 'desk', r.x0 + 4, 10, r.z0);
    let units = scanUnits(w, props.list.values());
    classify(units, props.list);
    expect(units[0].type).toBe('office');
    expect(units[0].jobs).toBe(2);
    // second room for the shop
    stampKit(w, 'room', 150, 10, 100, 0);
    place(props, 'counter', 146, 10, 90);
    place(props, 'shelf', 151, 10, 90);
    units = scanUnits(w, props.list.values());
    classify(units, props.list);
    const shop = units.find((u) => u.type === 'shop')!;
    expect(shop.valid).toBe(true);
    expect(shop.jobs).toBe(2);
  });
});

describe('town', () => {
  function town(w: FakeWorld, props: PropManager, econ: Economy) {
    const toasts: string[] = [];
    const t = new Town({ world: w, props, econ: () => econ, toast: (m) => toasts.push(m) });
    t.reset('plot', 1, 8);
    return { t, toasts };
  }

  test('residents move in, get jobs and pay rent in the morning', () => {
    const { w, props } = setup();
    const econ = new Economy(300, false);
    const r = roomInterior(w);
    place(props, 'bed', r.x0, 10, r.z0);
    place(props, 'toilet', r.x1 - 1, 10, r.z0);
    place(props, 'fridge', r.x1 - 1, 10, r.z0 + 3);
    stampKit(w, 'room', 150, 10, 100, 0);
    place(props, 'desk', 146, 10, 90);
    place(props, 'solar', 170, 10, 120);
    const { t } = town(w, props, econ);
    let report: DayReport | null = null;
    t.onReport = (rep) => (report = rep);
    t.rescan(8);
    expect(t.units.filter((u) => u.valid)).toHaveLength(2);
    t.update(0.1, 11); // a few hours pass
    expect(t.population).toBe(1);
    expect(t.residents[0].job).toBeGreaterThan(0);
    t.update(0.1, 30.5); // next morning (6:00 of day 2)
    expect(report).not.toBeNull();
    const rep = report as unknown as DayReport;
    expect(rep.day).toBe(2);
    expect(rep.total).toBeGreaterThan(0);
    expect(econ.money).toBeCloseTo(300 + rep.total, 1); // story goals wait for the setup step
  });

  test('unhappy residents leave after two bad mornings', () => {
    const { w, props } = setup();
    const econ = new Economy(300, false);
    const r = roomInterior(w);
    place(props, 'bed', r.x0, 10, r.z0);
    const toilet = place(props, 'toilet', r.x1 - 1, 10, r.z0);
    place(props, 'fridge', r.x1 - 1, 10, r.z0 + 3);
    const { t } = town(w, props, econ);
    t.rescan(8);
    t.update(0.1, 11);
    expect(t.population).toBe(1);
    // break the home: no toilet, no job, in debt
    props.remove(toilet.id);
    econ.force(-1000);
    t.rescan(11);
    t.update(0.1, 11 + 24 * 3);
    expect(t.population).toBe(0);
  });
});
