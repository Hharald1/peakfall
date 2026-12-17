// Rails and boxes: snap on when you land on (or ride into) one, balance with the left thumb,
// pop off with an ollie, or ride off the end.

import { tuning } from '../config/tuning';
import { railTop, type Rail } from '../world/course';
import type { TerrainSampler } from '../world/terrain';

const DEG = Math.PI / 180;

export interface GrindMount {
  rail: Rail;
  t: number;
  boardslide: boolean;
  reverse: boolean; // board points backward along the rail (switch)
}

interface V3 {
  x: number;
  y: number;
  z: number;
}

const wrap = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

export function railHeading(r: Rail): number {
  return Math.atan2(r.x1 - r.x0, -(r.z1 - r.z0));
}

/** Can the rider snap onto a rail here? Generous on purpose. */
export function findMount(terrain: TerrainSampler, pos: V3, vel: V3, heading: number, airborne: boolean): GrindMount | null {
  const R = tuning.rails;
  for (const rail of terrain.railsBetween(pos.z - 30, pos.z + 30)) {
    const dx = (rail.x1 - rail.x0) / rail.length;
    const dz = (rail.z1 - rail.z0) / rail.length;
    const rx = pos.x - rail.x0;
    const rz = pos.z - rail.z0;
    const t = (rx * dx + rz * dz) / rail.length;
    if (t < 0 || t > 0.92) continue;
    const lateral = Math.abs(rx * dz - rz * dx);
    if (lateral > R.mountRadius) continue;
    const top = railTop(rail, t);
    if (pos.y > top + 0.5) continue;
    // From the snow you can only ride on at the low entry; from the air you must come down on top.
    if (airborne ? pos.y < top - 0.35 : t > 0.15 || pos.y < top - 0.8) continue;
    if (vel.x * dx + vel.z * dz < 2) continue; // must be moving along it
    if (airborne && vel.y > 2) continue; // still rising past it
    const a = wrap(heading - railHeading(rail));
    const off180 = Math.abs(wrap(2 * a)) / 2; // 0 when aligned forward or backward
    if (off180 < 40 * DEG) return { rail, t, boardslide: false, reverse: Math.abs(a) > Math.PI / 2 };
    if (airborne && Math.abs(off180 - Math.PI / 2) < 35 * DEG) return { rail, t, boardslide: true, reverse: false };
  }
  return null;
}

export class Grind {
  rail: Rail | null = null;
  t = 0;
  speed = 0;
  balance = 0; // −1..1, fall past ±1
  private balanceVel = 0;
  boardslide = false;
  reverse = false;
  time = 0;

  start(m: GrindMount, speedAlong: number): void {
    this.rail = m.rail;
    this.t = m.t;
    this.speed = Math.max(3, speedAlong);
    this.boardslide = m.boardslide;
    this.reverse = m.reverse;
    this.balance = 0;
    this.balanceVel = 0;
    this.time = 0;
  }

  get name(): string {
    const kind = this.rail?.kind === 'box' ? 'BOX' : 'RAIL';
    return this.boardslide ? `BOARDSLIDE ${kind}` : `50-50 ${kind}`;
  }

  /** One step. 'fall' = lost balance, 'end' = rode off the end. */
  step(dt: number, steer: number): 'ok' | 'fall' | 'end' {
    const r = this.rail!;
    const R = tuning.rails;
    const g = tuning.riding.gravity;
    this.time += dt;
    const slope = (r.y1 - r.y0) / r.length;
    const accel = (-g * slope) / Math.hypot(1, slope) - R.friction * g;
    this.speed = Math.max(2, this.speed + accel * dt);
    this.t += (this.speed * dt) / r.length;

    // Balance: a wobble that grows the further you lean; steer against it.
    const wobble = Math.sin(this.time * 1.9 + r.index) + 0.6 * Math.sin(this.time * 4.3 + 2 * r.index);
    this.balanceVel += (R.drift * wobble + R.instability * this.balance - R.control * steer) * dt;
    this.balanceVel *= Math.exp(-1.5 * dt);
    this.balance += this.balanceVel * dt;
    if (Math.abs(this.balance) > 1) return 'fall';
    return this.t >= 1 ? 'end' : 'ok';
  }

  /** World position of the board on the rail. */
  position(out: V3): V3 {
    const r = this.rail!;
    const t = Math.min(1, this.t);
    out.x = r.x0 + (r.x1 - r.x0) * t;
    out.z = r.z0 + (r.z1 - r.z0) * t;
    out.y = railTop(r, t);
    return out;
  }

  velocity(out: V3): V3 {
    const r = this.rail!;
    const slope = (r.y1 - r.y0) / r.length;
    const k = this.speed / Math.hypot(1, slope);
    out.x = ((r.x1 - r.x0) / r.length) * k;
    out.z = ((r.z1 - r.z0) / r.length) * k;
    out.y = slope * k;
    return out;
  }
}
