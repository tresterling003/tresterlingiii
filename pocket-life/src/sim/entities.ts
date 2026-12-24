import type { Entity, EntityId } from './types';

const BUCKET = 8;
const key = (x: number, z: number) => (Math.floor(x / BUCKET) + 512) * 1024 + Math.floor(z / BUCKET) + 512;

/** All persistent things, by id and by place. Ids are never reused, even after removal. */
export class EntityStore {
  private all = new Map<EntityId, Entity>();
  private buckets = new Map<number, Set<Entity>>();
  private where = new Map<EntityId, number>();
  constructor(public nextId = 1) {}

  get size() { return this.all.size; }
  newId(kind: Entity['kind']): EntityId { return `${kind}-${this.nextId++}`; }
  get(id: EntityId | null | undefined): Entity | undefined { return id ? this.all.get(id) : undefined; }
  values(): IterableIterator<Entity> { return this.all.values(); }
  ofKind(kind: Entity['kind']): Entity[] {
    const out: Entity[] = [];
    for (const e of this.all.values()) if (e.kind === kind) out.push(e);
    return out;
  }
  add(e: Entity): Entity {
    if (this.all.has(e.id)) throw new Error(`Duplicate entity id ${e.id}`);
    this.all.set(e.id, e);
    this.index(e);
    return e;
  }
  remove(id: EntityId): Entity | undefined {
    const e = this.all.get(id);
    if (!e) return undefined;
    this.all.delete(id);
    this.buckets.get(this.where.get(id)!)?.delete(e);
    this.where.delete(id);
    return e;
  }
  /** Call after changing x or z. */
  index(e: Entity): void {
    const k = key(e.x, e.z), old = this.where.get(e.id);
    if (old === k) return;
    if (old !== undefined) this.buckets.get(old)?.delete(e);
    let b = this.buckets.get(k);
    if (!b) this.buckets.set(k, (b = new Set()));
    b.add(e);
    this.where.set(e.id, k);
  }
  near(x: number, z: number, r: number): Entity[] {
    const out: Entity[] = [];
    for (let bx = Math.floor((x - r) / BUCKET); bx <= Math.floor((x + r) / BUCKET); bx++)
      for (let bz = Math.floor((z - r) / BUCKET); bz <= Math.floor((z + r) / BUCKET); bz++)
        for (const e of this.buckets.get((bx + 512) * 1024 + bz + 512) ?? [])
          if ((e.x - x) ** 2 + (e.z - z) ** 2 <= r * r) out.push(e);
    return out;
  }
}
