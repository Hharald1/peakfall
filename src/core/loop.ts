// Fixed 60 Hz simulation with interpolated rendering and time scaling (slow-mo).

export const SIM_DT = 1 / 60;
const MAX_FRAME = 0.25; // never simulate more than this per frame (tab switches, hitches)

export interface LoopCallbacks {
  /** One fixed simulation step of SIM_DT seconds. */
  step(dt: number): void;
  /** Render with alpha in [0,1) = progress toward the next sim step. realDt is unscaled frame time. */
  render(alpha: number, realDt: number): void;
}

export class FixedLoop {
  timeScale = 1;
  private acc = 0;
  private last = -1;
  private raf = 0;
  private running = false;

  constructor(private readonly cb: LoopCallbacks) {}

  /** Advance by a frame of `frameSeconds` real time. Exposed for tests. */
  advance(frameSeconds: number): number {
    const dt = Math.min(Math.max(frameSeconds, 0), MAX_FRAME) * this.timeScale;
    this.acc += dt;
    let steps = 0;
    while (this.acc >= SIM_DT) {
      this.cb.step(SIM_DT);
      this.acc -= SIM_DT;
      steps++;
    }
    return steps;
  }

  get alpha(): number {
    return this.acc / SIM_DT;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = -1;
    const tick = (now: number) => {
      if (!this.running) return;
      const realDt = this.last < 0 ? SIM_DT : (now - this.last) / 1000;
      this.last = now;
      this.advance(realDt);
      this.cb.render(this.alpha, Math.min(realDt, MAX_FRAME));
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  get isRunning(): boolean {
    return this.running;
  }
}
