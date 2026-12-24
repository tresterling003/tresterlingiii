import type { Action, CaseData, Fact, Puzzle } from './types';

export interface SolveResult { solvable: boolean; plan: Action[]; blocked: { action: string; missing: Fact[] }[] }
export interface Validation { ok: boolean; problems: string[]; states: number; plan: Action[] }

const needs = (a: Action, knowledge: boolean) => knowledge && a.knows ? [...a.requires, ...a.knows] : a.requires;

/**
 * Forward search from a state to the goal, then trims the plan to actions that matter.
 * `knowledge` true = a player who only does what the clues have told them.
 */
export function solve(data: Puzzle, start: Iterable<Fact> = [], done: Iterable<string> = [], knowledge = true): SolveResult {
  const facts = new Set(start), used = new Set(done), plan: Action[] = [];
  // Steps that use something up come last, so the search never burns what another step still needs.
  const order = [...data.actions.filter(a => !a.consumes?.length), ...data.actions.filter(a => a.consumes?.length)];
  for (let progress = true; progress && !facts.has(data.goal);) {
    progress = false;
    for (const a of order) {
      if (used.has(a.id) || !needs(a, knowledge).every(f => facts.has(f))) continue;
      used.add(a.id); plan.push(a); progress = true;
      a.consumes?.forEach(f => facts.delete(f));
      a.adds.forEach(f => facts.add(f));
      if (facts.has(data.goal) || a.consumes?.length) break; // look again for harmless steps first
    }
  }
  if (!facts.has(data.goal)) {
    return {
      solvable: false, plan,
      blocked: data.actions.filter(a => !used.has(a.id))
        .map(a => ({ action: a.id, missing: needs(a, knowledge).filter(f => !facts.has(f)) })),
    };
  }
  const wanted = new Set<Fact>([data.goal]), keep: Action[] = [];
  for (const a of [...plan].reverse()) {
    if (!a.adds.some(f => wanted.has(f))) continue;
    keep.unshift(a);
    a.adds.forEach(f => wanted.delete(f));
    needs(a, knowledge).forEach(f => wanted.add(f));
  }
  return { solvable: true, plan: keep, blocked: [] };
}

/** Visits every reachable state and proves the goal can still be reached from each one. */
export function findDeadEnds(data: Puzzle, knowledge: boolean, cap = 400_000): { states: number; deadEnds: string[]; capped: boolean } {
  const acts = data.actions;
  // Facts follow from which actions have run plus consumption order, so the key holds both.
  const factIds = [...new Set(acts.flatMap(a => [...a.requires, ...(a.knows ?? []), ...a.adds, ...(a.consumes ?? [])]))];
  if (acts.length > 30 || factIds.length > 30 || acts.length + factIds.length > 52) throw new Error('Case too large for the state search');
  const shift = 2 ** acts.length;
  const bit = new Map(factIds.map((f, i) => [f, 1 << i]));
  const mask = (fs: Fact[] = []) => fs.reduce((m, f) => m | bit.get(f)!, 0);
  const c = acts.map((a, i) => ({ i, need: mask(needs(a, knowledge)), add: mask(a.adds), del: mask(a.consumes) }));
  const goal = bit.get(data.goal) ?? 0;
  type Node = { facts: number; done: number; from: Node[] };
  const root: Node = { facts: 0, done: 0, from: [] };
  const seen = new Map<number, Node>([[0, root]]);
  const queue = [root], good = new Set<Node>();
  for (let q = 0; q < queue.length; q++) {
    const n = queue[q];
    if (n.facts & goal) { good.add(n); continue; }
    for (const a of c) {
      if (n.done & (1 << a.i) || (n.facts & a.need) !== a.need) continue;
      const facts = (n.facts & ~a.del) | a.add, done = n.done | (1 << a.i), k = facts * shift + done;
      let m = seen.get(k);
      if (!m) {
        if (seen.size >= cap) return { states: seen.size, deadEnds: [], capped: true };
        m = { facts, done, from: [] }; seen.set(k, m); queue.push(m);
      }
      m.from.push(n);
    }
  }
  const back = [...good];
  while (back.length) for (const p of back.pop()!.from) if (!good.has(p)) { good.add(p); back.push(p); }
  const deadEnds = queue.filter(n => !good.has(n)).slice(0, 5)
    .map(n => acts.filter((_, i) => n.done & (1 << i)).map(a => a.id).join(' > ') || '(start)');
  return { states: seen.size, deadEnds, capped: false };
}

/** The routes a room can end by, and the shortest remaining plan for each. */
export function routes(data: Puzzle, facts: Iterable<Fact> = [], done: Iterable<string> = [], knowledge = true) {
  const ends = data.actions.filter(a => a.adds.includes(data.goal)), F = [...facts], D = [...done];
  return ends.map(end => ({ end, ...solve({ ...data, actions: data.actions.filter(a => a === end || !ends.includes(a)) }, F, D, knowledge) }));
}

/** Checks any room: every need can be met, every ending can be reached fairly, and no order of play gets stuck. */
export function validatePuzzle(data: Puzzle, deep = true): Validation {
  const problems: string[] = [], made = new Set(data.actions.flatMap(a => a.adds)), ids = new Set<string>();
  for (const a of data.actions) {
    if (ids.has(a.id)) problems.push(`Two actions are called ${a.id}`); ids.add(a.id);
    for (const f of [...a.requires, ...(a.knows ?? [])]) if (!made.has(f)) problems.push(`${a.id} needs ${f}, which nothing provides`);
  }
  const rs = routes(data);
  if (!rs.length) problems.push('No way out');
  for (const r of rs) if (!r.solvable) problems.push(`${r.end.id} cannot be reached: ` + r.blocked.map(b => `${b.action} lacks ${b.missing.join(', ')}`).join('; '));
  let states = 0;
  if (deep && !problems.length) for (const knowledge of [true, false]) {
    const r = findDeadEnds(data, knowledge); states += r.states;
    if (r.capped) problems.push('State space too large to prove safe');
    r.deadEnds.forEach(d => problems.push(`Softlock after: ${d}`));
  }
  return { ok: !problems.length, problems, states, plan: rs[0]?.plan ?? [] };
}

/** The room without its hidden ways out. It has to be complete and fair on its own. */
export const withoutSecrets = <T extends Puzzle>(data: T): T => ({ ...data, actions: data.actions.filter(a => !a.secret) });

/** Gatekeeper for every variation of Room 614, handcrafted or generated. */
export function validate(data: CaseData, deep = true): Validation {
  const problems: string[] = [];
  const spots = Object.values(data.paintings);
  if (new Set(data.order).size !== data.order.length) problems.push('A symbol appears twice in the mirror');
  for (const s of data.order) {
    if (spots.filter(x => x === s).length !== 1) problems.push(`Symbol ${s} must hang in exactly one place`);
    const n = data.numbers[s];
    if (n === undefined || !Number.isInteger(n) || n < 0 || n > 9) problems.push(`Symbol ${s} has no single digit`);
  }
  if (data.code !== data.order.map(s => data.numbers[s]).join('')) problems.push('Safe code contradicts the paintings');
  const { hour, minute } = data.time;
  if (hour < 1 || hour > 12 || minute < 0 || minute > 59) problems.push('Impossible reservation time');
  const items = Object.values(data.contents).flat();
  for (const i of ['key', 'uv', 'photo', 'message', 'keycard', 'cassette', 'photo2'] as const) {
    if (items.filter(x => x === i).length !== 1) problems.push(`Item ${i} must exist exactly once`);
  }
  const made = new Set(data.actions.flatMap(a => a.adds));
  for (const a of data.actions) for (const f of [...a.requires, ...(a.knows ?? [])]) {
    if (!made.has(f)) problems.push(`${a.id} needs ${f}, which nothing provides`);
  }
  const main = withoutSecrets(data), fair = solve(main);
  if (!fair.solvable) problems.push('Not solvable: ' + fair.blocked.map(b => `${b.action} lacks ${b.missing.join(', ')}`).join('; '));
  let states = 0;
  if (deep && !problems.length) for (const knowledge of [true, false]) {
    const r = findDeadEnds(main, knowledge);
    states += r.states;
    if (r.capped) problems.push('State space too large to prove safe');
    r.deadEnds.forEach(d => problems.push(`Softlock after: ${d}`));
  }
  if (!problems.length) for (const r of routes(data)) if (!r.solvable) problems.push(`Hidden way out ${r.end.id} cannot be reached`);
  return { ok: !problems.length, problems, states, plan: fair.plan };
}
