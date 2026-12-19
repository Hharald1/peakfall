// Deterministic mountain: a pure height function around a winding course spine.
// Units: meters. +Y up. The course runs downhill toward −Z.

import { tuning, type Surface } from '../config/tuning';
import { fbm, hash2, valueNoise } from '../core/rng';
import { createCourse, type Kicker, type Rail } from './course';

const TAU = Math.PI * 2;

/** A cliff band across the course. Distances d are measured downhill from the edge (z0 − z). */
export interface Cliff {
  index: number;
  z0: number; // z of the edge
  drop: number; // total drop (wall + landing slope), m
  wallEnd: number; // d where the wall ends
  landEnd: number; // d where the steep powder landing slope ends
  runEnd: number; // d where the flatter run-out ends
}

export interface TerrainSampler {
  height(x: number, z: number): number;
  /** Cliffs whose profile touches the z range [zMin, zMax]. */
  cliffsBetween(zMin: number, zMax: number): Cliff[];
  normal(x: number, z: number, out?: Vec3Like): Vec3Like;
  surface(x: number, z: number): Surface;
  /** The kind of snow at a spot, ignoring how steep it is (no rock). */
  snowType?(x: number, z: number): Exclude<Surface, 'rock'>;
  spineX(z: number): number;
  kickersBetween(zMin: number, zMax: number): Kicker[];
  railsBetween(zMin: number, zMax: number): Rail[];
}

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

/** Seeded phases so the same seed always gives the same mountain. */
function phases(seed: number) {
  return {
    a: hash2(1, 2, seed) * TAU,
    b: hash2(3, 4, seed) * TAU,
    roll: hash2(5, 6, seed) * TAU,
  };
}

export function createTerrain(seed: number = tuning.world.seed): TerrainSampler {
  const ph = phases(seed);
  const w = tuning.world;

  const rawSpine = (z: number) =>
    w.spineAmplitude * Math.sin((TAU * z) / w.spineWavelength + ph.a) +
    0.35 * w.spineAmplitude * Math.sin((TAU * z) / (w.spineWavelength * 0.43) + ph.b);
  const windingSpine = (z: number) => {
    // Straight start: fade the winding in over the first 150 m.
    const fade = Math.min(1, Math.max(0, -z / 150));
    return (rawSpine(z) - rawSpine(0)) * fade * fade;
  };
  // Through cliff zones the line runs straight, so exits face down the mountain.
  const spineX = (z: number) => {
    let x = windingSpine(z);
    for (const cl of cliffsBetween(z - 200, z + 800)) {
      const w = smoothstep(cl.z0 + 150, cl.z0 + 60, z) * (1 - smoothstep(cl.z0 - cl.runEnd, cl.z0 - cl.runEnd - 300, z));
      if (w > 0) x += (windingSpine(cl.z0) - x) * w;
    }
    return x;
  };

  /** Rollers: smooth crests across the course that throw the rider into the air. */
  const rollers = (z: number) => {
    const spacing = 110;
    const cell = Math.floor(-z / spacing);
    let sum = 0;
    for (let c = cell - 1; c <= cell + 1; c++) {
      if (c < 1) continue; // keep the start calm
      const r = hash2(c, 17, seed);
      if (r < 0.25) continue; // some cells have no roller
      const z0 = -(c + 0.2 + 0.6 * hash2(c, 23, seed)) * spacing;
      const height = 1.3 + 1.7 * hash2(c, 29, seed);
      const width = 6.5 + 4 * hash2(c, 31, seed);
      const d = (z - z0) / width;
      sum += height * Math.exp(-d * d);
    }
    return sum;
  };

  const cf = tuning.cliffs;
  const cliffCache = new Map<number, Cliff>();
  const cliff = (c: number): Cliff => {
    let cl = cliffCache.get(c);
    if (!cl) {
      const jitter = (hash2(c, 41, seed) - 0.5) * 0.4 * cf.spacing;
      const z0 = -(cf.firstAt + c * cf.spacing + (c > 0 ? jitter : 0));
      // The first cliff is a friendly one.
      const drop = c === 0 ? cf.minDrop + 10 : cf.minDrop + (cf.maxDrop - cf.minDrop) * hash2(c, 43, seed);
      const wallEnd = cf.wallLength;
      const landEnd = wallEnd + cf.landingSlopeFactor * drop;
      cl = { index: c, z0, drop, wallEnd, landEnd, runEnd: landEnd + cf.runoutFactor * drop };
      cliffCache.set(c, cl);
    }
    return cl;
  };
  const cliffsBetween = (zMin: number, zMax: number): Cliff[] => {
    const out: Cliff[] = [];
    const first = Math.max(0, Math.floor((-zMax - cf.firstAt) / cf.spacing) - 2);
    const last = Math.max(0, Math.ceil((-zMin - cf.firstAt) / cf.spacing) + 1);
    for (let c = first; c <= last; c++) {
      const cl = cliff(c);
      // Profile spans z from z0 + 12 (lip) down to z0 − runEnd.
      if (cl.z0 + 12 >= zMin && cl.z0 - cl.runEnd <= zMax) out.push(cl);
    }
    return out;
  };
  const smoothstep = (a: number, b: number, v: number) => {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  // Each passed cliff leaves the mountain lower by its net drop: keep prefix sums.
  const netDrop = (cl: Cliff) => -cl.drop + cf.runoutFlatten * (cl.runEnd - cl.landEnd);
  const prefix: number[] = [0];
  const netBefore = (c: number) => {
    while (prefix.length <= c) prefix.push(prefix[prefix.length - 1] + netDrop(cliff(prefix.length - 1)));
    return prefix[c];
  };
  /** Height offset from cliffs at z, plus how canyon-like (0..1) and powdery the spot is. */
  const cliffProfile = (z: number) => {
    const near = Math.max(0, Math.floor((-z - cf.firstAt) / cf.spacing) + 2);
    const lo = Math.max(0, near - 4);
    let offset = netBefore(lo);
    let canyon = 0;
    let flat = 0; // 0..1 on the flatter run-out below a cliff
    let landing = false;
    for (let c = lo; c <= near; c++) {
      const cl = cliff(c);
      const d = cl.z0 - z;
      if (d < -12) continue; // not reached yet
      if (d > cl.runEnd) {
        offset += netDrop(cl);
        continue;
      }
      const lip = 1.2 * Math.exp(-(((d + 5) / 4) ** 2));
      const wall = -cf.wallShare * cl.drop * smoothstep(0, cl.wallEnd, d);
      // Mostly linear (a steady ~35–40° powder slope) with softened ends.
      const lu = Math.min(1, Math.max(0, (d - cl.wallEnd) / (cl.landEnd - cl.wallEnd)));
      const land = -(1 - cf.wallShare) * cl.drop * (0.7 * lu + 0.3 * smoothstep(0, 1, lu));
      const run = cf.runoutFlatten * Math.min(Math.max(0, d - cl.landEnd), cl.runEnd - cl.landEnd);
      offset += lip + wall + land + run;
      canyon = Math.max(canyon, smoothstep(cl.wallEnd, cl.landEnd, d) * (1 - smoothstep(cl.landEnd, cl.runEnd, d)));
      flat = Math.max(flat, smoothstep(cl.landEnd - 20, cl.landEnd + 20, d) * (1 - smoothstep(cl.runEnd - 40, cl.runEnd, d)));
      if (d > cl.wallEnd * 0.6 && d < cl.landEnd + (cl.runEnd - cl.landEnd) * 0.3) landing = true;
    }
    return { offset, canyon, flat, landing };
  };

  // Created before baseHeight is called; it only needs baseHeight lazily (rail heights).
  const course = createCourse(seed, (x, z) => baseHeight(x, z), (z) => spineX(z), (a, b) => cliffsBetween(a, b));
  const baseHeight = (x: number, z: number): number => {
    const base = z * Math.tan((w.slopeDeg * Math.PI) / 180);
    const dx = x - spineX(z);
    const prof = cliffProfile(z);
    const half = w.valleyHalfWidth * (1 + (tuning.cliffs.canyonNarrowing - 1) * prof.canyon);
    const t = Math.max(0, Math.abs(dx) - half * 0.35) / half;
    const wall = w.wallHeight * (1 - 1 / (1 + t * t * w.wallSteepness)) + 0.0035 * dx * dx * 0.2;
    const rollAmp = w.rollAmplitude * (0.55 + 0.45 * valueNoise(0.5, z / 260, seed + 3));
    const rolls = rollAmp * Math.sin((TAU * z) / w.rollWavelength + ph.roll);
    const sideFade = 1 / (1 + t * t * 4); // rollers fade out on the walls
    // Calmer bumps on landing slopes, and on the run-out, where the ground is too flat to
    // carry big rolls (they'd turn into uphills you can get stuck in).
    const flatFade = (1 - prof.canyon * 0.8) * (1 - prof.flat * 0.65);
    const bumps = w.bumpAmplitude * fbm(x / 14, z / 14, seed + 11, 3);
    const ridges = t > 0.3 ? 9 * fbm(x / 60, z / 60, seed + 5, 2) * Math.min(1, t - 0.3) : 0;
    const calm = 1 - course.calm(z);
    return base + prof.offset + wall + (rolls * (0.4 + 0.6 * calm) + rollers(z) * sideFade * calm + bumps * (0.5 + 0.5 * calm)) * flatFade + ridges;
  };

  const height = (x: number, z: number) => baseHeight(x, z) + course.kickerHeight(x, z);

  const normal = (x: number, z: number, out: Vec3Like = { x: 0, y: 1, z: 0 }) => {
    const e = 0.5;
    const hx = height(x + e, z) - height(x - e, z);
    const hz = height(x, z + e) - height(x, z - e);
    // n = normalize(-dh/dx, 1, -dh/dz) with central differences (2e)
    const nx = -hx / (2 * e);
    const nz = -hz / (2 * e);
    const len = Math.hypot(nx, 1, nz);
    out.x = nx / len;
    out.y = 1 / len;
    out.z = nz / len;
    return out;
  };

  const surface = (x: number, z: number): Surface => {
    const n = normal(x, z);
    if (n.y < Math.cos((48 * Math.PI) / 180)) return 'rock';
    return snowType(x, z);
  };
  const snowType = (x: number, z: number): Exclude<Surface, 'rock'> => {
    const dx = Math.abs(x - spineX(z));
    if (cliffProfile(z).landing && dx < w.valleyHalfWidth) return 'powder'; // soft landings
    const offPiste = Math.max(0, dx - w.valleyHalfWidth * 0.7) / w.valleyHalfWidth;
    const v = valueNoise(x / 90, z / 150, seed + 7) + offPiste * 1.2;
    if (v > 0.38) return 'powder';
    if (v < -0.5) return 'ice';
    return 'groomed';
  };

  return { height, normal, surface, snowType, spineX, cliffsBetween, kickersBetween: course.kickersBetween, railsBetween: course.railsBetween };
}

/**
 * Height of the drawn terrain mesh at (x, z): the height function sampled on the tile
 * grid and joined by flat triangles, exactly like the tiles in chunks.ts. Things that
 * must sit on the visible snow (the board's track) use this instead of height().
 */
export function meshHeight(terrain: TerrainSampler, x: number, z: number): number {
  const cell = tuning.world.chunkSize / tuning.world.chunkSegments;
  const x0 = Math.floor(x / cell) * cell;
  const z0 = Math.floor(z / cell) * cell;
  const u = (x - x0) / cell;
  const v = (z - z0) / cell;
  // Each grid square is split along the diagonal from (x0, z1) to (x1, z0).
  const hb = terrain.height(x0, z0 + cell);
  const hd = terrain.height(x0 + cell, z0);
  if (u + v <= 1) {
    const ha = terrain.height(x0, z0);
    return ha + u * (hd - ha) + v * (hb - ha);
  }
  const hc = terrain.height(x0 + cell, z0 + cell);
  return hc + (1 - u) * (hb - hc) + (1 - v) * (hd - hc);
}
