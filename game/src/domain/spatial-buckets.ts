import type { Point } from './movement.ts';

type Cell<T> = { x: number; z: number; items: Set<T> };

function compareIds(a: { id: number }, b: { id: number }) {
  return a.id - b.id;
}

/** Mutable broad phase; caller still checks exact distances. */
export class SpatialBuckets<T extends Point & { id: number }> {
  private readonly columns = new Map<number, Map<number, Cell<T>>>();
  private readonly membership = new Map<number, Cell<T>>();
  private readonly size: number;
  constructor(size = 2) {
    this.size = size;
  }
  rebuild(items: readonly T[]) {
    this.columns.clear();
    this.membership.clear();
    for (const item of items) this.update(item);
  }
  update(item: T) {
    const x = Math.floor(item.x / this.size);
    const z = Math.floor(item.z / this.size);
    let column = this.columns.get(x);
    let cell = column?.get(z);
    const previous = this.membership.get(item.id);
    if (previous && previous === cell) return;
    if (!column) {
      column = new Map();
      this.columns.set(x, column);
    }
    if (!cell) {
      cell = { x, z, items: new Set() };
      column.set(z, cell);
    }
    if (previous) {
      previous.items.delete(item);
      if (!previous.items.size) {
        const previousColumn = this.columns.get(previous.x)!;
        previousColumn.delete(previous.z);
        if (!previousColumn.size) this.columns.delete(previous.x);
      }
    }
    cell.items.add(item);
    this.membership.set(item.id, cell);
  }
  near(p: Point, radius: number): T[] {
    return this.nearInto(p, radius, []);
  }
  /** Replaces the contents of the caller's buffer in the same order as near(). */
  nearInto(p: Point, radius: number, result: T[]): T[] {
    let count = 0;
    const minX = Math.floor((p.x - radius) / this.size);
    const maxX = Math.floor((p.x + radius) / this.size);
    const minZ = Math.floor((p.z - radius) / this.size);
    const maxZ = Math.floor((p.z + radius) / this.size);
    for (let x = minX; x <= maxX; x++) {
      const column = this.columns.get(x);
      if (!column) continue;
      for (let z = minZ; z <= maxZ; z++) {
        const cell = column.get(z);
        if (!cell) continue;
        for (const item of cell.items) result[count++] = item;
      }
    }
    result.length = count;
    return count < 2 ? result : result.sort(compareIds);
  }
}
