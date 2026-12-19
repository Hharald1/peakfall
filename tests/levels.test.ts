import { afterAll, describe, expect, it, vi } from 'vitest';
import { createRng } from '../src/core/rng';
import { tuning } from '../src/config/tuning';
import { Autopilot } from '../src/debug/autopilot';
import { Rider } from '../src/player/rider';
import { ScoreKeeper } from '../src/tricks/scoreKeeper';
import { FREE_RIDE, LEVELS, applyLevel, finishDistance, freeRideUnlocked, isUnlocked, starsFor } from '../src/world/levels';
import { ColliderHash } from '../src/world/props';
import { createTerrain } from '../src/world/terrain';

const DT = 1 / 60;
const defaults = JSON.stringify(tuning);
afterAll(() => applyLevel(FREE_RIDE));

describe('levels', () => {
  it('free ride is the default tuning, and switching levels leaves nothing behind', () => {
    applyLevel(LEVELS.find((l) => l.id === 'dusk-drop')!);
    expect(tuning.world.slopeDeg).toBe(25);
    applyLevel(FREE_RIDE);
    expect(JSON.stringify(tuning)).toBe(defaults);
  });

  it('every level has its own mountain and rising star goals', () => {
    expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length);
    expect(new Set(LEVELS.map((l) => l.patch.world.seed)).size).toBe(LEVELS.length);
    for (const l of LEVELS) {
      expect(l.stars[1]).toBeGreaterThan(l.stars[0]);
      expect(starsFor(l, 0)).toBe(1);
      expect(starsFor(l, l.stars[0])).toBe(2);
      expect(starsFor(l, l.stars[1])).toBe(3);
    }
  });

  it('unlocks in order', () => {
    const none = { stars: {}, best: {} };
    expect(isUnlocked(0, none)).toBe(true);
    expect(LEVELS[0].tutorial).toBe(true);
    expect(isUnlocked(1, none)).toBe(true); // Ride School is optional
    expect(isUnlocked(2, none)).toBe(false);
    expect(freeRideUnlocked(none)).toBe(false);
    const one = { stars: { 'first-tracks': 1 }, best: {} };
    expect(isUnlocked(2, one)).toBe(true);
    expect(isUnlocked(3, one)).toBe(false);
    expect(freeRideUnlocked(one)).toBe(true);
  });

  for (const level of LEVELS) {
    it(`${level.name}: the finish is on rideable snow and the bot gets there`, () => {
      applyLevel(level);
      vi.spyOn(Math, 'random').mockImplementation(createRng(7)); // the bot's whims, the same every run
      const terrain = createTerrain(tuning.world.seed);
      const finish = finishDistance(level, terrain, -8);
      expect(finish).toBeGreaterThanOrEqual(level.length);
      expect(finish).toBeLessThan(level.length + 700);
      const z = -8 - finish;
      // Not on a cliff or its landing slope, and a sane slope under the line.
      expect(terrain.cliffsBetween(z - 5, z + 5).filter((c) => z < c.z0 + 60 && z > c.z0 - c.runEnd)).toHaveLength(0);
      expect(terrain.normal(terrain.spineX(z), z).y).toBeGreaterThan(0.8);

      const rider = new Rider(terrain, new ColliderHash());
      const bot = new Autopilot(terrain);
      const score = new ScoreKeeper();
      rider.reset(-8, 8);
      let steps = 0;
      const crashes: string[] = [];
      while (rider.distance < finish && steps < 60 * 420) {
        rider.step(DT, bot.input(rider, DT));
        score.step(DT, rider, rider.events);
        for (const e of rider.events) if (e.type === 'crash') crashes.push(`${e.reason}@${Math.round(rider.distance)}`);
        rider.events.length = 0;
        steps++;
      }
      vi.restoreAllMocks();
      score.combo.bank();
      console.log(`${level.name}: ${Math.round(finish)} m in ${Math.round(steps / 60)} s, ${rider.crashes} crashes, bot score ${score.combo.banked} ${crashes.join(' ')}`);
      expect(rider.distance).toBeGreaterThanOrEqual(finish);
      expect(rider.crashes).toBeLessThan(15);
    });
  }
});
