import { describe, expect, it } from 'vitest';
import { Flight } from '../src/player/wingsuit';
import { approach, gradeLanding } from '../src/player/landing';
import { scanProximity, tierFor } from '../src/player/proximity';
import { createTerrain } from '../src/world/terrain';
import { Rider } from '../src/player/rider';
import { ColliderHash } from '../src/world/props';
import { tuning } from '../src/config/tuning';
import { Autopilot } from '../src/debug/autopilot';

const DT = 1 / 60;

describe('flight model', () => {
  it('neutral stick settles to a ~3:1 glide in the design speed range', () => {
    const f = new Flight();
    f.s = 30;
    f.gamma = -0.6;
    for (let i = 0; i < 60 * 20; i++) f.step(DT, { steer: 0, pitch: 0, tuck: false });
    const ratio = 1 / Math.tan(-f.gamma);
    expect(ratio).toBeGreaterThan(2.6);
    expect(ratio).toBeLessThan(3.4);
    const kmh = f.s * 3.6;
    expect(kmh).toBeGreaterThan(110);
    expect(kmh).toBeLessThan(220);
  });

  it('diving is faster than gliding, pulling up trades speed for height', () => {
    const run = (pitch: number, tuck = false) => {
      const f = new Flight();
      f.s = 45;
      f.gamma = -0.32;
      for (let i = 0; i < 60 * 4; i++) f.step(DT, { steer: 0, pitch, tuck });
      return f;
    };
    expect(run(-1).s).toBeGreaterThan(run(0).s);
    expect(run(-1, true).s).toBeGreaterThan(run(-1).s);
    expect(run(1).s).toBeLessThan(run(0).s);
  });

  it('banking turns the heading', () => {
    const f = new Flight();
    f.s = 45;
    for (let i = 0; i < 60; i++) f.step(DT, { steer: 1, pitch: 0, tuck: false });
    expect(f.psi).toBeGreaterThan(0.1);
  });

  it('pulling up while stalled ends in a tumble', () => {
    const f = new Flight();
    f.s = 16;
    f.gamma = 0.1;
    let tumble = false;
    for (let i = 0; i < 60 * 3 && !tumble; i++) tumble = f.step(DT, { steer: 0, pitch: 1, tuck: false });
    expect(tumble).toBe(true);
  });
});

describe('landing grade', () => {
  it('grades by speed into the slope and angle', () => {
    expect(gradeLanding(2, 5, 'groomed')).toBe('PERFECT');
    expect(gradeLanding(6, 15, 'groomed')).toBe('CLEAN');
    expect(gradeLanding(10, 30, 'groomed')).toBe('SKETCHY');
    expect(gradeLanding(20, 40, 'groomed')).toBe('BAIL');
  });
  it('powder is more forgiving than ice', () => {
    expect(gradeLanding(4.5, 13, 'powder')).toBe('PERFECT');
    expect(gradeLanding(4.5, 13, 'ice')).not.toBe('PERFECT');
  });
  it('computes speed into the slope and the angle away from the fall line', () => {
    const n = { x: 0, y: Math.cos(0.6), z: -Math.sin(0.6) }; // steep slope falling toward −Z
    const straight = approach({ x: 0, y: -15, z: -20 }, n);
    expect(straight.normalSpeed).toBeGreaterThan(0);
    expect(straight.angleDeg).toBeCloseTo(0, 3);
    const across = approach({ x: 20, y: -5, z: 0 }, n);
    expect(across.angleDeg).toBeCloseTo(90, 1);
  });
});

describe('proximity', () => {
  it('tiers match the design table', () => {
    expect(tierFor(20).tier).toBe('NONE');
    expect(tierFor(12).tier).toBe('CLOSE');
    expect(tierFor(5).multiplier).toBe(2);
    expect(tierFor(2).multiplier).toBe(4);
  });
  it('finds the ground below and warns before impact', () => {
    const t = createTerrain(5);
    const z = -100;
    const x = t.spineX(z);
    const y = t.height(x, z) + 5;
    const r = scanProximity(t, null, { x, y, z }, { x: 0, y: -20, z: -5 });
    expect(r.distance).toBeLessThan(6);
    expect(r.tier).toBe('TIGHT');
    expect(r.timeToImpact).toBeLessThan(0.5);
  });
});

describe('cliffs', () => {
  it('have a near-vertical wall of at least 20 m with powder below', () => {
    const t = createTerrain(tuning.world.seed);
    const [c] = t.cliffsBetween(-2000, 0);
    const x = t.spineX(c.z0);
    const top = t.height(x, c.z0 + 1);
    const below = t.height(x, c.z0 - c.wallEnd - 1);
    expect(top - below).toBeGreaterThan(20);
    const zl = c.z0 - (c.wallEnd + c.landEnd) / 2;
    expect(t.surface(t.spineX(zl), zl)).toBe('powder');
  });

  it('the autopilot opens the wings off the first cliff, flies and lands', () => {
    const t = createTerrain(tuning.world.seed);
    const [c] = t.cliffsBetween(-2000, 0);
    const r = new Rider(t, new ColliderHash());
    const bot = new Autopilot(t);
    r.reset(c.z0 + 80, 16);
    let deployed = false;
    let landed: string | undefined;
    for (let i = 0; i < 60 * 60 && !landed; i++) {
      r.step(DT, bot.input(r, DT));
      for (const e of r.events) {
        if (e.type === 'deploy') deployed = true;
        if (e.type === 'land' && e.grade) landed = e.grade;
      }
      r.events.length = 0;
    }
    expect(deployed).toBe(true);
    expect(landed).toBeDefined();
    expect(landed).not.toBe('BAIL');
  });
});
