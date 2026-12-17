import { describe, expect, it } from 'vitest';
import { trickName } from '../src/tricks/naming';
import { Combo, airTrickPoints, spinValue, grabValue } from '../src/tricks/scoring';

const base = { switchTakeoff: false, spinDeg: 0, spinSide: 'BACKSIDE' as const, flips: 0, flipDir: 'BACK' as const, grab: null };

describe('trick names', () => {
  it('builds names like the design examples', () => {
    expect(trickName({ ...base, switchTakeoff: true, spinDeg: 900, grab: 'MELON' })).toBe('SWITCH BACKSIDE 900 MELON');
    expect(trickName({ ...base, flips: 2, flipDir: 'BACK', grab: 'INDY' })).toBe('DOUBLE BACKFLIP INDY');
    expect(trickName({ ...base, spinDeg: 360, spinSide: 'FRONTSIDE' })).toBe('FRONTSIDE 360');
    expect(trickName({ ...base, flips: 1, flipDir: 'FRONT' })).toBe('FRONTFLIP');
    expect(trickName({ ...base, grab: 'STALEFISH' })).toBe('STALEFISH');
  });
  it('plain air has no name', () => {
    expect(trickName(base)).toBe('');
  });
});

describe('trick values', () => {
  it('uses the design table', () => {
    expect(spinValue(180)).toBe(100);
    expect(spinValue(720)).toBe(700);
    expect(spinValue(1440)).toBe(2400);
    expect(grabValue(0.1)).toBe(150);
    expect(grabValue(2)).toBe(450); // tweak capped at +300
  });
  it('adds spin, flips and grab, +20 % for a switch landing', () => {
    const t = { ...base, spinDeg: 360, flips: 1, grab: 'INDY' as const };
    expect(airTrickPoints(t, 0, false)).toBe(250 + 600 + 150);
    expect(airTrickPoints(t, 0, true)).toBe(Math.round((250 + 600 + 150) * 1.2));
  });
});

describe('combo', () => {
  it('multiplier counts different trick types', () => {
    const c = new Combo();
    c.add('BACKSIDE 360', 'spin', 250);
    c.add('INDY', 'grab', 150);
    c.add('BACKSIDE 360', 'spin', 250);
    expect(c.multiplier).toBe(2);
    expect(c.pot).toBe(250 + 150 + 125); // repeat worth 50 %
  });
  it('repeats decay 100 → 50 → 25 → 10 %', () => {
    const c = new Combo();
    const got = [1, 2, 3, 4, 5].map(() => c.add('FRONTSIDE 180', 'spin', 100));
    expect(got).toEqual([100, 50, 25, 10, 10]);
  });
  it('banks pot × multiplier after 2.5 s of plain riding', () => {
    const c = new Combo();
    c.add('BACKSIDE 360', 'spin', 250);
    c.add('MELON', 'grab', 150);
    for (let i = 0; i < 60; i++) c.update(1 / 60, false); // in the air: timer paused
    expect(c.active).toBe(true);
    for (let i = 0; i < 60 * 2.6; i++) c.update(1 / 60, true);
    expect(c.active).toBe(false);
    expect(c.banked).toBe(800);
    expect(c.events.some((e) => e.type === 'bank' && e.amount === 800)).toBe(true);
  });
  it('a crash loses the pot but keeps banked points', () => {
    const c = new Combo();
    c.add('INDY', 'grab', 150);
    c.bank();
    c.add('BACKFLIP', 'flip', 600);
    c.lose();
    expect(c.banked).toBe(150);
    expect(c.pot).toBe(0);
  });
  it('continuous tricks add live points and keep the timer full', () => {
    const c = new Combo();
    c.begin('50-50', 'rail');
    c.addLive(100);
    for (let i = 0; i < 60; i++) {
      c.update(1 / 60, true);
      c.keepAlive();
    }
    expect(c.active).toBe(true);
    expect(c.pot).toBe(100);
  });
});
