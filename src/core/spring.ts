// Smoothing helpers for animation: every visual value eases toward its target
// instead of jumping, which is what makes the rider move like a person.

import { Vector3 } from 'three';

/**
 * Critically damped follow (like Unity's SmoothDamp): reaches the target in about
 * `smoothTime` seconds without overshooting, and keeps its speed between frames,
 * so a target that changes direction never causes a jerk.
 */
export class Smooth {
  value: number;
  vel = 0;

  constructor(value = 0) {
    this.value = value;
  }

  update(target: number, smoothTime: number, dt: number): number {
    if (dt <= 0) return this.value;
    const omega = 2 / Math.max(1e-4, smoothTime);
    const x = omega * dt;
    const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const change = this.value - target;
    const temp = (this.vel + omega * change) * dt;
    this.vel = (this.vel - omega * temp) * exp;
    // (No "never overshoot" clamp: with a moving target it would stop the motion dead
    // whenever the value crosses the target – exactly the kind of jerk this avoids.)
    this.value = target + (change + temp) * exp;
    return this.value;
  }

  snap(value: number): void {
    this.value = value;
    this.vel = 0;
  }
}

/** A Smooth per axis. */
export class SmoothVec3 {
  readonly value = new Vector3();
  private readonly x = new Smooth();
  private readonly y = new Smooth();
  private readonly z = new Smooth();
  private primed = false;

  update(target: Vector3, smoothTime: number, dt: number): Vector3 {
    if (!this.primed) return this.snap(target);
    this.value.set(
      this.x.update(target.x, smoothTime, dt),
      this.y.update(target.y, smoothTime, dt),
      this.z.update(target.z, smoothTime, dt),
    );
    return this.value;
  }

  snap(v: Vector3): Vector3 {
    this.primed = true;
    this.x.snap(v.x);
    this.y.snap(v.y);
    this.z.snap(v.z);
    return this.value.copy(v);
  }
}

/**
 * Damped spring that may overshoot a little (damping < 1): used for knees absorbing
 * a landing – they give, then push back up with a small bounce.
 */
export class Spring {
  value = 0;
  vel = 0;

  update(target: number, frequency: number, damping: number, dt: number): number {
    const steps = Math.max(1, Math.ceil(dt * 240));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const a = frequency * frequency * (target - this.value) - 2 * damping * frequency * this.vel;
      this.vel += a * h;
      this.value += this.vel * h;
    }
    return this.value;
  }

  snap(value: number): void {
    this.value = value;
    this.vel = 0;
  }
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}
