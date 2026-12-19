// The courses ("banor"): each one is its own mountain – a seed plus a handful of tuning
// changes (slope, winding, cliffs, forest, time of day) – with a finish line and three
// star goals. Progress (stars, best scores) is saved on the device.

import { applyTuning, tuning } from '../config/tuning';
import { save } from '../core/save';
import type { TerrainSampler } from './terrain';

type Patch = { [group: string]: { [key: string]: number } };

export interface Level {
  id: string;
  name: string;
  blurb: string;
  /** Distance to the finish line, m (Infinity = endless free ride). */
  length: number;
  /** Score needed for the second and third star (the first star is reaching the finish). */
  stars: [number, number];
  patch: Patch;
  /** Ride School: tips on screen teach the controls one at a time (see ui/tutorial.ts). */
  tutorial?: boolean;
}

export const LEVELS: Level[] = [
  {
    id: 'ride-school',
    name: 'Ride School',
    blurb: 'Learn the moves, one at a time.',
    length: 1900,
    stars: [3000, 8000],
    tutorial: true,
    patch: {
      world: { seed: 101, slopeDeg: 18, spineAmplitude: 40, spineWavelength: 700, valleyHalfWidth: 64, rollAmplitude: 2.2, bumpAmplitude: 0.8 },
      cliffs: { firstAt: 1350, spacing: 2000, minDrop: 40, maxDrop: 46 },
      props: { treesPerChunk: 8, rocksPerChunk: 2, clearLineHalfWidth: 24 },
      kickers: { spacing: 70, height: 2.5 },
      sky: { startTime: 0.25, dayLength: 0 },
      fx: { snowfall: 0 },
    },
  },
  {
    id: 'first-tracks',
    name: 'First Tracks',
    blurb: 'A gentle morning run. One small cliff.',
    length: 900,
    stars: [2500, 7000],
    patch: {
      world: { seed: 1337, slopeDeg: 19, spineAmplitude: 60, rollAmplitude: 2.6 },
      cliffs: { firstAt: 520, spacing: 900, minDrop: 36, maxDrop: 50 },
      props: { treesPerChunk: 16 },
      sky: { startTime: 0.08, dayLength: 600 },
      fx: { snowfall: 0.4 },
    },
  },
  {
    id: 'pine-ridge',
    name: 'Pine Ridge',
    blurb: 'Winding lines through deep forest.',
    length: 1400,
    stars: [5000, 12000],
    patch: {
      world: { seed: 2024, slopeDeg: 21, spineAmplitude: 120, spineWavelength: 420, valleyHalfWidth: 48 },
      cliffs: { firstAt: 620, spacing: 700, minDrop: 40, maxDrop: 70 },
      props: { treesPerChunk: 38, clearLineHalfWidth: 13 },
      kickers: { spacing: 90 },
      sky: { startTime: 0.2, dayLength: 900 },
      fx: { snowfall: 0.2 },
    },
  },
  {
    id: 'golden-canyon',
    name: 'Golden Canyon',
    blurb: 'Cliff after cliff in the evening light.',
    length: 1900,
    stars: [9000, 20000],
    patch: {
      world: { seed: 77, slopeDeg: 22, spineAmplitude: 70, wallHeight: 82, valleyHalfWidth: 54 },
      cliffs: { firstAt: 240, spacing: 520, minDrop: 55, maxDrop: 90, canyonNarrowing: 0.45 },
      props: { treesPerChunk: 18, rocksPerChunk: 16 },
      sky: { startTime: 0.42, dayLength: 700 },
      fx: { snowfall: 0 },
    },
  },
  {
    id: 'dusk-drop',
    name: 'Dusk Drop',
    blurb: 'Steep and fast as the sun goes down.',
    length: 2300,
    stars: [12000, 26000],
    patch: {
      world: { seed: 4242, slopeDeg: 25, spineAmplitude: 100, spineWavelength: 600, rollAmplitude: 4, bumpAmplitude: 1.4 },
      cliffs: { firstAt: 420, spacing: 600, minDrop: 60, maxDrop: 100 },
      props: { treesPerChunk: 26 },
      kickers: { spacing: 100, height: 2.7 },
      sky: { startTime: 0.55, dayLength: 520 },
      fx: { snowfall: 0.5 },
    },
  },
  {
    id: 'moonlight-peak',
    name: 'Moonlight Peak',
    blurb: 'A long night run under the stars.',
    length: 3000,
    stars: [16000, 36000],
    patch: {
      world: { seed: 9001, slopeDeg: 23, spineAmplitude: 130, spineWavelength: 480, wallHeight: 90, rollAmplitude: 3.8 },
      cliffs: { firstAt: 300, spacing: 680, minDrop: 70, maxDrop: 120, canyonNarrowing: 0.4 },
      props: { treesPerChunk: 32, rocksPerChunk: 12 },
      kickers: { spacing: 95 },
      sky: { startTime: 0.78, dayLength: 0 },
      fx: { snowfall: 1 },
    },
  },
  {
    id: 'kicker-park',
    name: 'Kicker Park',
    blurb: 'Jump after jump in the midday sun.',
    length: 1700,
    stars: [14000, 30000],
    patch: {
      world: { seed: 5150, slopeDeg: 20, spineAmplitude: 50, spineWavelength: 640, valleyHalfWidth: 62, rollAmplitude: 4.4, rollWavelength: 80 },
      cliffs: { firstAt: 1100, spacing: 900, minDrop: 40, maxDrop: 60 },
      props: { treesPerChunk: 12, rocksPerChunk: 4, clearLineHalfWidth: 20 },
      kickers: { spacing: 55, height: 2.6 },
      sky: { startTime: 0.3, dayLength: 900 },
      fx: { snowfall: 0 },
    },
  },
  {
    id: 'thunder-bowl',
    name: 'Thunder Bowl',
    blurb: 'Big rolling waves in a snowstorm.',
    length: 2600,
    stars: [18000, 40000],
    patch: {
      world: { seed: 31337, slopeDeg: 24, spineAmplitude: 150, spineWavelength: 560, valleyHalfWidth: 60, rollAmplitude: 5, rollWavelength: 120, bumpAmplitude: 1.5 },
      cliffs: { firstAt: 700, spacing: 640, minDrop: 60, maxDrop: 110 },
      props: { treesPerChunk: 22, rocksPerChunk: 14 },
      kickers: { spacing: 110, height: 2.8 },
      sky: { startTime: 0.14, dayLength: 800 },
      fx: { snowfall: 1 },
    },
  },
  {
    id: 'needle-gorge',
    name: 'Needle Gorge',
    blurb: 'Thread the wingsuit through a narrow canyon.',
    length: 3200,
    stars: [24000, 52000],
    patch: {
      world: { seed: 808, slopeDeg: 23, spineAmplitude: 110, spineWavelength: 500, wallHeight: 105, valleyHalfWidth: 46 },
      cliffs: { firstAt: 260, spacing: 600, minDrop: 80, maxDrop: 125, canyonNarrowing: 0.34 },
      props: { treesPerChunk: 20, rocksPerChunk: 18 },
      sky: { startTime: 0.47, dayLength: 600 },
      fx: { snowfall: 0.1 },
    },
  },
  {
    id: 'peakfall',
    name: 'Peakfall',
    blurb: 'The whole mountain, top to bottom.',
    length: 4200,
    stars: [32000, 70000],
    patch: {
      world: { seed: 12021, slopeDeg: 26, spineAmplitude: 140, spineWavelength: 540, wallHeight: 95, rollAmplitude: 4.2, bumpAmplitude: 1.4 },
      cliffs: { firstAt: 340, spacing: 660, minDrop: 80, maxDrop: 135, canyonNarrowing: 0.4 },
      props: { treesPerChunk: 30, rocksPerChunk: 14 },
      kickers: { spacing: 85, height: 2.8 },
      sky: { startTime: 0.02, dayLength: 330 },
      fx: { snowfall: 0.6 },
    },
  },
];

/** Endless mountain with the default settings (also what the smoke test rides). */
export const FREE_RIDE: Level = {
  id: 'free-ride',
  name: 'Free Ride',
  blurb: 'No finish line. The day never ends.',
  length: Infinity,
  stars: [0, 0],
  patch: {},
};

let base: string | null = null;

/** Put the level's settings on top of the base tuning (call before building the world). */
export function applyLevel(level: Level): void {
  // The base is the tuning as it was at the first call (defaults + the player's saved panel edits).
  if (base === null) base = JSON.stringify(tuning);
  const t = tuning as unknown as Record<string, unknown>;
  const b = JSON.parse(base) as Record<string, Record<string, unknown>>;
  for (const group of ['world', 'cliffs', 'props', 'kickers', 'sky']) applyTuning(t, { [group]: b[group] });
  tuning.fx.snowfall = b.fx.snowfall as number;
  applyTuning(t, level.patch);
}

/** Where the finish line is: the level's length, moved past a cliff zone if it lands in one. */
export function finishDistance(level: Level, terrain: TerrainSampler, startZ: number): number {
  if (!isFinite(level.length)) return Infinity;
  let d = level.length;
  for (let i = 0; i < 4; i++) {
    const z = startZ - d;
    const hit = terrain.cliffsBetween(z - 10, z + 10).find((c) => z < c.z0 + 90 && z > c.z0 - c.runEnd - 30);
    if (!hit) break;
    d = startZ - (hit.z0 - hit.runEnd - 60);
  }
  return d;
}

/** Stars for a finished run: 1 for the finish, 2 and 3 for the score goals. */
export function starsFor(level: Level, score: number): number {
  return 1 + (score >= level.stars[0] ? 1 : 0) + (score >= level.stars[1] ? 1 : 0);
}

export interface Progress {
  stars: Record<string, number>;
  best: Record<string, number>;
}

const KEY = 'progress';

export function loadProgress(): Progress {
  const p = save.get<Partial<Progress>>(KEY, {});
  return { stars: p.stars ?? {}, best: p.best ?? {} };
}

/** Record a finished run; returns the updated progress and whether it was a new best score. */
export function recordRun(level: Level, score: number, stars: number): { progress: Progress; newBest: boolean } {
  const progress = loadProgress();
  const newBest = score > (progress.best[level.id] ?? -1);
  if (newBest) progress.best[level.id] = Math.round(score);
  progress.stars[level.id] = Math.max(progress.stars[level.id] ?? 0, stars);
  save.set(KEY, progress);
  return { progress, newBest };
}

/** Ride School and the first course are always open; the rest open when the one before is finished. */
export function isUnlocked(index: number, progress: Progress): boolean {
  return index <= 1 || (progress.stars[LEVELS[index - 1].id] ?? 0) > 0;
}

/** Free ride opens once the first course is done. */
export function freeRideUnlocked(progress: Progress): boolean {
  return (progress.stars['first-tracks'] ?? 0) > 0;
}

export function totalStars(progress: Progress): number {
  return LEVELS.reduce((sum, l) => sum + (progress.stars[l.id] ?? 0), 0);
}
