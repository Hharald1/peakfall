import { afterEach, describe, expect, it } from 'vitest';
import { Rider, wrapAngle, type RiderInput } from '../src/player/rider';
import { ColliderHash } from '../src/world/props';
import type { TerrainSampler } from '../src/world/terrain';
import { tuning } from '../src/config/tuning';

const DT = 1 / 60;
const DEG = Math.PI / 180;
function slope(deg = 12): TerrainSampler {
  const s = Math.tan(deg * DEG);
  const len = Math.hypot(s, 1);
  return {
    height: (_x, z) => z * s,
    normal: (_x, _z, out = { x: 0, y: 0, z: 0 }) => Object.assign(out, { x: 0, y: 1 / len, z: -s / len }),
    surface: () => 'groomed',
    spineX: () => 0,
    cliffsBetween: () => [],
    kickersBetween: () => [],
    railsBetween: () => [],
  };
}

/** The stick swinging from side to side every `period` frames, taking `ramp` frames to cross. */
function sweep(i: number, period: number, amp: number, ramp: number): number {
  const k = Math.floor(i / period);
  const to = k % 2 ? amp : -amp;
  const from = k === 0 ? 0 : -to;
  return from + (to - from) * Math.min(1, (i - k * period) / ramp);
}

interface Ride {
  rider: Rider;
  speeds: number[];
  maxTurn: number; // deg the path turned away from straight down
  maxAcross: number; // deg the board got across its path
  rebounds: number[];
}

function ride(deg: number, v0: number, frames: number, input: (i: number, r: Rider) => Partial<RiderInput>): Ride {
  const rider = new Rider(slope(deg), new ColliderHash());
  rider.reset(-8, v0);
  const out: Ride = { rider, speeds: [], maxTurn: 0, maxAcross: 0, rebounds: [] };
  for (let i = 0; i < frames; i++) {
    rider.step(DT, { steer: 0, hold: false, released: false, ...input(i, rider) });
    for (const e of rider.events) if (e.type === 'rebound') out.rebounds.push(e.strength);
    rider.events.length = 0;
    out.speeds.push(rider.speed);
    const path = Math.atan2(rider.vel.x, -rider.vel.z);
    out.maxTurn = Math.max(out.maxTurn, Math.abs(path) / DEG);
    if (rider.speed > 2) out.maxAcross = Math.max(out.maxAcross, Math.abs(wrapAngle(rider.heading - path)) / DEG);
  }
  return out;
}

/** No snow friction or air drag: only the edge can change the speed. */
function frictionless() {
  const r = tuning.riding;
  const saved = { friction: { ...r.friction }, drag: r.drag, tuckDrag: r.tuckDrag };
  r.friction = { groomed: 0, powder: 0, ice: 0 };
  r.drag = r.tuckDrag = 0;
  return () => Object.assign(r, saved);
}

describe('carving like the real thing', () => {
  let restore: (() => void) | null = null;
  afterEach(() => {
    restore?.();
    restore = null;
  });

  it('a clean carve turns without losing speed', () => {
    restore = frictionless();
    // Flat snow, stick eased over to a deep carve and back: the edge holds the whole way.
    const run = ride(0, 15, 300, (i) => ({ steer: i < 90 ? (i / 90) * 0.85 : i < 150 ? 0.85 : Math.max(0, 0.85 - ((i - 150) / 90) * 0.85) }));
    expect(run.maxTurn).toBeGreaterThan(25);
    expect(run.rider.speed / 15).toBeGreaterThan(0.995);
  });

  it('a yanked turn slides a little and costs speed; a clean one does not', () => {
    restore = frictionless();
    const yank = ride(0, 15, 180, (i) => ({ steer: i < 60 ? 1 : 0 }));
    const clean = ride(0, 15, 180, (i) => ({ steer: i < 60 ? i / 60 : Math.max(0, 1 - (i - 60) / 60) }));
    expect(yank.rider.speed).toBeLessThan(15 * 0.98);
    expect(clean.rider.speed).toBeGreaterThan(yank.rider.speed + 0.2);
    // Even yanked, a carving board points where it's going (no wild sideways slides).
    expect(yank.maxAcross).toBeLessThan(tuning.carving.slipDeg + 3);
  });

  it('turning across the hill is how you control speed', () => {
    const straight = ride(21, 15, 360, () => ({}));
    const across = ride(21, 15, 360, () => ({ steer: 1 }));
    expect(across.rider.speed).toBeLessThan(straight.rider.speed - 3);
    expect(across.rider.speed).toBeLessThan(15); // he slows down, not just accelerates less
  });

  it('at speed the edge can’t hold as sharp a turn as when slow', () => {
    /** s until the path has turned `deg` away from straight down, full stick. */
    const timeTo = (v0: number, deg: number) => {
      const r = new Rider(slope(21), new ColliderHash());
      r.reset(-8, v0);
      for (let i = 0; i < 240; i++) {
        r.step(DT, { steer: 1, hold: false, released: false });
        if (Math.abs(Math.atan2(r.vel.x, -r.vel.z)) / DEG > deg) return i * DT;
      }
      return Infinity;
    };
    expect(timeTo(24, 45)).toBeGreaterThan(timeTo(10, 45) * 1.4);
  });
});

describe('rebound at the edge change', () => {
  let saved = tuning.carving.reboundSpeed;
  afterEach(() => {
    tuning.carving.reboundSpeed = saved;
  });

  it('deep, rhythmic carves bend the board and it kicks him into the next turn', () => {
    saved = tuning.carving.reboundSpeed;
    const carve = (i: number) => ({ steer: sweep(i, 90, 1, 20) });
    const withKick = ride(12, 14, 600, carve);
    expect(withKick.rebounds.length).toBeGreaterThanOrEqual(3);
    for (const s of withKick.rebounds) {
      expect(s).toBeGreaterThanOrEqual(tuning.carving.minFlex);
      expect(s).toBeLessThanOrEqual(1);
    }
    tuning.carving.reboundSpeed = 0;
    const noKick = ride(12, 14, 600, carve);
    const gain = withKick.rider.speed - noKick.rider.speed;
    // A small push, not a boost.
    expect(gain).toBeGreaterThan(0.2);
    expect(gain).toBeLessThan(4);
  });

  it('no rebound from gentle turns or a quick wiggle', () => {
    expect(ride(12, 14, 600, (i) => ({ steer: sweep(i, 90, 0.5, 20) })).rebounds).toHaveLength(0);
    expect(ride(12, 14, 300, (i) => ({ steer: i < 12 ? 1 : i < 24 ? -1 : 0 })).rebounds).toHaveLength(0);
  });
});

describe('brake: pull the stick back and he skids', () => {
  it('swings the board across and slows down; harder pull = harder stop', () => {
    const brake = (amount: number) => ride(12, 15, 240, (i) => ({ brake: i >= 20 ? amount : 0 }));
    const hard = brake(1);
    const light = brake(0.3);
    const none = brake(0);
    expect(hard.maxAcross).toBeGreaterThan(60);
    expect(hard.rider.speed).toBeLessThan(3);
    expect(light.rider.speed).toBeLessThan(none.rider.speed - 4);
    expect(hard.speeds[90]).toBeLessThan(light.speeds[90]);
    // From 15 m/s to under 5 within two seconds at full brake.
    expect(hard.speeds.findIndex((v, i) => i > 20 && v < 5) - 20).toBeLessThan(120);
  });

  it('skids toward the side the stick leans to, else onto the heel edge', () => {
    const regular = ride(12, 15, 60, () => ({ brake: 1 }));
    expect(regular.rider.brakeSide).toBe(-1); // regular: heel side = turning left
    const right = ride(12, 15, 60, () => ({ brake: 1, steer: 0.6 }));
    expect(right.rider.brakeSide).toBe(1);
    expect(wrapAngle(right.rider.heading)).toBeGreaterThan(45 * DEG);
  });

  it('lets go cleanly: no rebound from braking, and he rides on afterwards', () => {
    const run = ride(21, 15, 420, (i) => ({ brake: i < 120 ? 1 : 0, steer: i < 120 ? 1 : 0 }));
    expect(run.rebounds).toHaveLength(0);
    expect(run.rider.mode).toBe('riding');
    expect(run.rider.speed).toBeGreaterThan(5); // off again down the hill
  });
});

describe('kick: push the stick forward and he pushes himself along', () => {
  it('gets going fast from slow, but is no boost at full speed', () => {
    const slow = (kick: number) => ride(4, 2, 180, () => ({ kick })).rider.speed;
    expect(slow(1)).toBeGreaterThan(slow(0) + 4);
    expect(slow(0.5)).toBeGreaterThan(slow(0) + 1.5);
    expect(slow(0.5)).toBeLessThan(slow(1));
    const fast = (kick: number) => ride(21, 22, 180, () => ({ kick })).rider.speed;
    expect(fast(1)).toBeCloseTo(fast(0), 5);
  });

  it('does nothing while braking', () => {
    const both = ride(12, 15, 120, () => ({ brake: 1, kick: 1 }));
    const brake = ride(12, 15, 120, () => ({ brake: 1 }));
    expect(both.rider.speed).toBeCloseTo(brake.rider.speed, 5);
  });
});
