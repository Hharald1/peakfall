import { describe, expect, it } from 'vitest';
import { Rider, type RiderEvent, type RiderInput } from '../src/player/rider';
import { ColliderHash } from '../src/world/props';
import type { TerrainSampler } from '../src/world/terrain';
import type { Rail } from '../src/world/course';
import { ScoreKeeper } from '../src/tricks/scoreKeeper';

const DT = 1 / 60;
function slope(deg = 12, rails: Rail[] = []): TerrainSampler {
  const s = Math.tan((deg * Math.PI) / 180);
  const len = Math.hypot(s, 1);
  return {
    height: (_x, z) => z * s,
    normal: (_x, _z, out = { x: 0, y: 0, z: 0 }) => Object.assign(out, { x: 0, y: 1 / len, z: -s / len }),
    surface: () => 'groomed',
    spineX: () => 0,
    cliffsBetween: () => [],
    kickersBetween: () => [],
    railsBetween: (zMin, zMax) => rails.filter((r) => r.z0 >= zMin && r.z1 <= zMax),
  };
}

/** Run a script of inputs; returns all events. */
function run(r: Rider, steps: number, input: (i: number, r: Rider) => Partial<RiderInput>, keeper?: ScoreKeeper): RiderEvent[] {
  const all: RiderEvent[] = [];
  for (let i = 0; i < steps; i++) {
    r.step(DT, { steer: 0, hold: false, released: false, ...input(i, r) });
    keeper?.step(DT, r, r.events);
    all.push(...r.events);
    r.events.length = 0;
  }
  return all;
}

/** Charge 1 s, ollie, then `air` inputs while airborne. */
function ollieWith(air: (i: number, r: Rider) => Partial<RiderInput>) {
  let popAt = -1;
  return (i: number, r: Rider): Partial<RiderInput> => {
    if (i < 60) return { hold: true };
    if (i === 60) return { released: true };
    if (r.mode === 'air') {
      if (popAt < 0) popAt = i;
      return air(i - popAt, r);
    }
    return {};
  };
}

describe('air tricks', () => {
  it('two swipes = a 360 that lands and scores', () => {
    const r = new Rider(slope(4), new ColliderHash());
    r.reset(-8, 10);
    const keeper = new ScoreKeeper();
    const ev = run(r, 200, ollieWith((i) => (i === 1 || i === 3 ? { spin: 1 } : {})), keeper);
    const air = ev.find((e) => e.type === 'air');
    expect(air && air.type === 'air' && air.result.spinDeg).toBe(360);
    expect(ev.some((e) => e.type === 'crash')).toBe(false);
    expect(keeper.combo.pot).toBe(250);
  });

  it('one swipe = a 180 that lands switch', () => {
    const r = new Rider(slope(4), new ColliderHash());
    r.reset(-8, 10);
    const ev = run(r, 200, ollieWith((i) => (i === 1 ? { spin: -1 } : {})));
    const air = ev.find((e) => e.type === 'air');
    expect(air?.type === 'air' && air.result.landedSwitch).toBe(true);
    expect(r.switchStance).toBe(true);
  });

  it('a grab released before landing scores; held through landing crashes', () => {
    const ok = new Rider(slope(4), new ColliderHash());
    ok.reset(-8, 10);
    const ev1 = run(ok, 200, ollieWith((i) => (i > 2 && i < 30 ? { hold: true, grabDir: 'left' } : {})));
    const air = ev1.find((e) => e.type === 'air');
    expect(air?.type === 'air' && air.result.grab).toBe('MELON');

    const bad = new Rider(slope(4), new ColliderHash());
    bad.reset(-8, 10);
    const ev2 = run(bad, 200, ollieWith((i) => (i > 2 ? { hold: true } : {})));
    expect(ev2.some((e) => e.type === 'crash' && e.reason === 'grab')).toBe(true);
  });

  it('a half-done flip crashes', () => {
    const r = new Rider(slope(4), new ColliderHash());
    r.reset(-8, 10);
    // Land mid-flip by flipping only just before touchdown.
    const ev = run(r, 200, ollieWith((i, rr) => (rr.vel.y < -3 && i < 200 ? { flip: 1 } : {})));
    expect(ev.some((e) => e.type === 'crash' && e.reason === 'flip')).toBe(true);
  });
});

describe('rails', () => {
  it('riding into a rail grinds it, scores, and rides off the end', () => {
    const s = Math.tan((12 * Math.PI) / 180);
    const rail: Rail = { index: 1, kind: 'rail', x0: 0, z0: -20, x1: 0, z1: -34, y0: -20 * s + 0.7, y1: -34 * s + 0.7, length: 14 };
    const r = new Rider(slope(12, [rail]), new ColliderHash());
    r.reset(-8, 9);
    const keeper = new ScoreKeeper();
    const ev = run(r, 240, (_i, rr) => ({ steer: rr.mode === 'grinding' ? rr.grind.balance * 0.6 : 0 }), keeper);
    expect(ev.some((e) => e.type === 'grind')).toBe(true);
    expect(ev.some((e) => e.type === 'grindEnd' && e.clean)).toBe(true);
    expect(ev.some((e) => e.type === 'crash')).toBe(false);
    expect(keeper.combo.banked + keeper.combo.pot).toBeGreaterThan(50);
  });

  it('not balancing makes you fall off', () => {
    const s = Math.tan((5 * Math.PI) / 180);
    const rail: Rail = { index: 2, kind: 'box', x0: 0, z0: -20, x1: 0, z1: -80, y0: -20 * s + 0.7, y1: -80 * s + 0.7, length: 60 };
    const r = new Rider(slope(5, [rail]), new ColliderHash());
    r.reset(-8, 9);
    const ev = run(r, 60 * 10, () => ({}));
    expect(ev.some((e) => e.type === 'crash' && e.reason === 'rail')).toBe(true);
  });
});

describe('presses', () => {
  it('a nose press keeps the combo alive and adds points', () => {
    const r = new Rider(slope(10), new ColliderHash());
    r.reset(-8, 10);
    const keeper = new ScoreKeeper();
    keeper.combo.add('INDY', 'INDY', 150);
    run(r, 60 * 4, () => ({ hold: true, press: 'nose' }), keeper);
    expect(keeper.combo.active).toBe(true);
    expect(keeper.combo.pot).toBeGreaterThan(150 + 100);
  });

  it('steering in a press spins the board on the snow: a butter', () => {
    const r = new Rider(slope(10), new ColliderHash());
    r.reset(-8, 10);
    const keeper = new ScoreKeeper();
    // Full stick for 1.2 s: a butter 360. He keeps sliding straight down the hill.
    const ev = run(r, 72, () => ({ hold: true, press: 'tail', steer: 1 }), keeper);
    const turns = ev.flatMap((e) => (e.type === 'butter' ? [e.degrees] : []));
    expect(turns).toEqual([180, 360]);
    expect(Math.abs(r.pos.x)).toBeLessThan(0.5);
    expect(Math.abs(r.butter)).toBeLessThanOrEqual(Math.PI / 2);
    expect(keeper.combo.pot).toBeGreaterThan(250 + 500);
    // Let go (thumb still down, no drag): the board swings back in line, no crash.
    const after = run(r, 60, () => ({ hold: true }));
    expect(r.butter).toBe(0);
    expect(after.some((e) => e.type === 'crash')).toBe(false);
    expect(r.mode).toBe('riding');
  });

  it('half a butter leaves him riding switch, and no stick means no spin', () => {
    const r = new Rider(slope(10), new ColliderHash());
    r.reset(-8, 10);
    run(r, 34, () => ({ hold: true, press: 'tail', steer: 1 }));
    run(r, 60, () => ({ hold: true }));
    expect(r.switchStance).toBe(true);
    const still = new Rider(slope(10), new ColliderHash());
    still.reset(-8, 10);
    const ev = run(still, 120, () => ({ hold: true, press: 'nose' }));
    expect(still.butter).toBe(0);
    expect(ev.some((e) => e.type === 'butter')).toBe(false);
  });

  it('jumping out of a butter comes round in the air and lands', () => {
    const r = new Rider(slope(10), new ColliderHash());
    r.reset(-8, 12);
    run(r, 20, () => ({ hold: true, press: 'tail', steer: 1 }));
    const ev = run(r, 60 * 3, (i) => ({ released: i === 0 }));
    expect(ev.some((e) => e.type === 'pop')).toBe(true);
    expect(ev.some((e) => e.type === 'crash')).toBe(false);
    expect(r.mode).toBe('riding');
  });
});
