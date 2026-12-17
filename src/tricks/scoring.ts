// Base values for tricks (GAME_DESIGN §5) and the combo pot × variety multiplier.

import { tuning } from '../config/tuning';
import type { AirTrick } from './naming';

const SPIN_VALUES: Record<number, number> = {
  180: 100, 360: 250, 540: 450, 720: 700, 900: 1000, 1080: 1400, 1260: 1850, 1440: 2400,
};

export function spinValue(deg: number): number {
  if (deg < 180) return 0;
  if (SPIN_VALUES[deg] !== undefined) return SPIN_VALUES[deg];
  return 2400 + ((deg - 1440) / 180) * 600; // beyond 1440: keep climbing
}

export function grabValue(holdSeconds: number): number {
  const s = tuning.score;
  const tweak = Math.min(s.tweakMax, Math.max(0, holdSeconds - s.tweakAfter) * s.tweakPerSecond);
  return s.grab + Math.round(tweak);
}

/** Points for a landed air trick (before combo decay). */
export function airTrickPoints(t: AirTrick, grabSeconds: number, landedSwitch: boolean): number {
  const s = tuning.score;
  let pts = spinValue(t.spinDeg) + t.flips * s.flip + (t.grab ? grabValue(grabSeconds) : 0);
  if (landedSwitch) pts *= 1 + s.switchBonus;
  return Math.round(pts);
}

export type ComboEvent =
  | { type: 'trick'; name: string; points: number; count: number }
  | { type: 'bank'; amount: number; pot: number; multiplier: number }
  | { type: 'lose'; amount: number };

/**
 * One combo: every trick goes into the pot, the multiplier counts *different* trick types,
 * repeats are worth less (50 % → 25 % → 10 %), and the timer banks the pot when you just ride.
 */
export class Combo {
  pot = 0;
  banked = 0;
  timer = 0;
  best = 0;
  private types = new Set<string>();
  private repeats = new Map<string, number>();
  readonly events: ComboEvent[] = [];

  get multiplier(): number {
    return Math.max(1, this.types.size);
  }

  get active(): boolean {
    return this.pot > 0;
  }

  get trickCount(): number {
    let n = 0;
    for (const v of this.repeats.values()) n += v;
    return n;
  }

  private decay(name: string): number {
    const n = this.repeats.get(name) ?? 0;
    this.repeats.set(name, n + 1);
    const table = tuning.score.repeatDecay;
    return n === 0 ? 1 : table[Math.min(n - 1, table.length - 1)];
  }

  /** A finished trick (landed air trick, grind, flare bonus…). */
  add(name: string, type: string, base: number): number {
    const points = Math.round(base * this.decay(name));
    this.types.add(type);
    this.pot += points;
    this.timer = tuning.score.comboTime;
    this.events.push({ type: 'trick', name, points, count: this.trickCount });
    return points;
  }

  /** Start of a continuous trick (grind, press, proximity): counts once for type and repeats. */
  begin(name: string, type: string): number {
    const factor = this.decay(name);
    this.types.add(type);
    this.timer = tuning.score.comboTime;
    this.events.push({ type: 'trick', name, points: 0, count: this.trickCount });
    return factor;
  }

  /** Points that flow in while a continuous trick lasts. */
  addLive(points: number): void {
    this.pot += points;
    this.timer = tuning.score.comboTime;
  }

  /** Air, grinds, presses and flight keep the combo alive. */
  keepAlive(): void {
    if (this.active) this.timer = tuning.score.comboTime;
  }

  /** Call every step; the timer only runs while you just ride on the snow. */
  update(dt: number, justRiding: boolean): void {
    if (!this.active || !justRiding) return;
    this.timer -= dt;
    if (this.timer <= 0) this.bank();
  }

  bank(): void {
    if (!this.active) return;
    const amount = Math.round(this.pot * this.multiplier);
    this.banked += amount;
    this.best = Math.max(this.best, amount);
    this.events.push({ type: 'bank', amount, pot: this.pot, multiplier: this.multiplier });
    this.reset();
  }

  lose(): void {
    if (!this.active) return this.reset();
    this.events.push({ type: 'lose', amount: Math.round(this.pot * this.multiplier) });
    this.reset();
  }

  private reset(): void {
    this.pot = 0;
    this.timer = 0;
    this.types.clear();
    this.repeats.clear();
  }
}
