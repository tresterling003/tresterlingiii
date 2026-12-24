import { describe, expect, it } from 'vitest';
import { DAY } from '../src/sim/clock';
import { EDIT_R } from '../src/sim/terrain';
import { make, body } from './helpers';

describe('shaping the land', () => {
  it('raises hills and carries trees with them', () => {
    const w = make(), t = w.entities.ofKind('tree').find((e) => e.z < -25 && e.y < 12)!;
    const y = t.y;
    w.execute({ do: 'sculpt', mode: 'raise', x: t.x, z: t.z, radius: 8, amount: 4 });
    expect(t.y).toBeGreaterThan(y + 2);
    expect(t.y).toBe(w.terrain.heightAt(t.x, t.z));
  });
  it('never moves ground under buildings or roads', () => {
    const w = make();
    for (const b of w.entities.ofKind('building')) {
      const h = w.terrain.heightAt(b.x, b.z);
      w.execute({ do: 'sculpt', mode: 'lower', x: b.x, z: b.z, radius: 12, amount: 8 });
      expect(w.terrain.heightAt(b.x, b.z)).toBe(h);
      expect(w.nav.path(20, 20, b.building!.doorX, b.building!.doorZ)).not.toBeNull();
    }
  });
  it('drowns trees when the ground sinks, and undo brings back the very same trees', () => {
    const w = make(), t = w.entities.ofKind('tree').find((e) => e.z < -25 && e.y < 5)!;
    const before = body(w).length, heights = w.terrain.heights.slice();
    w.beginStroke('Dug', t.x, t.z);
    for (let i = 0; i < 6; i++) w.execute({ do: 'sculpt', mode: 'lower', x: t.x, z: t.z, radius: 8, amount: 2 });
    w.endStroke();
    expect(w.entities.get(t.id)).toBeUndefined();
    expect(before).toBeGreaterThan(0);
    expect(w.undo()).toBe(true);
    expect(w.entities.get(t.id)).toBe(t);
    expect(w.terrain.heights).toEqual(heights);
    expect(t.y).toBe(w.terrain.heightAt(t.x, t.z));
  });
  it('refuses the rim, nonsense, and planting in water or on buildings', () => {
    const w = make();
    expect(w.execute({ do: 'sculpt', mode: 'raise', x: EDIT_R + 1, z: 0, radius: 5, amount: 1 }).ok).toBe(false);
    expect(w.execute({ do: 'sculpt', mode: 'raise', x: NaN, z: 0, radius: 5, amount: 1 }).ok).toBe(false);
    expect(w.execute({ do: 'plant', species: 'oak', x: 0, z: 84 }).ok).toBe(false);
    expect(w.execute({ do: 'plant', species: 'oak', x: 20, z: 10 }).ok).toBe(false);
    expect(w.execute({ do: 'plant', species: 'oak', x: 9, z: 31 }).ok).toBe(false);
  });
  it('grows a planted seedling over days', () => {
    const w = make();
    w.execute({ do: 'clear', x: 8, z: 12, radius: 3 });
    const r = w.execute({ do: 'plant', species: 'oak', x: 8, z: 12 }) as { id: string };
    expect(w.entities.get(r.id)!.tree!.mature).toBe(false);
    w.runUntil(w.time + 7 * DAY);
    expect(w.entities.get(r.id)!.tree!.mature).toBe(true);
  }, 60000);
});
