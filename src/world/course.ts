// Course features placed along the line: kickers (terrain stamps) and rails/boxes.
// Seeded per cell along the course, kept away from cliff zones.

import { tuning } from '../config/tuning';
import { hash2 } from '../core/rng';
import type { Cliff } from './terrain';

export interface Kicker {
  index: number;
  x: number; // centre of the ramp start
  z: number; // ramp start (uphill end); the lip is at z − length
  dxdz: number; // sideways drift of the line per meter downhill
  height: number;
  length: number;
  halfWidth: number;
}

export interface Rail {
  index: number;
  kind: 'rail' | 'box';
  x0: number;
  z0: number; // start (uphill)
  x1: number;
  z1: number; // end (downhill)
  y0: number; // top height at the start (after the low entry)
  y1: number; // top height at the end
  length: number;
}

export interface Course {
  kickersBetween(zMin: number, zMax: number): Kicker[];
  railsBetween(zMin: number, zMax: number): Rail[];
  /** Extra height from kicker ramps at (x, z). */
  kickerHeight(x: number, z: number): number;
  /** 0..1: how much to calm the terrain (no rollers) around features so landings are fair. */
  calm(z: number): number;
}

/** Height of a rail's top at t ∈ [0, 1]: a low entry ramp (rides on from the snow), then straight. */
export function railTop(r: Rail, t: number): number {
  const entry = Math.min(1, (t * r.length) / 2);
  const lift = 0.2 + 0.8 * entry;
  const ground = r.y0 - tuning.rails.height + (r.y1 - r.y0) * t;
  return ground + tuning.rails.height * lift;
}

export function createCourse(
  seed: number,
  baseHeight: (x: number, z: number) => number,
  spineX: (z: number) => number,
  cliffsBetween: (zMin: number, zMax: number) => Cliff[],
): Course {
  const k = tuning.kickers;
  const firstAt = 120;
  type Feature = { kind: 'kicker'; f: Kicker } | { kind: 'rail'; f: Rail } | null;
  const cache = new Map<number, Feature>();

  const feature = (c: number): Feature => {
    if (cache.has(c)) return cache.get(c)!;
    let out: Feature = null;
    const z = -(firstAt + c * k.spacing + 40 * hash2(c, 61, seed));
    const len = Math.max(k.length, tuning.rails.length);
    // Keep clear of cliff edges, walls and landing slopes.
    const blocked = cliffsBetween(z - len - 40, z + 120).some((cl) => z - len < cl.z0 + 110 && z > cl.z0 - cl.landEnd - 30);
    if (!blocked) {
      const r = hash2(c, 67, seed);
      const off = (hash2(c, 71, seed) - 0.5) * 8;
      const x = spineX(z) + off;
      if (r < 0.5) {
        const dxdz = (spineX(z - k.length) - spineX(z)) / k.length;
        out = { kind: 'kicker', f: { index: c, x, z, dxdz, height: k.height, length: k.length, halfWidth: k.halfWidth } };
      } else if (r < 0.85) {
        const L = tuning.rails.length;
        const z1 = z - L;
        const x1 = spineX(z1) + off;
        const rail: Rail = {
          index: c,
          kind: hash2(c, 73, seed) < 0.5 ? 'rail' : 'box',
          x0: x,
          z0: z,
          x1,
          z1,
          y0: NaN, // filled lazily (needs the terrain height, which needs calm())
          y1: NaN,
          length: Math.hypot(x1 - x, z1 - z),
        };
        out = { kind: 'rail', f: rail };
      }
    }
    cache.set(c, out);
    return out;
  };

  const cellsBetween = (zMin: number, zMax: number) => {
    const lo = Math.max(0, Math.floor((-zMax - firstAt) / k.spacing) - 1);
    const hi = Math.max(0, Math.ceil((-zMin - firstAt) / k.spacing) + 1);
    const out: number[] = [];
    for (let c = lo; c <= hi; c++) out.push(c);
    return out;
  };

  const kickersBetween = (zMin: number, zMax: number) => {
    const out: Kicker[] = [];
    for (const c of cellsBetween(zMin, zMax)) {
      const f = feature(c);
      if (f?.kind === 'kicker' && f.f.z >= zMin && f.f.z - f.f.length <= zMax) out.push(f.f);
    }
    return out;
  };

  const railsBetween = (zMin: number, zMax: number) => {
    const out: Rail[] = [];
    for (const c of cellsBetween(zMin, zMax)) {
      const f = feature(c);
      if (f?.kind !== 'rail' || f.f.z0 < zMin || f.f.z1 > zMax) continue;
      const r = f.f;
      if (Number.isNaN(r.y0)) {
        r.y0 = baseHeight(r.x0, r.z0) + tuning.rails.height;
        r.y1 = baseHeight(r.x1, r.z1) + tuning.rails.height;
      }
      out.push(r);
    }
    return out;
  };

  const kickerHeight = (x: number, z: number) => {
    const c = Math.floor((-z - firstAt) / k.spacing);
    let h = 0;
    for (const cc of [c - 1, c]) {
      if (cc < 0) continue;
      const f = feature(cc);
      if (f?.kind !== 'kicker') continue;
      const kk = f.f;
      const d = kk.z - z; // meters down the ramp
      if (d < 0 || d > kk.length) continue;
      const lateral = Math.abs(x - (kk.x + kk.dxdz * d));
      const edge = Math.min(1, Math.max(0, (kk.halfWidth + 1.5 - lateral) / 1.5));
      const u = d / kk.length;
      h += kk.height * u * u * edge * edge * (3 - 2 * edge);
    }
    return h;
  };

  const calm = (z: number) => {
    const c = Math.floor((-z - firstAt) / k.spacing);
    let v = 0;
    for (const cc of [c - 1, c, c + 1]) {
      if (cc < 0) continue;
      const f = feature(cc);
      if (!f) continue;
      const zs = f.kind === 'kicker' ? f.f.z : f.f.z0;
      // Calm from 25 m before the feature to 60 m after it.
      const d = zs - z;
      const inside = Math.min((d + 25) / 15, (85 - d) / 20);
      v = Math.max(v, Math.min(1, Math.max(0, inside)));
    }
    return v;
  };

  return { kickersBetween, railsBetween, kickerHeight, calm };
}
