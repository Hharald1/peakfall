// Tracks rotation and grabs while airborne, then decides if the landing works
// and what the trick was called.

import { tuning } from '../config/tuning';
import type { AirTrick, GrabName } from './naming';

const DEG = Math.PI / 180;

export type GrabDir = 'none' | 'up' | 'down' | 'left' | 'right' | 'diag';

export const GRAB_BY_DIR: Record<GrabDir, GrabName> = {
  none: 'INDY',
  up: 'NOSE',
  down: 'TAIL',
  left: 'MELON',
  right: 'METHOD',
  diag: 'STALEFISH',
};

export interface AirInput {
  spin: number; // −1 / +1 on the step a swipe left/right happened
  flip: number; // +1 front, −1 back
  grab: GrabName | null; // currently held grab
}

export class AirTricks {
  spin = 0; // rad, + = heading increasing (clockwise from above)
  spinTarget = 0;
  flip = 0; // rad, + = frontflip
  flipTarget = 0;
  grab: GrabName | null = null;
  grabTime = 0;
  firstGrab: GrabName | null = null;
  bestGrabTime = 0;
  switchTakeoff = false;

  start(switchStance: boolean): void {
    this.spin = this.spinTarget = 0;
    this.flip = this.flipTarget = 0;
    this.grab = this.firstGrab = null;
    this.grabTime = this.bestGrabTime = 0;
    this.switchTakeoff = switchStance;
  }

  step(dt: number, input: AirInput): void {
    const t = tuning.tricks;
    if (input.spin) {
      // Each swipe adds 180° in that direction (keep swiping for bigger spins).
      const base = Math.abs(this.spinTarget - this.spin) < 1e-3 ? this.snap(this.spin, Math.PI, input.spin) : this.spinTarget;
      this.spinTarget = base + input.spin * Math.PI;
    }
    if (input.flip) this.flipTarget = this.snap(this.flip, 2 * Math.PI, input.flip) + input.flip * 2 * Math.PI;
    this.spin = approach(this.spin, this.spinTarget, t.spinRate * DEG * dt);
    this.flip = approach(this.flip, this.flipTarget, ((2 * Math.PI) / t.flipTime) * dt);

    if (input.grab) {
      if (this.grab !== input.grab) this.grabTime = 0;
      this.grab = input.grab;
      this.grabTime += dt;
      if (!this.firstGrab) this.firstGrab = input.grab;
      if (input.grab === this.firstGrab) this.bestGrabTime = Math.max(this.bestGrabTime, this.grabTime);
    } else {
      this.grab = null;
      this.grabTime = 0;
    }
  }

  /** Whole steps already turned in direction `dir` (so a new swipe adds on top). */
  private snap(angle: number, step: number, dir: number): number {
    return dir > 0 ? Math.ceil(angle / step - 1e-6) * step : Math.floor(angle / step + 1e-6) * step;
  }

  /** Can this landing work? Grabs must be let go, flips must come round, spins must line up. */
  landingProblem(): 'grab' | 'flip' | null {
    const t = tuning.tricks;
    if (this.grab) return 'grab';
    const flipOff = Math.abs(wrap(this.flip)) / DEG;
    if (flipOff > t.flipLandTolerance) return 'flip';
    return null;
  }

  /** The trick, counted from the rotation actually done. */
  result(): AirTrick {
    const t = tuning.tricks;
    // Count completed half-turns (a spin that's 35° short of the next one still counts).
    const spinSteps = Math.floor((Math.abs(this.spin) + t.spinLandTolerance * DEG) / Math.PI);
    // Regular stance faces right of travel: turning left (−) opens the chest downhill = frontside.
    const left = this.spin < 0;
    const frontside = this.switchTakeoff ? !left : left;
    return {
      switchTakeoff: this.switchTakeoff,
      spinDeg: spinSteps * 180,
      spinSide: frontside ? 'FRONTSIDE' : 'BACKSIDE',
      flips: Math.floor((Math.abs(this.flip) + t.flipLandTolerance * DEG) / (2 * Math.PI)),
      flipDir: this.flip >= 0 ? 'FRONT' : 'BACK',
      grab: this.firstGrab,
    };
  }
}

function approach(v: number, target: number, maxStep: number): number {
  const d = target - v;
  return Math.abs(d) <= maxStep ? target : v + Math.sign(d) * maxStep;
}

function wrap(a: number): number {
  return a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
}
