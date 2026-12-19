// Turns what the rider does into points: landed air tricks, grinds, presses,
// wingsuit proximity and flares all feed one combo.

import { tuning } from '../config/tuning';
import type { Rider, RiderEvent } from '../player/rider';
import { trickName } from './naming';
import { Combo, airTrickPoints } from './scoring';

interface Live {
  name: string;
  factor: number;
}

export class ScoreKeeper {
  readonly combo = new Combo();
  private grind: Live | null = null;
  private press: Live | null = null;
  private prox: Live | null = null;

  /** Call once per sim step with that step's rider events (before they are cleared). */
  step(dt: number, r: Rider, events: readonly RiderEvent[]): void {
    const s = tuning.score;
    const c = this.combo;
    for (const e of events) {
      switch (e.type) {
        case 'air': {
          const t = e.result;
          const name = trickName(t);
          if (name) {
            c.add(name, name, airTrickPoints(t, t.grabTime, t.landedSwitch));
          } else if (t.airTime > tuning.tricks.airPointsAfter) {
            c.add('BIG AIR', 'BIG AIR', Math.round(t.airTime * tuning.tricks.airPointsPerSecond));
          }
          break;
        }
        case 'grind':
          this.grind = { name: e.name, factor: c.begin(e.name, e.name) };
          break;
        case 'grindEnd':
          this.grind = null;
          break;
        case 'deploy':
          this.prox = null;
          break;
        case 'land':
          if (e.grade === 'PERFECT') c.add('PERFECT FLARE', 'PERFECT FLARE', s.perfectFlare);
          this.prox = null;
          break;
        case 'butter':
          c.add(`BUTTER ${e.degrees}`, 'BUTTER', s.butter * (e.degrees / 180));
          break;
        case 'crash':
          this.grind = this.press = this.prox = null;
          c.lose();
          break;
      }
    }

    if (r.mode === 'grinding' && this.grind) c.addLive(s.rail * this.grind.factor * dt);

    if (r.press) {
      // (In a butter spin the pressed end swaps between nose and tail: still the same press.)
      if (!this.press) {
        const name = r.press === 'nose' ? 'NOSE BUTTER' : 'TAIL BUTTER';
        this.press = { name, factor: c.begin(name, name) };
      }
      c.addLive(s.press * this.press.factor * dt);
    } else {
      this.press = null;
    }

    if (r.mode === 'wingsuit' && r.prox.multiplier > 0) {
      if (!this.prox) this.prox = { name: 'PROXIMITY', factor: c.begin('PROXIMITY', 'PROXIMITY') };
      c.addLive(s.proximity * r.prox.multiplier * this.prox.factor * dt);
    }

    const busy = r.mode === 'air' || r.mode === 'grinding' || r.mode === 'wingsuit' || r.press !== null;
    if (busy) c.keepAlive();
    c.update(dt, r.mode === 'riding' && !r.press);
  }

  get total(): number {
    return this.combo.banked;
  }
}
