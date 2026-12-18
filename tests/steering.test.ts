import { describe, expect, it } from 'vitest';
import { Rider, carveAngle, steerForAngle, wrapAngle } from '../src/player/rider';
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

describe('progressive steering', () => {
  const max = tuning.riding.maxCarveDeg * DEG;

  it('small drags turn gently, full lock turns the most', () => {
    expect(carveAngle(0)).toBe(0);
    expect(carveAngle(1)).toBeCloseTo(max, 9);
    expect(carveAngle(-1)).toBeCloseTo(-max, 9);
    // Half the stick gives clearly less than half the angle.
    expect(carveAngle(0.5)).toBeLessThan(0.4 * max);
    for (let s = 0.1; s <= 1; s += 0.1) expect(carveAngle(s)).toBeGreaterThan(carveAngle(s - 0.1));
  });

  it('steerForAngle is the inverse', () => {
    for (const s of [-1, -0.6, -0.2, 0, 0.3, 0.72, 1]) expect(steerForAngle(carveAngle(s))).toBeCloseTo(s, 9);
  });

  /** Ride 3 s with a steady stick; report the board angle, the carving flag and rebounds. */
  function hold(steer: number) {
    const r = new Rider(slope(), new ColliderHash());
    r.reset(-8, 14);
    let rebounds = 0;
    let carvingFrames = 0;
    let maxStep = 0;
    let lastStep = Infinity;
    let growing = 0;
    for (let i = 0; i < 180; i++) {
      const before = r.heading;
      r.step(DT, { steer, hold: false, released: false });
      const stepAbs = Math.abs(r.heading - before);
      maxStep = Math.max(maxStep, stepAbs);
      if (i > 30 && stepAbs > lastStep + 1e-9) growing++;
      lastStep = stepAbs;
      if (r.carving) carvingFrames++;
      rebounds += r.events.filter((e) => e.type === 'rebound').length;
      r.events.length = 0;
    }
    return { angle: wrapAngle(r.heading - r.courseHeading()), carvingFrames, rebounds, maxStep, growing, flex: r.edge.flex };
  }

  it('half stick: a gentle turn, no carve, the board stays unbent', () => {
    const h = hold(0.5);
    expect(h.angle).toBeGreaterThan(5 * DEG);
    expect(h.angle).toBeLessThan(0.4 * max);
    expect(h.carvingFrames).toBe(0);
    expect(h.flex).toBe(0);
  });

  it('full stick: a real carve that bends the board (no rebound until the edge changes)', () => {
    const h = hold(1);
    expect(h.angle).toBeGreaterThan(0.9 * max);
    expect(h.carvingFrames).toBeGreaterThan(60);
    expect(h.flex).toBeGreaterThan(tuning.carving.minFlex);
    expect(h.rebounds).toBe(0);
  });

  it('the board eases onto its angle instead of stopping dead', () => {
    const h = hold(0.8);
    expect(h.maxStep).toBeLessThanOrEqual(tuning.riding.turnRate * DT + 1e-9);
    // After the first half second the turn only slows down as it settles.
    expect(h.growing).toBe(0);
  });
});
