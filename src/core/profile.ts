// The rider's own progress: XP from every run, a level, and the boards and suits that
// levels unlock. Gear is looks only for now (stats come with the shop in M7).

import { save } from './save';
import { SWATCH } from '../rider/riderParts';

/** Colours to swap for the model sheet's swatches (missing = keep the sheet's colour). */
export type Palette = Partial<Record<keyof typeof SWATCH, number>>;

export interface GearItem {
  id: string;
  name: string;
  level: number; // rider level that unlocks it
  palette: Palette;
}

export const SUITS: GearItem[] = [
  { id: 'trail', name: 'Trail Teal', level: 1, palette: {} },
  { id: 'sunburst', name: 'Sunburst', level: 2, palette: { tealDark: 0xd98a1f, teal: 0xf2b83e, yellow: 0x38747d, coral: 0x1e4851, red: 0x16363d } },
  { id: 'glacier', name: 'Glacier', level: 4, palette: { tealDark: 0x2c62a8, teal: 0x5b9be0, navy: 0x27304a, coral: 0xe9eef5, red: 0xb9c6da, yellow: 0xf0d9b8, orange: 0x7fd0f0 } },
  { id: 'ember', name: 'Ember', level: 6, palette: { tealDark: 0x9c2a2a, teal: 0xd2453a, navy: 0x2a2630, coral: 0x33323b, red: 0x1f1e24, yellow: 0xf0d9b8, orange: 0xf2b83e } },
  { id: 'moss', name: 'Moss', level: 8, palette: { tealDark: 0x3c6637, teal: 0x62934f, navy: 0x4a3a2c, coral: 0xef9932, red: 0xb86a1c, yellow: 0xf0d9b8 } },
  { id: 'midnight', name: 'Midnight', level: 11, palette: { tealDark: 0x1c1e2c, teal: 0x363b55, navy: 0x15161f, coral: 0x2a2d40, red: 0x15161f, yellow: 0x39e6c8, orange: 0x39e6c8, cream: 0xd8fff7 } },
];

export const BOARDS: GearItem[] = [
  { id: 'ridgeline', name: 'Ridgeline', level: 1, palette: {} },
  { id: 'sorbet', name: 'Sorbet', level: 3, palette: { teal: 0xe77fa5, tealDark: 0x8e3f6b, orange: 0xf2b83e, coral: 0x7fd0f0 } },
  { id: 'polar', name: 'Polar', level: 5, palette: { teal: 0x6fb7e8, tealDark: 0x1f4c7a, cream: 0xffffff, yellow: 0xffffff, orange: 0xbfe3fa, coral: 0x3d7fc0 } },
  { id: 'lava', name: 'Lava', level: 7, palette: { teal: 0x5a2a22, tealDark: 0x241616, cream: 0xffe08a, yellow: 0xffc53d, orange: 0xff7a1a, coral: 0xd63a1e } },
  { id: 'aurora', name: 'Aurora', level: 9, palette: { teal: 0x3fd29a, tealDark: 0x24124a, cream: 0xe6fff5, yellow: 0x9a6cff, orange: 0x4fc3f7, coral: 0xd16bff } },
  { id: 'gold', name: 'Solid Gold', level: 12, palette: { teal: 0xe8b63a, tealDark: 0x8a6412, cream: 0xfff6d6, yellow: 0xfff1a8, orange: 0xffd24a, coral: 0xc48a1a } },
];

export const MAX_LEVEL = 12;

/** Total XP needed to reach `level` (level 1 = 0). Each level takes 200 XP more than the last. */
export function xpForLevel(level: number): number {
  const n = Math.max(0, Math.min(MAX_LEVEL, level) - 1);
  return 300 * n + 100 * n * (n - 1);
}

/** Level for an XP total, with progress toward the next one. */
export function levelFor(xp: number): { level: number; into: number; need: number } {
  let level = 1;
  while (level < MAX_LEVEL && xp >= xpForLevel(level + 1)) level++;
  if (level === MAX_LEVEL) return { level, into: 0, need: 0 };
  const base = xpForLevel(level);
  return { level, into: xp - base, need: xpForLevel(level + 1) - base };
}

/** XP for one run: points, metres ridden, and a bonus per star when you reach the finish. */
export function xpForRun(score: number, distance: number, stars: number): number {
  return Math.round(Math.max(0, score) / 25 + Math.max(0, distance) / 10 + stars * 60);
}

/** Gear that opens going from `before` to `after` (levels). */
export function unlockedBetween(before: number, after: number): GearItem[] {
  return [...BOARDS, ...SUITS].filter((g) => g.level > before && g.level <= after).sort((a, b) => a.level - b.level);
}

export interface Profile {
  xp: number;
  board: string;
  suit: string;
}

const KEY = 'profile';

export function loadProfile(): Profile {
  const p = save.get<Partial<Profile>>(KEY, {});
  const xp = typeof p.xp === 'number' && p.xp > 0 ? Math.floor(p.xp) : 0;
  const level = levelFor(xp).level;
  const pick = (list: GearItem[], id: unknown) => (list.find((g) => g.id === id && g.level <= level) ?? list[0]).id;
  return { xp, board: pick(BOARDS, p.board), suit: pick(SUITS, p.suit) };
}

export function saveProfile(p: Profile): void {
  save.set(KEY, p);
}

export const findGear = (list: GearItem[], id: string): GearItem => list.find((g) => g.id === id) ?? list[0];
