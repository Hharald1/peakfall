import { describe, expect, it } from 'vitest';
import { Mesh, Quaternion, Vector3 } from 'three';
import { Rider, type RiderInput } from '../src/player/rider';
import { ColliderHash } from '../src/world/props';
import type { TerrainSampler } from '../src/world/terrain';
import { PrimitiveRider } from '../src/rider/primitiveRider';
import { RiderAnimator } from '../src/rider/animator';
import { AirTricks } from '../src/tricks/airTricks';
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

interface Motion {
  maxTurn: number; // deg per frame the whole rider turns
  maxTurnJerk: number; // deg per frame: change in that turn speed between frames
  maxPoint: number; // m per frame a point on the body moves (relative to the rider)
  maxPointJerk: number; // m per frame: change in that speed between frames
  maxBank: number; // deg
  touchingFrames: number;
  landedSwitch: boolean;
}

/**
 * Ride a script with the real animator, the way the game draws it (one render per sim step),
 * and measure how far the drawn body jumps between frames. A pop shows up as a spike.
 */
function watch(deg: number, frames: number, input: (i: number, r: Rider) => Partial<RiderInput>): Motion {
  const terrain = slope(deg);
  const r = new Rider(terrain, new ColliderHash());
  r.reset(-8, 10);
  const visual = new PrimitiveRider();
  const anim = new RiderAnimator(visual, terrain);
  const meshes: Mesh[] = [];
  visual.object.traverse((o) => {
    if (o instanceof Mesh && o.name !== 'membranes') meshes.push(o);
  });
  const corner = new Vector3(0.08, 0.08, 0.08);
  const prevQ = new Quaternion();
  const prevPts = meshes.map(() => new Vector3());
  const prevVel = meshes.map(() => new Vector3());
  const p = new Vector3();
  const vel = new Vector3();
  let prevTurn = 0;
  const m: Motion = { maxTurn: 0, maxTurnJerk: 0, maxPoint: 0, maxPointJerk: 0, maxBank: 0, touchingFrames: 0, landedSwitch: false };
  for (let i = 0; i < frames; i++) {
    r.step(DT, { steer: 0, hold: false, released: false, ...input(i, r) });
    for (const e of r.events) if (e.type === 'air' && e.result.landedSwitch) m.landedSwitch = true;
    r.events.length = 0;
    anim.update(r, 1, DT, i * DT);
    visual.object.updateMatrixWorld(true);
    const q = visual.object.quaternion;
    const turn = prevQ.angleTo(q) / DEG;
    if (i > 1) {
      m.maxTurn = Math.max(m.maxTurn, turn);
      m.maxTurnJerk = Math.max(m.maxTurnJerk, Math.abs(turn - prevTurn));
    }
    prevTurn = turn;
    prevQ.copy(q);
    meshes.forEach((mesh, k) => {
      mesh.localToWorld(p.copy(corner)).sub(anim.renderPos);
      vel.subVectors(p, prevPts[k]);
      if (i > 1) {
        m.maxPoint = Math.max(m.maxPoint, vel.length());
        m.maxPointJerk = Math.max(m.maxPointJerk, vel.distanceTo(prevVel[k]));
      }
      prevVel[k].copy(vel);
      prevPts[k].copy(p);
    });
    const tilt = Math.abs(new Vector3(1, 0, 0).applyQuaternion(q).y);
    m.maxBank = Math.max(m.maxBank, Math.asin(Math.min(1, tilt)) / DEG);
    if (visual.hand.touching) m.touchingFrames++;
  }
  return m;
}

/** A thumb flicking the stick from side to side every `period` frames (~0.12 s to cross). */
function thumb(i: number, period: number, amp: number): number {
  const k = Math.floor(i / period);
  const to = k % 2 ? amp : -amp;
  const from = k === 0 ? 0 : -to;
  return from + (to - from) * Math.min(1, (i - k * period) / 7);
}

const show = (name: string, m: Motion) =>
  console.log(name, Object.entries(m).map(([k, v]) => `${k}=${typeof v === 'number' ? v.toFixed(3) : v}`).join(' '));

describe('rider animation flows', () => {
  it('deep S-carves: deep lean, hand in the snow, and no pops at the edge changes', () => {
    const m = watch(12, 60 * 8, (i) => ({ steer: thumb(i, 96, 1) }));
    show('deep S-carves', m);
    expect(m.maxBank).toBeGreaterThan(40);
    expect(m.touchingFrames).toBeGreaterThan(120);
    expect(m.maxTurnJerk).toBeLessThan(1.5);
    expect(m.maxPointJerk).toBeLessThan(0.06); // a pop (body part jumping) shows up as 0.1+
  });

  it('gentle S-turns: light lean, hands stay up', () => {
    const m = watch(12, 60 * 8, (i) => ({ steer: thumb(i, 96, 0.45) }));
    show('gentle S-turns', m);
    expect(m.maxBank).toBeLessThan(25);
    expect(m.touchingFrames).toBe(0);
  });

  it('braking: the board swings across and back without pops, the body follows smoothly', () => {
    const m = watch(21, 60 * 5, (i) => ({ brake: i >= 60 && i < 150 ? 1 : 0, steer: i >= 200 ? thumb(i - 200, 60, 1) : 0 }));
    show('brake and go', m);
    expect(m.maxTurnJerk).toBeLessThan(1.5);
    expect(m.maxPointJerk).toBeLessThan(0.06);
    expect(m.touchingFrames).toBeLessThan(60 * 5); // no hand dragging through the brake
  });

  it('kicking: he pumps smoothly while pushing, and settles when the stick lets go', () => {
    const m = watch(6, 60 * 5, (i) => ({ kick: i >= 40 && i < 200 ? 1 : 0 }));
    show('kick', m);
    expect(m.maxPointJerk).toBeLessThan(0.06);
  });

  it('butter: the board spins round on the snow and the stance flips without a pop', () => {
    const m = watch(10, 60 * 4, (i) => ({ hold: i >= 30 && i < 170, press: i >= 30 && i < 150 ? 'tail' : null, steer: i >= 40 && i < 130 ? 1 : 0 }));
    show('butter', m);
    expect(m.maxPointJerk).toBeLessThan(0.08);
  });

  it('a 180 lands switch without the body snapping around', () => {
    let popAt = -1;
    const m = watch(4, 220, (i, r) => {
      if (i < 60) return { hold: true };
      if (i === 60) return { released: true };
      if (r.mode === 'air' && popAt < 0) popAt = i;
      return popAt >= 0 && i === popAt + 1 ? { spin: -1 } : {};
    });
    show('180 to switch', m);
    expect(m.landedSwitch).toBe(true);
    expect(m.maxPoint).toBeLessThan(0.15);
    expect(m.maxPointJerk).toBeLessThan(0.05);
  });
});

describe('spins and flips flow', () => {
  it('a spin winds up, cruises and slows down onto the 180 – no instant start or stop', () => {
    const air = new AirTricks();
    air.start(false);
    const steps: number[] = [];
    let last = 0;
    for (let i = 0; i < 60 && (i === 0 || air.spin !== air.spinTarget); i++) {
      air.step(DT, { spin: i === 0 ? 1 : 0, flip: 0, grab: null });
      steps.push(air.spin - last);
      last = air.spin;
    }
    expect(air.spin).toBeCloseTo(Math.PI, 9);
    const top = Math.max(...steps);
    expect(steps[0]).toBeLessThan(top * 0.4); // starts gently
    expect(steps[steps.length - 1]).toBeLessThan(top * 0.6); // and lands softly
    expect(steps.length * DT).toBeLessThan(0.45);
    for (let k = 1; k < steps.length; k++) expect(Math.abs(steps[k] - steps[k - 1])).toBeLessThan(top * 0.45);
  });

  it('a flip takes about flipTime and eases in and out', () => {
    const air = new AirTricks();
    air.start(false);
    let n = 0;
    let first = 0;
    let top = 0;
    let last = 0;
    while (n < 120 && (n === 0 || air.flip !== air.flipTarget)) {
      const before = air.flip;
      air.step(DT, { spin: 0, flip: n === 0 ? -1 : 0, grab: null });
      const d = Math.abs(air.flip - before);
      if (n === 0) first = d;
      top = Math.max(top, d);
      last = d;
      n++;
    }
    expect(air.flip).toBeCloseTo(-2 * Math.PI, 9);
    expect(n * DT).toBeGreaterThan(tuning.tricks.flipTime - 0.05);
    expect(n * DT).toBeLessThan(tuning.tricks.flipTime + 0.08);
    expect(first).toBeLessThan(top * 0.3);
    expect(last).toBeLessThan(top * 0.5);
  });
});
