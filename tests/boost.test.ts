import { describe, expect, it } from 'vitest';
import { Rider, type RiderEvent } from '../src/player/rider';
import { ColliderHash } from '../src/world/props';
import type { TerrainSampler } from '../src/world/terrain';
import { tuning } from '../src/config/tuning';

const DT = 1 / 60;
function slope(deg = 12): TerrainSampler {
  const s = Math.tan((deg * Math.PI) / 180);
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

/** Ride with a steer script; returns events and speed right before/after the first boost. */
function ride(seconds: number, steer: (t: number) => number) {
  const r = new Rider(slope(), new ColliderHash());
  r.reset(-8, 14);
  const events: RiderEvent[] = [];
  let before = 0;
  let after = 0;
  let boostAt = -1;
  for (let i = 0; i < seconds * 60; i++) {
    const t = i * DT;
    const v = r.speed;
    r.step(DT, { steer: steer(t), hold: false, released: false });
    for (const e of r.events) {
      events.push(e);
      if (e.type === 'boost' && boostAt < 0) {
        boostAt = i;
        before = v;
      }
    }
    if (boostAt >= 0 && i === boostAt + Math.round(tuning.boost.time * 60) + 1) after = r.speed;
    r.events.length = 0;
  }
  return { r, events, before, after };
}

describe('carve boost', () => {
  it('charges while a deep carve is held and boosts on the edge change', () => {
    const { events, before, after } = ride(4, (t) => (t < 2.5 ? 1 : -1));
    const charges = events.filter((e) => e.type === 'charge').map((e) => (e as { level: number }).level);
    expect(charges.slice(0, 2)).toEqual([1, 2]);
    const boost = events.find((e) => e.type === 'boost') as { level: number } | undefined;
    expect(boost?.level).toBeGreaterThanOrEqual(2);
    expect(after - before).toBeGreaterThan(2);
  });

  it('gives nothing for a short wiggle', () => {
    const { events } = ride(3, (t) => (Math.floor(t / 0.4) % 2 ? 1 : -1));
    expect(events.some((e) => e.type === 'boost')).toBe(false);
  });

  it('gives nothing when riding straight', () => {
    const { events } = ride(3, () => 0);
    expect(events.some((e) => e.type === 'charge' || e.type === 'boost')).toBe(false);
  });

  it('S-carving with boosts is faster than without', () => {
    const sc = (t: number) => (Math.floor(t / 1.6) % 2 ? 1 : -1);
    const withBoost = ride(12, sc).r;
    const saved = tuning.boost.speeds;
    tuning.boost.speeds = [0, 0, 0];
    const without = ride(12, sc).r;
    tuning.boost.speeds = saved;
    const straight = ride(12, () => 0).r;
    console.log('speeds: straight', straight.speed.toFixed(1), 'carve', without.speed.toFixed(1), 'carve+boost', withBoost.speed.toFixed(1));
    expect(withBoost.speed).toBeGreaterThan(without.speed + 2);
  });
});
