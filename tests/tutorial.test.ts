import { describe, expect, it } from 'vitest';
import type { Rider, RiderEvent, RiderInput } from '../src/player/rider';
import { Tutorial } from '../src/ui/tutorial';

const DT = 1 / 60;
const base: RiderInput = { steer: 0, hold: false, released: false };
const rider = (over: Partial<Rider> = {}) => ({ mode: 'riding', kick: 0, brake: 0, press: null, canDeploy: false, ...over }) as Rider;

describe('Ride School', () => {
  it('moves on only when the move has been done', () => {
    const t = new Tutorial(true);
    const r = rider();
    t.step(DT, r, base, []);
    expect(t.tip(r)).toMatchObject({ step: 1, done: false });
    expect(t.tip(r).text).toContain('STEER');
    t.step(DT, r, { ...base, steer: -1 }, []);
    expect(t.tip(r).step).toBe(1); // one side isn't enough
    t.step(DT, r, { ...base, steer: 1 }, []);
    expect(t.tip(r)).toMatchObject({ step: 1, done: true }); // ticked off for a moment
    for (let i = 0; i < 120; i++) t.step(DT, r, base, []);
    expect(t.tip(r).text).toContain('KICK');
    const kicking = rider({ kick: 1 });
    for (let i = 0; i < 30; i++) t.step(DT, kicking, base, []);
    expect(t.tip(kicking).done).toBe(false); // has to be held a moment
    for (let i = 0; i < 30; i++) t.step(DT, kicking, base, []);
    expect(t.tip(kicking).done).toBe(true);
  });

  it('teaches flying when it happens, whatever lesson is up', () => {
    const t = new Tutorial(false);
    const high = rider({ mode: 'air', canDeploy: true });
    t.step(DT, high, base, []);
    expect(t.tip(high).text).toContain('WINGSUIT');
    expect(t.tip(high).text).toContain('press E'); // keyboard wording
    t.step(DT, high, base, [{ type: 'deploy', first: true } as RiderEvent]);
    const flying = rider({ mode: 'wingsuit' });
    for (let i = 0; i < 120; i++) t.step(DT, flying, base, []);
    expect(t.tip(flying).text).toContain('LAND');
    const back = rider();
    for (let i = 0; i < 120; i++) t.step(DT, back, base, []);
    expect(t.tip(back).text).toContain('STEER'); // back to where he was
    expect(t.allDone).toBe(false);
  });
});
