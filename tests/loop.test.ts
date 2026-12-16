import { describe, expect, it } from 'vitest';
import { FixedLoop, SIM_DT } from '../src/core/loop';

describe('fixed loop', () => {
  it('steps at 60 Hz regardless of frame rate', () => {
    let steps = 0;
    const loop = new FixedLoop({ step: () => steps++, render: () => {} });
    for (let i = 0; i < 30; i++) loop.advance(1 / 30); // 1 s at 30 fps
    expect(steps).toBeGreaterThanOrEqual(59);
    expect(steps).toBeLessThanOrEqual(60);
  });

  it('slow motion scales simulated time', () => {
    let steps = 0;
    const loop = new FixedLoop({ step: () => steps++, render: () => {} });
    loop.timeScale = 0.5;
    for (let i = 0; i < 60; i++) loop.advance(SIM_DT);
    expect(steps).toBeGreaterThanOrEqual(29);
    expect(steps).toBeLessThanOrEqual(30);
  });
});
