import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { loadWorld, saveWorld } from '../src/sim/save';
import { World } from '../src/sim/world';
import { WorldStore } from '../src/storage/store';

it('stores worlds side by side and keeps the five latest backups', async () => {
  const store = await WorldStore.open();
  expect(store.works).toBe(true);
  const w = World.create('One', 'one', 'world-1'), v = World.create('Two', 'two', 'world-2');
  await store.put(saveWorld(v));
  for (let i = 0; i < 9; i++) {
    w.execute({ do: 'rename', id: w.citizens()[0]!.id, name: `Name ${i}` });
    const s = saveWorld(w);
    s.body.savedOn = `2030-01-01T00:00:0${i}.000Z`;
    await store.put(s, true);
  }
  expect((await store.list()).map((s) => s.name).sort()).toEqual(['One', 'Two']);
  const backups = await store.backups('world-1');
  expect(backups.map((b) => b.body.savedOn.slice(17, 19))).toEqual(['07', '06', '05', '04', '03']);
  expect(loadWorld(await store.get('world-2')).world.name).toBe('Two');
});
