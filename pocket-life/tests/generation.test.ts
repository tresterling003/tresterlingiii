import { describe, expect, it } from 'vitest';
import { checkWorld } from '../src/sim/save';
import { make, body } from './helpers';

describe('generation', () => {
  it('gives the same island for the same seed and a different one otherwise', () => {
    expect(body(make('a'))).toBe(body(make('a')));
    expect(body(make('a'))).not.toBe(body(make('b')));
  });
  it('is healthy, with every home, workplace and place reachable, for many seeds', () => {
    for (let s = 0; s < 25; s++) {
      const w = make(`seed ${s}`);
      expect(checkWorld(w)).toEqual([]);
      expect(w.citizens()).toHaveLength(13);
      const open = w.nav.reachableFrom(20, 20);
      for (const b of w.entities.ofKind('building')) expect(open[w.nav.cell(b.building!.doorX, b.building!.doorZ)], `${b.name} ${s}`).toBe(1);
      for (const p of w.entities.ofKind('place')) {
        expect(p.place!.spots.length, `${p.name} ${s}`).toBeGreaterThanOrEqual(9);
        for (let i = 0; i < p.place!.spots.length; i += 3) expect(open[w.nav.cell(p.place!.spots[i]!, p.place!.spots[i + 1]!)], `${p.name} ${s}`).toBe(1);
      }
      expect(w.entities.ofKind('tree').length).toBeGreaterThan(150);
    }
  }, 60000);
});
