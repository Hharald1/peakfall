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
  spinVel = 0; // rad/s
  flip = 0; // rad, + = frontflip
  flipTarget = 0;
  flipVel = 0; // rad/s
  grab: GrabName | null = null;
  grabTime = 0;
  firstGrab: GrabName | null = null;
  bestGrabTime = 0;
  switchTakeoff = false;

  start(switchStance: boolean): void {
    this.spin = this.spinTarget = this.spinVel = 0;
    this.flip = this.flipTarget = this.flipVel = 0;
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
    // Rotations wind up and slow down like a body with weight, instead of starting and
    // stopping at full speed (flipTime still includes the wind-up).
    const spinMax = t.spinRate * DEG;
    let m = glide(this.spin, this.spinVel, this.spinTarget, spinMax, spinMax / t.spinEase, dt);
    this.spin = m.pos;
    this.spinVel = m.vel;
    const flipMax = (2 * Math.PI) / Math.max(0.1, t.flipTime - t.flipEase);
    m = glide(this.flip, this.flipVel, this.flipTarget, flipMax, flipMax / t.flipEase, dt);
    this.flip = m.pos;
    this.flipVel = m.vel;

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

const glided = { pos: 0, vel: 0 };

/**
 * Move `pos` toward `target` with inertia: speed up at `accel`, cruise at `maxRate`, and
 * brake in time to stop on the target. Returns a shared object (copy the values out).
 */
export function glide(pos: number, vel: number, target: number, maxRate: number, accel: number, dt: number): { pos: number; vel: number } {
  const d = target - pos;
  // The fastest speed that can still brake to a stop on the target (v² = 2·a·distance,
  // corrected for whole steps so the last steps taper off instead of stopping short).
  const h = (accel * dt) / 2;
  const want = Math.sign(d) * Math.min(maxRate, Math.sqrt(h * h + 2 * accel * Math.abs(d)) - h);
  const dv = Math.max(-accel * dt, Math.min(accel * dt, want - vel));
  let v = vel + dv;
  let next = pos + v * dt;
  if ((target - next) * d <= 0) {
    next = target; // arrived (never overshoot)
    v = 0;
  }
  glided.pos = next;
  glided.vel = v;
  return glided;
}

function wrap(a: number): number {
  return a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
}
