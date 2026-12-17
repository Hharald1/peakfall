import { describe, expect, it } from 'vitest';
import { Rider } from '../src/player/rider';
import { ColliderHash } from '../src/world/props';
import type { TerrainSampler } from '../src/world/terrain';
import { tuning } from '../src/config/tuning';

const DT = 1 / 60;
/** A plain slope going down toward −Z. */
function plainSlope(deg = 21): TerrainSampler {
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

const idle = { steer: 0, hold: false, released: false };

describe('rider physics', () => {
  it('accelerates down the slope and stays on the snow', () => {
    const r = new Rider(plainSlope(), new ColliderHash());
    r.reset(-8, 2);
    for (let i = 0; i < 60 * 8; i++) r.step(DT, idle);
    expect(r.mode).toBe('riding');
    const kmh = r.speed * 3.6;
    expect(kmh).toBeGreaterThan(45);
    expect(kmh).toBeLessThan(80);
  });

  it('goes faster in a tuck', () => {
    const run = (hold: boolean) => {
      const r = new Rider(plainSlope(), new ColliderHash());
      r.reset(-8, 10);
      for (let i = 0; i < 60 * 15; i++) r.step(DT, { steer: 0, hold, released: false });
      return r.speed;
    };
    expect(run(true)).toBeGreaterThan(run(false) * 1.2);
    expect(run(true) * 3.6).toBeLessThan(110);
  });

  it('ollie height is within the design range', () => {
    for (const hold of [0, 60]) {
      const r = new Rider(plainSlope(0.0001), new ColliderHash());
      r.reset(-8, 0.5);
      for (let i = 0; i < hold; i++) r.step(DT, { steer: 0, hold: true, released: false });
      r.step(DT, { steer: 0, hold: false, released: true });
      expect(r.mode).toBe('air');
      let peak = 0;
      for (let i = 0; i < 120 && r.mode === 'air'; i++) {
        r.step(DT, idle);
        peak = Math.max(peak, r.pos.y);
      }
      expect(r.mode).toBe('riding');
      expect(peak).toBeGreaterThan(tuning.riding.ollieMinHeight * 0.85);
      expect(peak).toBeLessThan(tuning.riding.ollieMaxHeight * 1.1);
    }
  });

  it('steering turns the board', () => {
    const r = new Rider(plainSlope(), new ColliderHash());
    r.reset(-8, 12);
    for (let i = 0; i < 30; i++) r.step(DT, { steer: 1, hold: false, released: false });
    expect(r.heading).toBeGreaterThan(0.3);
    expect(r.vel.x).toBeGreaterThan(0); // turning right moves toward +X
  });

  it('max steering: full lock never turns the board across or up the hill', () => {
    const r = new Rider(plainSlope(), new ColliderHash());
    r.reset(-8, 12);
    const max = (tuning.riding.maxCarveDeg * Math.PI) / 180;
    for (let i = 0; i < 60 * 10; i++) {
      r.step(DT, { steer: 1, hold: false, released: false });
      expect(Math.abs(r.heading)).toBeLessThanOrEqual(max + 1e-6);
    }
    expect(r.mode).toBe('riding');
    expect(r.vel.z).toBeLessThan(0); // still going downhill
    expect(r.speed).toBeGreaterThan(5);
    // Let go: the board swings back toward straight down.
    for (let i = 0; i < 60; i++) r.step(DT, idle);
    expect(Math.abs(r.heading)).toBeLessThan(0.1);
  });

  it('crashes into a tree and respawns', () => {
    const colliders = new ColliderHash();
    colliders.add({ kind: 'tree', x: 0, y: -30 * Math.tan((21 * Math.PI) / 180), z: -30, scale: 1, rot: 0, radius: 1 });
    const r = new Rider(plainSlope(), colliders);
    r.reset(-8, 12);
    let crashed = false;
    let respawned = false;
    for (let i = 0; i < 60 * 5; i++) {
      r.step(DT, idle);
      if (r.mode === 'crashed') crashed = true;
      if (r.events.some((e) => e.type === 'respawn')) respawned = true;
      r.events.length = 0;
    }
    expect(crashed).toBe(true);
    expect(r.crashes).toBeGreaterThan(0);
    expect(respawned).toBe(true);
  });
});
