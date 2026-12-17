// Builds trick names automatically: "SWITCH BACKSIDE 900 MELON", "DOUBLE BACKFLIP INDY".

export type GrabName = 'INDY' | 'MELON' | 'NOSE' | 'TAIL' | 'METHOD' | 'STALEFISH';
export type SpinSide = 'FRONTSIDE' | 'BACKSIDE';
export type FlipDir = 'FRONT' | 'BACK';

export interface AirTrick {
  switchTakeoff: boolean;
  spinDeg: number; // counted rotation, a multiple of 180
  spinSide: SpinSide;
  flips: number; // whole flips
  flipDir: FlipDir;
  grab: GrabName | null;
}

const FLIP_COUNT = ['', '', 'DOUBLE ', 'TRIPLE ', 'QUAD '];

export function flipName(flips: number, dir: FlipDir): string {
  if (flips <= 0) return '';
  const count = FLIP_COUNT[flips] ?? `${flips}X `;
  return `${count}${dir === 'FRONT' ? 'FRONTFLIP' : 'BACKFLIP'}`;
}

/** Empty string when there is no trick (plain air). */
export function trickName(t: AirTrick): string {
  const parts: string[] = [];
  const hasSpin = t.spinDeg >= 180;
  if (!hasSpin && t.flips === 0 && !t.grab) return '';
  if (t.switchTakeoff) parts.push('SWITCH');
  if (hasSpin) parts.push(t.spinSide, String(t.spinDeg));
  const flip = flipName(t.flips, t.flipDir);
  if (flip) parts.push(flip);
  if (t.grab) parts.push(t.grab);
  return parts.join(' ');
}
