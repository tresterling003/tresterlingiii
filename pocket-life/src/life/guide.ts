import { CHAPTERS, chapterNow, favourHave, favourReady, favourText, favourWhere, howNear, inPerson, taskInfo, whereTo, type Favour, type Goal } from '../sim/quests';
import type { World } from '../sim/world';

/** Something you can follow: a goal, a favour or one of today's tasks. */
export interface Tracked { key: string; kind: 'goal' | 'favour' | 'daily'; title: string; how: string; have: number; need: number; tool?: string; pick?: string; aim?: Goal['aim']; favour?: Favour }

export function favourEntry(w: World, f: Favour): Tracked {
  const ready = favourReady(w, f), how = f.kind === 'trees' ? 'Plant within 20 metres of the door.' : f.kind === 'animal' ? 'Tap the ground within 20 metres of the door.' : ready ? 'Walk up and talk to them.' : f.kind === 'fetch' ? 'The grocer is open 8 am to 8 pm.' : f.kind === 'parcel' ? 'It is in your bag.' : 'It glints when you are close.';
  return { key: f.id, kind: 'favour', title: favourText(w, f), how, have: Math.min(f.need ?? 1, favourHave(w, f)), need: f.need ?? 1, tool: f.kind === 'trees' ? 'plant' : f.kind === 'animal' ? 'animal' : undefined, favour: f };
}
/** Down on the island, skip ahead to the first chapter with something to do in person. */
export const chapterFor = (w: World, living: boolean) => (living ? CHAPTERS.find((c) => c.goals.some((g) => !g.tool && g.id !== 'arrive' && !w.quests.done.includes(g.id))) : undefined) ?? chapterNow(w);
export function entries(w: World, living = false): Tracked[] {
  const q = w.quests, c = chapterFor(w, living);
  return [
    ...q.favours.filter((f) => f.taken).map((f) => favourEntry(w, f)),
    ...(c?.goals ?? []).filter((g) => !q.done.includes(g.id)).map((g): Tracked => ({ key: g.id, kind: 'goal', title: g.text, how: g.how, have: Math.min(g.need, g.have(w)), need: g.need, tool: g.tool, pick: g.pick, aim: g.aim })),
    ...q.daily.tasks.filter((t) => !t.done).map((t): Tracked => ({ key: `daily-${t.key}`, kind: 'daily', title: taskInfo(t.key).text(t.need), how: 'One of today’s tasks.', have: Math.min(t.need, Math.floor((q.counts[t.key] ?? 0) - t.base)), need: t.need, tool: taskInfo(t.key).tool, aim: taskInfo(t.key).aim })),
  ];
}
/** What to point you at: your choice if it is still open, otherwise the next sensible thing. */
export function current(w: World, chosen: string | null, living: boolean): Tracked | null {
  const all = entries(w, living), mine = all.find((e) => e.key === chosen);
  const fits = (e: Tracked) => (living ? !e.tool && !(e.key === 'arrive') : !!e.tool || e.key === 'arrive');
  return mine ?? all.find(fits) ?? all[0] ?? null;
}
/** Where it is, and for hidden things only how far. */
export function place(w: World, t: Tracked): { at: { x: number; z: number; id?: string } | null; near: number | null } {
  if (t.favour) return { at: favourWhere(w, t.favour), near: t.favour.kind === 'lost' && !t.favour.found ? howNear(w, 'lost') : null };
  if (t.aim === 'shell') return { at: null, near: howNear(w, 'shell') };
  return { at: whereTo(w, t.aim), near: null };
}
export { inPerson };
