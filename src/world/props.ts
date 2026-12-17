// Seeded tree and rock placement per terrain tile, plus a spatial hash of colliders.

import { tuning } from '../config/tuning';
import { createRng, hash2 } from '../core/rng';
import type { TerrainSampler } from './terrain';

export interface Prop {
  kind: 'tree' | 'rock';
  x: number;
  y: number;
  z: number;
  scale: number;
  rot: number;
  radius: number;
}

/** Deterministic props for one tile (same seed + tile = same props). */
export function generateTileProps(ix: number, iz: number, terrain: TerrainSampler, seed: number): Prop[] {
  const size = tuning.world.chunkSize;
  const p = tuning.props;
  const rng = createRng(Math.floor(hash2(ix, iz, seed + 99) * 2 ** 31));
  const out: Prop[] = [];
  const place = (kind: Prop['kind'], tries: number) => {
    for (let i = 0; i < tries; i++) {
      const x = (ix + rng()) * size;
      const z = (iz + rng()) * size;
      const r1 = rng();
      const r2 = rng();
      const r3 = rng();
      if (z > -30) continue; // keep the start area open
      const dx = Math.abs(x - terrain.spineX(z));
      if (dx < p.clearLineHalfWidth) continue;
      // Denser away from the line: acceptance grows with distance.
      const accept = Math.min(1, (dx - p.clearLineHalfWidth) / (tuning.world.valleyHalfWidth * 0.8));
      if (r1 > accept * (kind === 'rock' ? 0.8 : 1)) continue;
      const n = terrain.normal(x, z);
      if (kind === 'tree' && n.y < 0.72) continue; // no trees on cliffs
      const scale = kind === 'tree' ? 0.75 + r2 * 0.7 : 0.6 + r2 * 1.1;
      out.push({
        kind,
        x,
        y: terrain.height(x, z),
        z,
        scale,
        rot: r3 * Math.PI * 2,
        radius: (kind === 'tree' ? p.treeRadius : p.rockRadius) * scale,
      });
    }
  };
  place('tree', p.treesPerChunk * 2);
  place('rock', p.rocksPerChunk * 2);

  // Big boulders along cliff walls so the steep faces read as rock, not stretched snow.
  for (const c of terrain.cliffsBetween(iz * size, (iz + 1) * size)) {
    const zFace = c.z0 - c.wallEnd * 0.5;
    if (zFace < iz * size || zFace >= (iz + 1) * size) continue;
    for (let x = ix * size; x < (ix + 1) * size; x += 5) {
      const jitter = rng();
      const z = zFace + (rng() - 0.5) * c.wallEnd;
      const scale = 2.2 + jitter * 2.5;
      // Sit the boulder lower on the face so the edge stays clean to ride off.
      out.push({ kind: 'rock', x: x + rng() * 3, y: terrain.height(x, z) - scale * 0.6, z, scale, rot: rng() * 6.28, radius: 0 });
    }
  }
  return out;
}

/** Spatial hash for circular colliders in the XZ plane. */
export class ColliderHash {
  private cells = new Map<string, Prop[]>();
  constructor(private readonly cell = 8) {}

  private key(cx: number, cz: number) {
    return `${cx},${cz}`;
  }

  add(prop: Prop): void {
    const k = this.key(Math.floor(prop.x / this.cell), Math.floor(prop.z / this.cell));
    let list = this.cells.get(k);
    if (!list) this.cells.set(k, (list = []));
    list.push(prop);
  }

  remove(prop: Prop): void {
    const k = this.key(Math.floor(prop.x / this.cell), Math.floor(prop.z / this.cell));
    const list = this.cells.get(k);
    if (!list) return;
    const i = list.indexOf(prop);
    if (i >= 0) list.splice(i, 1);
    if (list.length === 0) this.cells.delete(k);
  }

  /** First prop whose collider overlaps a circle at (x, z), only if the point is below its top. */
  hit(x: number, y: number, z: number, radius: number): Prop | null {
    const cx = Math.floor(x / this.cell);
    const cz = Math.floor(z / this.cell);
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const list = this.cells.get(this.key(cx + i, cz + j));
        if (!list) continue;
        for (const p of list) {
          const top = p.y + (p.kind === 'tree' ? 7 * p.scale : 1.6 * p.scale);
          if (y > top) continue;
          const d = Math.hypot(p.x - x, p.z - z);
          if (d < p.radius + radius) return p;
        }
      }
    }
    return null;
  }

  /** Nearest distance from (x, z) to any collider surface within range (for near-miss/autopilot). */
  nearest(x: number, z: number, range: number): number {
    let best = range;
    const reach = Math.ceil(range / this.cell);
    const cx = Math.floor(x / this.cell);
    const cz = Math.floor(z / this.cell);
    for (let i = -reach; i <= reach; i++) {
      for (let j = -reach; j <= reach; j++) {
        const list = this.cells.get(this.key(cx + i, cz + j));
        if (!list) continue;
        for (const p of list) best = Math.min(best, Math.hypot(p.x - x, p.z - z) - p.radius);
      }
    }
    return best;
  }
}
