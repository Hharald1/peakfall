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
}

export const LEVELS: Level[] = [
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

/** A level is open when it's the first one or the one before it has been finished. */
export function isUnlocked(index: number, progress: Progress): boolean {
  return index === 0 || (progress.stars[LEVELS[index - 1].id] ?? 0) > 0;
}

/** Free ride opens once the first course is done. */
export function freeRideUnlocked(progress: Progress): boolean {
  return (progress.stars[LEVELS[0].id] ?? 0) > 0;
}

export function totalStars(progress: Progress): number {
  return LEVELS.reduce((sum, l) => sum + (progress.stars[l.id] ?? 0), 0);
}
