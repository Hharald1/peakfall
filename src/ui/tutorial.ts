// Ride School: the first run teaches the controls one at a time. Each lesson shows a tip
// until the player has actually done the move, then the next one comes up. Flying is
// taught when it happens (off the cliff), whatever lesson is up.

import type { Rider, RiderEvent, RiderInput } from '../player/rider';
import { strings } from './strings';

type LessonId = keyof typeof strings.lessons;

export interface TutorialTip {
  text: string; // '' = nothing to show
  step: number; // 1-based lesson number (0 when all done)
  total: number;
  done: boolean; // the lesson was just completed: show it ticked off
}

const ORDER: LessonId[] = ['steer', 'kick', 'brake', 'jump', 'spin', 'flip', 'grab', 'butter', 'butterSpin', 'wings', 'flare'];
const PRAISE_TIME = 1.3; // s a finished lesson stays up, ticked off

export class Tutorial {
  private readonly finished = new Set<LessonId>();
  private timer = 0; // s the current lesson's move has been held
  private left = false;
  private right = false;
  private praise = 0;
  private praised: LessonId | null = null;

  constructor(private readonly touch: boolean) {}

  /** Call once per sim step, before the rider's events are cleared. */
  step(dt: number, rider: Rider, input: RiderInput, events: readonly RiderEvent[]): void {
    if (this.praise > 0) this.praise -= dt;
    // Flying lessons count whenever they happen.
    for (const e of events) {
      if (e.type === 'deploy') this.complete('wings');
      if (e.type === 'land' && e.grade && e.grade !== 'BAIL') this.complete('flare');
    }
    const now = this.current(rider);
    if (!now) return;
    const riding = rider.mode === 'riding';
    const held = (on: boolean, seconds: number) => {
      this.timer = on ? this.timer + dt : 0;
      return this.timer >= seconds;
    };
    let ok = false;
    switch (now) {
      case 'steer':
        if (riding && input.steer < -0.5) this.left = true;
        if (riding && input.steer > 0.5) this.right = true;
        ok = this.left && this.right;
        break;
      case 'kick':
        ok = held(riding && rider.kick > 0, 0.7);
        break;
      case 'brake':
        ok = held(riding && rider.brake > 0, 0.5);
        break;
      case 'jump':
        ok = events.some((e) => e.type === 'pop');
        break;
      case 'spin':
        ok = events.some((e) => e.type === 'air' && e.result.spinDeg >= 180);
        break;
      case 'flip':
        ok = events.some((e) => e.type === 'air' && e.result.flips !== 0);
        break;
      case 'grab':
        ok = events.some((e) => e.type === 'air' && e.result.grab !== null);
        break;
      case 'butter':
        ok = held(riding && rider.press !== null, 0.6);
        break;
      case 'butterSpin':
        ok = events.some((e) => e.type === 'butter');
        break;
      default:
        break; // wings and flare: see the events above
    }
    if (ok) this.complete(now);
  }

  /** What to show right now. */
  tip(rider: Rider): TutorialTip {
    const total = ORDER.length;
    if (this.praise > 0 && this.praised) return { text: this.text(this.praised), step: ORDER.indexOf(this.praised) + 1, total, done: true };
    const now = this.current(rider);
    if (!now) return { text: strings.lessonsDone, step: 0, total, done: true };
    return { text: this.text(now), step: ORDER.indexOf(now) + 1, total, done: false };
  }

  get allDone(): boolean {
    return this.finished.size === ORDER.length;
  }

  private current(rider: Rider): LessonId | null {
    // In the air above a cliff, or flying: that's the lesson, whatever was up.
    if (rider.mode === 'air' && rider.canDeploy && !this.finished.has('wings')) return 'wings';
    if (rider.mode === 'wingsuit' && !this.finished.has('flare')) return 'flare';
    return ORDER.find((id) => !this.finished.has(id)) ?? null;
  }

  private complete(id: LessonId): void {
    if (this.finished.has(id)) return;
    this.finished.add(id);
    this.timer = 0;
    this.praise = PRAISE_TIME;
    this.praised = id;
  }

  private text(id: LessonId): string {
    const l = strings.lessons[id];
    return `${l[0]} · ${this.touch ? l[1] : l[2]}`;
  }
}
