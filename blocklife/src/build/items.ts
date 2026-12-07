// Things that can sit in a hotbar slot, plus tiers.
import { BLOCKS } from '../world/blocks';
import { KIT_BY_ID, kitTemplate } from './kits';

export type Item =
  | { kind: 'block'; id: number }
  | { kind: 'kit'; id: string }
  | { kind: 'prop'; id: string }
  | { kind: 'blueprint'; id: string }
  | { kind: 'tool'; id: 'copy' }
  | null;

export const TIER_NAMES = ['Starter', 'Home', 'Tech', 'Mega'];
export const TIER_COST = [0, 400, 1500, 5000];

export function sameItem(a: Item, b: Item): boolean {
  if (!a || !b) return a === b;
  return a.kind === b.kind && a.id === b.id;
}

export function blockItem(id: number): Item {
  return { kind: 'block', id };
}

export function kitItem(id: string): Item {
  return KIT_BY_ID.has(id) ? { kind: 'kit', id } : null;
}

export function kitPrice(id: string, mat: number): number {
  const k = KIT_BY_ID.get(id);
  return k ? kitTemplate(k, mat).price : 0;
}

export function blockTier(id: number): number {
  return BLOCKS[id]?.tier ?? 0;
}
