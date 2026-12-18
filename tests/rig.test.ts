import { describe, expect, it } from 'vitest';
import { Object3D, Vector3 } from 'three';
import { placeBone, solveTwoBone } from '../src/rider/ik';
import { Smooth, Spring } from '../src/core/spring';
import { PrimitiveRider, type RiderPose } from '../src/rider/primitiveRider';
import { FLY_FEET, RIG } from '../src/rider/riderBody';
import type { GrabName } from '../src/tricks/naming';

const DEG = Math.PI / 180;

describe('two-bone IK', () => {
  it('reaches a target in range with both bones at their length, bending toward the pole', () => {
    const root = new Vector3(0, 1, 0);
    const target = new Vector3(0.1, 0.3, 0.05);
    const joint = new Vector3();
    const end = new Vector3();
    const ok = solveTwoBone(root, target, 0.41, 0.41, new Vector3(1, 0, 0), joint, end);
    expect(ok).toBe(true);
    expect(end.distanceTo(target)).toBeLessThan(1e-6);
    expect(joint.distanceTo(root)).toBeCloseTo(0.41, 6);
    expect(joint.distanceTo(end)).toBeCloseTo(0.41, 6);
    // The knee sticks out toward +X (the pole), past the root–target line.
    expect(joint.x).toBeGreaterThan(Math.max(root.x, target.x));
  });

  it('stops at full reach, pointing at a target that is too far', () => {
    const root = new Vector3();
    const target = new Vector3(0, -2, 0);
    const joint = new Vector3();
    const end = new Vector3();
    expect(solveTwoBone(root, target, 0.3, 0.3, new Vector3(1, 0, 0), joint, end)).toBe(false);
    expect(end.y).toBeCloseTo(-0.6, 2);
    expect(Math.abs(end.x) + Math.abs(end.z)).toBeLessThan(1e-9);
  });

  it('places a bone from one joint to the next', () => {
    const bone = new Object3D();
    const from = new Vector3(0.2, 1, -0.1);
    const to = new Vector3(0.5, 0.7, 0.1);
    placeBone(bone, from, to, new Vector3(1, 0, 0));
    bone.updateMatrix();
    const tip = new Vector3(0, -from.distanceTo(to), 0).applyMatrix4(bone.matrix);
    expect(tip.distanceTo(to)).toBeLessThan(1e-6);
  });
});

describe('smoothing', () => {
  it('Smooth eases to the target without overshooting', () => {
    const s = new Smooth();
    let last = 0;
    for (let i = 0; i < 60; i++) {
      const v = s.update(1, 0.15, 1 / 60);
      expect(v).toBeGreaterThanOrEqual(last);
      expect(v).toBeLessThanOrEqual(1);
      last = v;
    }
    expect(last).toBeGreaterThan(0.99);
  });

  it('Smooth carries its speed when the target flips (no instant reversal)', () => {
    const s = new Smooth();
    for (let i = 0; i < 8; i++) s.update(1, 0.15, 1 / 60);
    const before = s.value;
    expect(s.vel).toBeGreaterThan(1);
    s.update(-1, 0.15, 1 / 60);
    // Like a body with weight: it keeps drifting up for a moment before it turns around.
    expect(s.value).toBeGreaterThanOrEqual(before);
  });

  it('Spring gives a little and settles (landing knees)', () => {
    const k = new Spring();
    let peak = 0;
    for (let i = 0; i < 120; i++) peak = Math.max(peak, k.update(1, 22, 0.55, 1 / 60));
    expect(peak).toBeGreaterThan(1.02); // overshoot: a small bounce
    expect(peak).toBeLessThan(1.25);
    expect(k.value).toBeCloseTo(1, 2);
  });
});

function pose(over: Partial<RiderPose> = {}): RiderPose {
  return {
    dt: 1 / 60,
    time: 0,
    crouch: 0,
    squash: 0,
    tuck: 0,
    carve: 0,
    brake: 0,
    bank: 0,
    steer: 0,
    air: 0,
    grab: null,
    grabAmount: 0,
    tweak: 0,
    press: 0,
    rail: 0,
    balance: 0,
    wingsuit: 0,
    flare: 0,
    tumble: 0,
    switchStance: false,
    spinRate: 0,
    ...over,
    facing: over.facing ?? (over.switchStance ? -1 : 1),
  };
}

/** Hold a pose long enough for the smoothed hands to arrive. */
function settle(over: Partial<RiderPose>): PrimitiveRider {
  const rider = new PrimitiveRider();
  const p = pose(over);
  for (let i = 0; i < 60; i++) rider.setPose(p);
  return rider;
}

function kneeAngle(rider: PrimitiveRider, i: number): number {
  const j = rider.joints;
  const a = new Vector3().subVectors(j.hip[i], j.knee[i]);
  const b = new Vector3().subVectors(j.foot[i], j.knee[i]);
  return a.angleTo(b) / DEG;
}

describe('rider rig', () => {
  it('stands on the board with soft knees, feet in the boots', () => {
    const r = settle({});
    for (const i of [0, 1]) {
      expect(r.joints.foot[i].distanceTo(r.joints.ankle[i])).toBeLessThan(1e-3);
      const k = kneeAngle(r, i);
      expect(k).toBeGreaterThan(120);
      expect(k).toBeLessThan(178);
    }
    expect(r.hand.touching).toBe(false);
  });

  it('flip tuck: knees pulled up tight and the board raised (like Alfred’s picture)', () => {
    const r = settle({ tuck: 1, air: 1, crouch: 0.2 });
    expect(r.joints.boardLift).toBeGreaterThan(0.28);
    for (const i of [0, 1]) {
      expect(kneeAngle(r, i)).toBeLessThan(75);
      expect(r.joints.foot[i].distanceTo(r.joints.ankle[i])).toBeLessThan(1e-3);
    }
  });

  it('deep carve: the inside hand drags in the snow on both edges, regular and switch', () => {
    for (const switchStance of [false, true]) {
      const sw = switchStance ? -1 : 1;
      for (const toe of [1, -1]) {
        const bank = toe * sw * 52 * DEG; // + = turning right
        const r = settle({ carve: 1, crouch: 0.5, bank, steer: toe * sw, switchStance });
        const label = `switch=${switchStance} toe=${toe}`;
        expect(r.hand.touching, label).toBe(true);
        // Turn left → left hand (0), turn right → right hand (1), whatever the stance.
        expect(r.hand.index, label).toBe(bank > 0 ? 1 : 0);
      }
    }
  });

  it('braking: low on the edge, feet in the boots, arms out in front (hands off the snow)', () => {
    for (const side of [1, -1]) {
      const r = settle({ brake: 1, carve: 0.4, crouch: 0.55, bank: side * 30 * DEG });
      const j = r.joints;
      for (const i of [0, 1]) {
        expect(j.foot[i].distanceTo(j.ankle[i])).toBeLessThan(1e-3);
        // Hands well away from the hips, out for balance.
        expect(j.wrist[i].distanceTo(j.hip[i])).toBeGreaterThan(0.3);
      }
      expect(r.hand.touching).toBe(false);
    }
  });

  it('a gentle turn keeps both hands up', () => {
    for (const bank of [14 * DEG, -14 * DEG]) {
      const r = settle({ carve: 0.1, bank, steer: Math.sign(bank) * 0.5 });
      expect(r.hand.touching).toBe(false);
    }
  });

  it('grabs: the hand gets to the board for every grab, regular and switch', () => {
    const grabs: GrabName[] = ['INDY', 'MELON', 'METHOD', 'NOSE', 'TAIL', 'STALEFISH'];
    for (const switchStance of [false, true]) {
      for (const grab of grabs) {
        const r = settle({ grab, grabAmount: 1, air: 1, crouch: 0.65, switchStance });
        const j = r.joints;
        const gap = Math.min(j.wrist[0].distanceTo(j.grabAt), j.wrist[1].distanceTo(j.grabAt));
        expect(gap, `${grab} switch=${switchStance}`).toBeLessThan(0.06);
      }
    }
  });

  it('wingsuit: board tucked up behind the legs where the leg wing ends', () => {
    const r = settle({ wingsuit: 1 });
    for (const i of [0, 1]) {
      expect(r.joints.ankle[i].x).toBeCloseTo(FLY_FEET.x, 5);
      expect(r.joints.ankle[i].y).toBeCloseTo(FLY_FEET.y, 5);
      expect(Math.abs(r.joints.ankle[i].z)).toBeCloseTo(RIG.footHalf, 5);
    }
  });
});
