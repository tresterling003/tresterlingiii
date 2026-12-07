// The town: residents move into the homes you build, take jobs in your offices and shops, want
// shops, fun and power nearby, pay rent and taxes each morning, and leave if they stay unhappy.
// Story goals guide the start; timed requests keep the pressure on; population levels unlock tiers.
import { B } from '../world/blocks';
import type { Economy } from './economy';
import { PropManager, type PropInst } from './propmgr';
import { PROP_BY_ID } from './props';
import { classify, scanUnits, type ScanWorld, type Unit } from './buildings';
import { mulberry32 } from '../gen/rng';

export const LEVELS = [
  { name: 'Hamlet', pop: 0, reward: 0 },
  { name: 'Village', pop: 4, reward: 150 },
  { name: 'Town', pop: 12, reward: 400 },
  { name: 'City', pop: 30, reward: 900 },
  { name: 'Metropolis', pop: 60, reward: 2000 },
];

/** Blocks between a home and a shop / fun place for it to count as "nearby" (60 m). */
export const RANGE = 120;
/** Power the old town grid gives for free, day and night (enough for a few fridges). */
export const GRID_BASE = 4;
const WORK_START = 8;
const WORK_END = 18;

export interface Resident {
  id: number;
  name: string;
  /** Bed prop they sleep in. */
  bed: number;
  /** Job prop (desk, counter…) or -1. */
  job: number;
  happy: number;
  /** Mornings in a row they woke up unhappy. */
  strikes: number;
  shirt: number;
  skin: number;
  since: number;
  /** Biggest complaint, for the People list. */
  note: string;
  /** Absolute hour until which a missed request still upsets them. */
  upsetUntil: number;
}

export interface Goal {
  id: number;
  kind: string;
  text: string;
  reward: number;
  /** Absolute hour it must be done by; null = no deadline (story goals). */
  due: number | null;
  who?: number;
  story?: boolean;
}

export interface DayReport {
  day: number;
  lines: [string, number][];
  total: number;
  movedIn: string[];
  movedOut: string[];
  failed: string[];
  newGoals: string[];
  warnings: string[];
}

export interface Demand {
  homes: number;
  jobs: number;
  shops: number;
  fun: number;
  power: number;
}

export interface TownSave {
  residents: Resident[];
  goals: Goal[];
  nextResidentId: number;
  nextGoalId: number;
  levelReached: number;
  story: number;
  workEarned: number;
  lastHour: number;
  lastMoveIn: number;
  poweredHours: number;
  outageHours: number;
}

export interface TownHost {
  world: ScanWorld;
  props: PropManager;
  econ: () => Economy;
  toast(msg: string, kind?: '' | 'good' | 'bad'): void;
}

const NAMES = [
  'Mia', 'Leo', 'Ava', 'Kai', 'Zoe', 'Noah', 'Ivy', 'Eli', 'Ruby', 'Finn', 'Nora', 'Theo', 'Luna', 'Max', 'Isla', 'Omar',
  'Rosa', 'Sam', 'Lily', 'Jude', 'Maya', 'Arlo', 'Ella', 'Remy', 'Cora', 'Milo', 'Hana', 'Otis', 'Vera', 'Jay', 'Ines', 'Ezra',
  'Poppy', 'Ravi', 'Sage', 'Tess', 'Yuki', 'Zane', 'Ada', 'Ben', 'Cleo', 'Dev', 'Esme', 'Gus', 'Hugo', 'Iris', 'Juno', 'Kit',
];
const SHIRTS = [0xe45a50, 0x4c86e2, 0x86dcbc, 0xffc83d, 0x9b8cff, 0xff9f5a, 0x6fdcbf, 0xf27fb2, 0x5bc0eb, 0x8bc34a];
const SKINS = [0xf6d5b8, 0xe9b98f, 0xc98c5f, 0x9a6440, 0x6b4430, 0xf3cfa8];

const STORY: { kind: string; text: string; reward: number }[] = [
  { kind: 'setup', text: 'Move in: place your bed, fridge and computer desk (free!) inside a room', reward: 20 },
  { kind: 'work', text: 'Earn $40 working at your computer (aim at it and Use)', reward: 20 },
  { kind: 'home', text: 'Build a home for a resident: a room with a bed, a toilet and a fridge', reward: 60 },
  { kind: 'job', text: 'Give a resident a job: an office room with a computer desk, plus power (solar panel or generator)', reward: 80 },
  { kind: 'shop', text: 'Open a shop: a room with a shop counter and a shop shelf', reward: 100 },
  { kind: 'village', text: 'Grow to a Village: 4 residents', reward: 0 },
];

export class Town {
  units: Unit[] = [];
  unitOfProp = new Map<number, Unit>();
  residents: Resident[] = [];
  goals: Goal[] = [];
  parks: { x: number; z: number }[] = [];
  demand: Demand = { homes: 0, jobs: 0, shops: 0, fun: 0, power: 0 };
  made = 0;
  used = 0;
  outage = false;
  nightMade = 0;
  levelReached = 1;
  story = 0;
  workEarned = 0;
  freeBeds = 0;
  openJobs = 0;
  /** Forecast of tomorrow morning's money. */
  forecast = 0;
  onReport: (r: DayReport) => void = () => {};
  onLevel: (level: number) => void = () => {};
  /** Something visible changed (HUD / panel refresh). */
  version = 0;

  private host: TownHost;
  private nextResidentId = 1;
  private nextGoalId = 1;
  private lastHour = -1;
  private lastMoveIn = -99;
  private scannedVersion = -1;
  private dirtyT = -1;
  private poweredHours = 0;
  private outageHours = 0;
  private rng = mulberry32(12345);
  private pendingIn: string[] = [];
  private pendingOut: string[] = [];
  private pendingFailed: string[] = [];

  constructor(host: TownHost) {
    this.host = host;
  }

  reset(mode: 'city' | 'plot', seed: number, startHour: number, save?: TownSave): void {
    this.units = [];
    this.unitOfProp.clear();
    this.parks = [];
    this.rng = mulberry32(seed ^ 0x70e1);
    if (save) {
      this.residents = save.residents;
      this.goals = save.goals;
      this.nextResidentId = save.nextResidentId;
      this.nextGoalId = save.nextGoalId;
      this.levelReached = save.levelReached;
      this.story = save.story;
      this.workEarned = save.workEarned;
      this.lastHour = save.lastHour;
      this.lastMoveIn = save.lastMoveIn;
      this.poweredHours = save.poweredHours;
      this.outageHours = save.outageHours;
    } else {
      this.residents = [];
      this.goals = [];
      this.nextResidentId = 1;
      this.nextGoalId = 1;
      this.levelReached = 1;
      // the city starts with a furnished home: skip the move-in step
      this.story = mode === 'city' ? 1 : 0;
      this.workEarned = 0;
      this.lastHour = Math.floor(startHour);
      this.lastMoveIn = -99;
      this.poweredHours = 0;
      this.outageHours = 0;
      this.pushStory();
    }
    this.scannedVersion = -1;
    this.dirtyT = 0;
    this.version++;
  }

  save(): TownSave {
    return {
      residents: this.residents,
      goals: this.goals,
      nextResidentId: this.nextResidentId,
      nextGoalId: this.nextGoalId,
      levelReached: this.levelReached,
      story: this.story,
      workEarned: this.workEarned,
      lastHour: this.lastHour,
      lastMoveIn: this.lastMoveIn,
      poweredHours: this.poweredHours,
      outageHours: this.outageHours,
    };
  }

  get population(): number {
    return this.residents.length;
  }

  get level(): number {
    let l = 1;
    for (let i = 1; i < LEVELS.length; i++) if (this.population >= LEVELS[i].pop) l = i + 1;
    return l;
  }

  get avgHappy(): number {
    if (!this.residents.length) return 0;
    return this.residents.reduce((s, r) => s + r.happy, 0) / this.residents.length;
  }

  /** Blocks or props changed: re-read the buildings soon. */
  markDirty(): void {
    this.dirtyT = 0.35;
  }

  /** Called by the game when the player earns money at a desk. */
  addWork(amount: number): void {
    this.workEarned += amount;
    this.checkGoals(this.lastHour);
  }

  update(dt: number, absHours: number): void {
    if (this.dirtyT >= 0) {
      this.dirtyT -= dt;
      if (this.dirtyT < 0) this.rescan(absHours);
    } else if (this.host.props.version !== this.scannedVersion) this.dirtyT = 0.2;
    this.updatePower(absHours);
    const h = Math.floor(absHours);
    while (this.lastHour < h) {
      this.lastHour++;
      this.hourly(this.lastHour);
      if (((this.lastHour % 24) + 24) % 24 === 6) this.morning(this.lastHour);
    }
  }

  // ---------------- buildings ----------------

  rescan(absHours: number): void {
    const props = this.host.props.list;
    this.scannedVersion = this.host.props.version;
    this.units = scanUnits(this.host.world, props.values());
    classify(this.units, props);
    this.unitOfProp.clear();
    for (const u of this.units) for (const id of u.props) this.unitOfProp.set(id, u);
    this.findParks();
    this.validateResidents();
    this.assignJobs();
    this.updatePower(absHours);
    this.computeDemand();
    this.checkGoals(absHours);
    this.version++;
  }

  private findParks(): void {
    const w = this.host.world;
    this.parks = [];
    for (const p of this.host.props.list.values()) {
      if (p.type !== 'bench') continue;
      let leaves = 0;
      for (let y = p.y; y < p.y + 16 && leaves < 20; y += 1)
        for (let z = p.z - 9; z <= p.z + 9 && leaves < 20; z += 1)
          for (let x = p.x - 9; x <= p.x + 9; x += 1) {
            const b = w.getBlock(x, y, z);
            if (b === B.LEAVES || b === B.HEDGE) leaves++;
          }
      if (leaves >= 20) this.parks.push({ x: p.x, z: p.z });
    }
  }

  homeOf(r: Resident): Unit | undefined {
    return this.unitOfProp.get(r.bed);
  }

  jobOf(r: Resident): Unit | undefined {
    return r.job >= 0 ? this.unitOfProp.get(r.job) : undefined;
  }

  private bedSlots(): Map<number, number> {
    // bed prop -> free places
    const free = new Map<number, number>();
    for (const u of this.units) {
      if (u.type !== 'home' || !u.valid || u.mine) continue;
      for (const id of u.props) {
        const p = this.host.props.list.get(id);
        const d = p && PROP_BY_ID.get(p.type);
        if (d?.beds) free.set(id, d.beds);
      }
    }
    for (const r of this.residents) if (free.has(r.bed)) free.set(r.bed, free.get(r.bed)! - 1);
    return free;
  }

  private jobSlots(): Map<number, number> {
    const free = new Map<number, number>();
    for (const u of this.units) {
      if (!u.valid || u.jobs <= 0 || u.mine) continue;
      for (const id of u.props) {
        const p = this.host.props.list.get(id);
        const d = p && PROP_BY_ID.get(p.type);
        if (d?.jobs && (d.role === 'desk' || d.role === 'counter' || d.role === 'cafe' || d.role === 'arcade')) free.set(id, d.jobs);
      }
    }
    for (const r of this.residents) if (free.has(r.job)) free.set(r.job, free.get(r.job)! - 1);
    return free;
  }

  private validateResidents(): void {
    const props = this.host.props.list;
    const left: Resident[] = [];
    this.residents = this.residents.filter((r) => {
      if (!props.has(r.bed)) {
        left.push(r);
        return false;
      }
      if (r.job >= 0) {
        const ju = this.unitOfProp.get(r.job);
        if (!props.has(r.job) || !ju || !ju.valid) r.job = -1;
      }
      return true;
    });
    for (const r of left) {
      this.host.toast(`${r.name} moved out: their bed is gone`, 'bad');
      this.pendingOut.push(`${r.name} (bed removed)`);
    }
    if (left.length) this.version++;
  }

  private assignJobs(): void {
    const slots = this.jobSlots();
    // over-assigned jobs (a desk was removed from a unit…)
    for (const r of this.residents) {
      if (r.job >= 0 && (slots.get(r.job) ?? -1) < 0) {
        slots.set(r.job, (slots.get(r.job) ?? 0) + 1);
        r.job = -1;
      }
    }
    for (const r of this.residents) {
      if (r.job >= 0) continue;
      const home = this.homeOf(r);
      let best = -1;
      let bestD = 1e9;
      for (const [id, n] of slots) {
        if (n <= 0) continue;
        const u = this.unitOfProp.get(id)!;
        const d = home ? Math.hypot(u.cx - home.cx, u.cz - home.cz) : 0;
        if (d < bestD) {
          bestD = d;
          best = id;
        }
      }
      if (best >= 0) {
        r.job = best;
        slots.set(best, slots.get(best)! - 1);
      }
    }
    let open = 0;
    for (const n of slots.values()) open += Math.max(0, n);
    this.openJobs = open;
    let beds = 0;
    for (const n of this.bedSlots().values()) beds += Math.max(0, n);
    this.freeBeds = beds;
  }

  /** Nearest valid unit of some types to a home, within RANGE. */
  private near(home: Unit | undefined, types: Unit['type'][], parks = false): boolean {
    if (!home) return false;
    for (const u of this.units) {
      if (!u.valid || !types.includes(u.type)) continue;
      if (Math.hypot(u.cx - home.cx, u.cz - home.cz) <= RANGE) return true;
    }
    if (parks) for (const p of this.parks) if (Math.hypot(p.x - home.cx, p.z - home.cz) <= RANGE) return true;
    return false;
  }

  private hasShop(home: Unit | undefined): boolean {
    return this.near(home, ['shop']);
  }

  private hasFun(home: Unit | undefined): boolean {
    return this.near(home, ['cafe', 'arcade'], true);
  }

  private computeDemand(): void {
    const pop = this.population;
    const unemployed = this.residents.filter((r) => r.job < 0).length;
    const noShop = this.residents.filter((r) => !this.hasShop(this.homeOf(r))).length;
    const noFun = this.residents.filter((r) => !this.hasFun(this.homeOf(r))).length;
    const clamp = (v: number) => Math.max(0, Math.min(1, v));
    this.demand = {
      homes: clamp((this.openJobs + 2 - this.freeBeds) / 4),
      jobs: pop ? clamp((unemployed + 1 - this.openJobs) / 3) : 0.3,
      shops: pop ? clamp(noShop / Math.max(1, pop)) : 0,
      fun: pop ? clamp(noFun / Math.max(1, pop)) : 0,
      power: this.used > this.nightMade ? 1 : this.used > this.made ? 1 : 0,
    };
  }

  // ---------------- power ----------------

  private updatePower(absHours: number): void {
    const hour = ((absHours % 24) + 24) % 24;
    const sun = hour < 6 || hour > 19 ? 0 : hour < 7 ? hour - 6 : hour > 17 ? (19 - hour) / 2 : 1;
    const wind = 0.75 + 0.35 * Math.sin(absHours * 0.37) + 0.15 * Math.sin(absHours * 1.3);
    const working = hour >= WORK_START && hour < WORK_END;
    let made = GRID_BASE;
    let night = GRID_BASE;
    let used = 0;
    for (const p of this.host.props.list.values()) {
      const d = PROP_BY_ID.get(p.type)!;
      const pw = d.power ?? 0;
      // your own starter furniture runs off the old grid
      if (pw < 0 && p.owner === 'you') continue;
      if (pw > 0) {
        const k = d.role === 'solar' ? sun : d.role === 'wind' ? wind : 1;
        made += pw * k;
        night += d.role === 'solar' ? 0 : d.role === 'wind' ? pw * 0.6 : pw;
      } else if (pw < 0) {
        const workplace = d.role === 'desk' || d.role === 'counter' || d.role === 'cafe' || d.role === 'arcade';
        if (!workplace || working) used -= pw;
      }
    }
    this.made = made;
    this.used = used;
    this.nightMade = night;
    this.outage = used > made + 0.001;
  }

  /** Power needed at night (homes and servers) vs what non-solar sources make. */
  get nightShort(): boolean {
    let usedNight = 0;
    for (const p of this.host.props.list.values()) {
      const d = PROP_BY_ID.get(p.type)!;
      const workplace = d.role === 'desk' || d.role === 'counter' || d.role === 'cafe' || d.role === 'arcade';
      if ((d.power ?? 0) < 0 && !workplace && p.owner !== 'you') usedNight -= d.power!;
    }
    return usedNight > this.nightMade + 0.001;
  }

  // ---------------- time ----------------

  private hourly(h: number): void {
    if (this.outage) this.outageHours++;
    else this.poweredHours++;
    this.moveIns(h);
    this.assignJobs();
    this.updateHappiness(h);
    this.computeDemand();
    this.checkGoals(h);
    // mid-day request top-up
    const hour = ((h % 24) + 24) % 24;
    if (hour === 13 && this.story >= 3) this.makeRequests(h, 1);
    this.version++;
  }

  private moveIns(h: number): void {
    if (h - this.lastMoveIn < 2) return;
    const slots = this.bedSlots();
    const free = [...slots].filter(([, n]) => n > 0);
    if (!free.length) return;
    const unemployed = this.residents.filter((r) => r.job < 0).length;
    const pop = this.population;
    const ok = pop < 2 || (unemployed <= this.openJobs + 1 && this.avgHappy >= 45 && this.host.econ().money >= 0);
    if (!ok) return;
    if (pop >= 2 && this.rng() > 0.6) return;
    const [bed] = free[Math.floor(this.rng() * free.length)];
    const used = new Set(this.residents.map((r) => r.name));
    const pool = NAMES.filter((n) => !used.has(n));
    const name = pool.length ? pool[Math.floor(this.rng() * pool.length)] : `${NAMES[Math.floor(this.rng() * NAMES.length)]} ${this.nextResidentId}`;
    const r: Resident = {
      id: this.nextResidentId++,
      name,
      bed,
      job: -1,
      happy: 70,
      strikes: 0,
      shirt: SHIRTS[Math.floor(this.rng() * SHIRTS.length)],
      skin: SKINS[Math.floor(this.rng() * SKINS.length)],
      since: Math.floor(h / 24) + 1,
      note: '',
      upsetUntil: 0,
    };
    this.residents.push(r);
    this.lastMoveIn = h;
    this.pendingIn.push(name);
    this.assignJobs();
    this.host.toast(`🏠 ${name} moved into town!`, 'good');
    const lv = this.level;
    if (lv > this.levelReached) {
      this.levelReached = lv;
      const L = LEVELS[lv - 1];
      this.host.econ().force(L.reward);
      this.host.toast(`🎉 You're a ${L.name} now! +$${L.reward}`, 'good');
      this.onLevel(lv);
    }
  }

  /** Happiness target from home, job, shops, fun, power and debt. */
  private target(r: Resident, h: number): { t: number; note: string } {
    const home = this.homeOf(r);
    let t = 45;
    const issues: [number, string][] = [];
    if (home && home.valid) t += home.quality * 2;
    else {
      t -= 30;
      issues.push([30, home ? `Home needs: ${home.missing.join(', ')}` : 'No home']);
    }
    if (r.job >= 0) t += 20;
    else {
      t -= 10;
      issues.push([10, 'No job']);
    }
    const pop = this.population;
    if (this.hasShop(home)) t += 10;
    else if (pop >= 3) {
      t -= 10;
      issues.push([10, 'No shop nearby']);
    }
    const homeFun = home ? home.comfort >= 4 : false;
    if (this.hasFun(home)) t += 10;
    else if (homeFun) t += 4;
    else if (pop >= 3) {
      t -= 6;
      issues.push([6, 'Nothing fun nearby']);
    }
    if (this.outage) {
      t -= 15;
      issues.push([15, 'Power cut']);
    }
    if (this.host.econ().money < 0) {
      t -= 15;
      issues.push([15, 'Town is in debt']);
    }
    if (r.upsetUntil > h) {
      t -= 15;
      issues.push([15, 'Upset about a broken promise']);
    }
    issues.sort((a, b) => b[0] - a[0]);
    return { t: Math.max(0, Math.min(100, t)), note: issues[0]?.[1] ?? '' };
  }

  private updateHappiness(h: number): void {
    for (const r of this.residents) {
      const { t, note } = this.target(r, h);
      r.happy += (t - r.happy) * 0.25;
      r.note = note;
    }
  }

  private morning(h: number): void {
    const day = Math.floor(h / 24) + 1;
    const econ = this.host.econ();
    const lines: [string, number][] = [];
    const add = (label: string, v: number) => {
      if (Math.abs(v) >= 0.01) lines.push([label, Math.round(v * 100) / 100]);
    };
    // income
    let rent = 0;
    let tax = 0;
    for (const r of this.residents) {
      const home = this.homeOf(r);
      if (home && home.valid) rent += 6 + home.quality;
      if (this.jobOf(r)) tax += 6;
    }
    add(`Rent from ${this.residents.length} resident${this.residents.length === 1 ? '' : 's'}`, rent);
    add('Taxes from workers', tax);
    let shops = 0;
    let fun = 0;
    let offices = 0;
    for (const u of this.units) {
      if (!u.valid || u.mine) continue;
      if (u.type === 'office') offices += 8 * this.staffed(u);
      if (u.type === 'shop' || u.type === 'cafe' || u.type === 'arcade') {
        const customers = this.residents.filter((r) => {
          const hm = this.homeOf(r);
          return hm && Math.hypot(u.cx - hm.cx, u.cz - hm.cz) <= RANGE;
        }).length;
        const cap = Math.max(1, u.jobs) * 3;
        const v = Math.min(customers, cap) * (u.type === 'arcade' ? 2 : 3) * (this.staffed(u) > 0 ? 1 : 0.3);
        if (u.type === 'shop') shops += v;
        else fun += v;
      }
    }
    add('Shop sales', shops);
    add('Cafés & arcades', fun);
    add('Office work', offices);
    const servers = [...this.host.props.list.values()].filter((p) => p.type === 'server').length;
    const upFrac = this.poweredHours / Math.max(1, this.poweredHours + this.outageHours);
    add('Server racks', servers * 30 * upFrac);
    // costs
    const units = this.units.filter((u) => u.valid && !u.mine).length;
    const gens = [...this.host.props.list.values()].filter((p) => p.type === 'generator').length;
    add('Building upkeep', -2 * units);
    add('Town services', -1 * this.residents.length);
    add('Generator fuel', -6 * gens);
    const total = lines.reduce((s, l) => s + l[1], 0);
    econ.force(total);
    this.poweredHours = 0;
    this.outageHours = 0;

    // unhappy residents leave after two bad mornings
    const warnings: string[] = [];
    this.residents = this.residents.filter((r) => {
      if (r.happy < 30) r.strikes++;
      else r.strikes = 0;
      if (r.strikes >= 2) {
        this.pendingOut.push(`${r.name} (${r.note || 'unhappy'})`);
        this.host.toast(`${r.name} moved out: ${r.note || 'unhappy'}`, 'bad');
        return false;
      }
      if (r.strikes === 1) warnings.push(`${r.name} is unhappy (${r.note || 'unhappy'}) and will leave tomorrow unless it's fixed`);
      return true;
    });
    if (econ.money < 0) warnings.push('The town is in debt: residents are unhappy and you can only build once money is back above $0');
    if (this.nightShort) warnings.push('Not enough power at night: solar panels stop after sunset');

    const before = this.goals.length;
    if (this.story >= 3) this.makeRequests(h, 2);
    const newGoals = this.goals.slice(before).map((g) => g.text);
    const rep: DayReport = {
      day,
      lines,
      total,
      movedIn: this.pendingIn,
      movedOut: this.pendingOut,
      failed: this.pendingFailed,
      newGoals,
      warnings,
    };
    this.pendingIn = [];
    this.pendingOut = [];
    this.pendingFailed = [];
    this.assignJobs();
    this.computeDemand();
    this.version++;
    this.onReport(rep);
  }

  private staffed(u: Unit): number {
    let n = 0;
    for (const r of this.residents) if (r.job >= 0 && this.unitOfProp.get(r.job) === u) n++;
    return n;
  }

  /** Forecast for tomorrow's report (shown in the Town panel). */
  get dailyForecast(): number {
    let v = 0;
    for (const r of this.residents) {
      const home = this.homeOf(r);
      if (home && home.valid) v += 6 + home.quality;
      if (this.jobOf(r)) v += 6;
    }
    for (const u of this.units) if (u.valid && !u.mine) v -= 2;
    v -= this.residents.length;
    v -= 6 * [...this.host.props.list.values()].filter((p) => p.type === 'generator').length;
    return v;
  }

  // ---------------- goals ----------------

  private pushStory(): void {
    if (this.story >= STORY.length) return;
    if (this.goals.some((g) => g.story)) return;
    const s = STORY[this.story];
    this.goals.unshift({ id: this.nextGoalId++, kind: s.kind, text: s.text, reward: s.reward, due: null, story: true });
  }

  private makeRequests(h: number, max: number): void {
    let timed = this.goals.filter((g) => !g.story).length;
    const cands: Goal[] = [];
    const day = 24;
    const has = (kind: string, who?: number) => this.goals.some((g) => g.kind === kind && g.who === who);
    for (const r of this.residents) {
      const home = this.homeOf(r);
      if (r.job < 0 && !has('job1', r.id)) cands.push({ id: 0, kind: 'job1', who: r.id, text: `${r.name} needs a job`, reward: 50, due: h + 2 * day });
      if (!this.hasShop(home) && !has('shop1', r.id))
        cands.push({ id: 0, kind: 'shop1', who: r.id, text: `${r.name} wants a shop within 60 m of home`, reward: 90, due: h + 3 * day });
      if (!this.hasFun(home) && !has('fun1', r.id))
        cands.push({ id: 0, kind: 'fun1', who: r.id, text: `${r.name} is bored: a park (bench by trees), café or arcade nearby`, reward: 90, due: h + 3 * day });
      if (home && home.valid && home.quality < 4 && !has('comfy', r.id))
        cands.push({ id: 0, kind: 'comfy', who: r.id, text: `${r.name}'s home feels bare: add comfort (lamps, plants, sofa, windows)`, reward: 50, due: h + 2 * day });
    }
    if (this.nightShort && !has('power'))
      cands.push({ id: 0, kind: 'power', text: 'Power cuts at night! Add a generator or wind turbine', reward: 60, due: h + day });
    if (this.freeBeds === 0 && this.population >= 2 && !has('beds'))
      cands.push({ id: 0, kind: 'beds', text: 'People want to move in: have 2 free beds in homes', reward: 100, due: h + 3 * day });
    while (timed < 3 && max > 0 && cands.length) {
      const i = Math.floor(this.rng() * cands.length);
      const g = cands.splice(i, 1)[0];
      g.id = this.nextGoalId++;
      this.goals.push(g);
      timed++;
      max--;
      this.host.toast(`New request: ${g.text}`, '');
    }
  }

  private done(g: Goal): boolean {
    const r = g.who !== undefined ? this.residents.find((x) => x.id === g.who) : undefined;
    switch (g.kind) {
      case 'setup': {
        const mine = [...this.host.props.list.values()].filter((p) => p.owner === 'you');
        const has = (t: string) => mine.some((p) => p.type === t);
        const bedUnit = mine.find((p) => p.type === 'bed') && this.units.find((u) => u.mine);
        return has('bed') && has('fridge') && has('desk') && !!bedUnit && bedUnit.enclosed;
      }
      case 'work':
        return this.workEarned >= 40;
      case 'home':
        return this.units.some((u) => u.type === 'home' && u.valid && !u.mine);
      case 'job':
        return this.residents.some((x) => x.job >= 0);
      case 'shop':
        return this.units.some((u) => u.type === 'shop' && u.valid);
      case 'village':
        return this.levelReached >= 2;
      case 'job1':
        return !r || r.job >= 0;
      case 'shop1':
        return !r || this.hasShop(this.homeOf(r));
      case 'fun1':
        return !r || this.hasFun(this.homeOf(r));
      case 'comfy': {
        const hm = r && this.homeOf(r);
        return !r || (!!hm && hm.quality >= 4);
      }
      case 'power':
        return !this.nightShort;
      case 'beds':
        return this.freeBeds >= 2;
    }
    return false;
  }

  checkGoals(h: number): void {
    const econ = this.host.econ();
    const keep: Goal[] = [];
    let storyDone = false;
    for (const g of this.goals) {
      if (this.done(g)) {
        if (g.reward) econ.force(g.reward);
        this.host.toast(`✓ ${g.story ? 'Goal' : 'Request'} done${g.reward ? `: +$${g.reward}` : ''}`, 'good');
        if (g.story) {
          this.story++;
          storyDone = true;
        }
        this.version++;
        continue;
      }
      if (g.due !== null && h >= g.due) {
        this.pendingFailed.push(g.text);
        this.host.toast(`Missed: ${g.text}`, 'bad');
        const who = this.residents.filter((x) => g.who === undefined || x.id === g.who);
        for (const x of who) x.upsetUntil = h + 24;
        this.version++;
        continue;
      }
      keep.push(g);
    }
    this.goals = keep;
    if (storyDone) {
      this.pushStory();
      if (this.story >= 3 && !this.goals.some((g) => !g.story)) this.makeRequests(h, 1);
    }
  }

  /** Long-term target shown under the goals. */
  get nextLevel(): { name: string; pop: number } | null {
    const l = this.level;
    return l < LEVELS.length ? { name: LEVELS[l].name, pop: LEVELS[l].pop } : null;
  }

  /** Residents and where they should be right now (for the little people). */
  placeOf(r: Resident, absHours: number): Unit | undefined {
    const hour = ((absHours % 24) + 24) % 24;
    const job = this.jobOf(r);
    if (job && hour >= WORK_START && hour < WORK_END - 1) return job;
    return this.homeOf(r);
  }

  /** Props of the player (for the "setup" story step). */
  static isMine(p: PropInst): boolean {
    return p.owner === 'you';
  }
}
