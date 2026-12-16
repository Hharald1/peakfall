// Deterministic mountain: a pure height function around a winding course spine.
// Units: meters. +Y up. The course runs downhill toward −Z.

import { tuning, type Surface } from '../config/tuning';
import { fbm, hash2, valueNoise } from '../core/rng';

const TAU = Math.PI * 2;

export interface TerrainSampler {
  height(x: number, z: number): number;
  normal(x: number, z: number, out?: Vec3Like): Vec3Like;
  surface(x: number, z: number): Surface;
  spineX(z: number): number;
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
  const spineX = (z: number) => {
    // Straight start: fade the winding in over the first 150 m.
    const fade = Math.min(1, Math.max(0, -z / 150));
    return (rawSpine(z) - rawSpine(0)) * fade * fade;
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

  const height = (x: number, z: number) => {
    const base = z * Math.tan((w.slopeDeg * Math.PI) / 180);
    const dx = x - spineX(z);
    const half = w.valleyHalfWidth;
    const t = Math.max(0, Math.abs(dx) - half * 0.35) / half;
    const wall = w.wallHeight * (1 - 1 / (1 + t * t * w.wallSteepness)) + 0.0035 * dx * dx * 0.2;
    const rollAmp = w.rollAmplitude * (0.55 + 0.45 * valueNoise(0.5, z / 260, seed + 3));
    const rolls = rollAmp * Math.sin((TAU * z) / w.rollWavelength + ph.roll);
    const sideFade = 1 / (1 + t * t * 4); // rollers fade out on the walls
    const bumps = w.bumpAmplitude * fbm(x / 14, z / 14, seed + 11, 3);
    const ridges = t > 0.3 ? 9 * fbm(x / 60, z / 60, seed + 5, 2) * Math.min(1, t - 0.3) : 0;
    return base + wall + rolls + rollers(z) * sideFade + bumps + ridges;
  };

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
    const dx = Math.abs(x - spineX(z));
    const offPiste = Math.max(0, dx - w.valleyHalfWidth * 0.7) / w.valleyHalfWidth;
    const v = valueNoise(x / 90, z / 150, seed + 7) + offPiste * 1.2;
    if (v > 0.38) return 'powder';
    if (v < -0.5) return 'ice';
    return 'groomed';
  };

  return { height, normal, surface, spineX };
}
