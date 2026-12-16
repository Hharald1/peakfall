// Touch + keyboard → abstract actions.
// Left half: floating steer stick (where you put the thumb is the center).
// Right half: hold = tuck/charge, release = ollie.

export interface InputState {
  steer: number;
  hold: boolean;
  released: boolean; // consumed once per sim step via consumeRelease()
}

const STEER_RANGE_PX = 70; // thumb travel for full steer

export class Input {
  steer = 0;
  hold = false;
  private releasePending = false;
  private steerId: number | null = null;
  private steerOrigin = 0;
  private holdIds = new Set<number>();
  private keys = new Set<string>();
  private touchCount = 0;
  /** Called for gestures the game handles outside riding (tap to start, three-finger tap). */
  onTap: (() => void) | null = null;
  onThreeFingerTap: (() => void) | null = null;
  onKey: ((code: string) => void) | null = null;
  /** Visual feedback for the steer stick (origin x, current x) or null when released. */
  onStick: ((origin: number, y: number, current: number) => void) | null = null;

  constructor(private readonly el: HTMLElement) {
    el.addEventListener('pointerdown', this.down, { passive: false });
    el.addEventListener('pointermove', this.move, { passive: false });
    el.addEventListener('pointerup', this.up, { passive: false });
    el.addEventListener('pointercancel', this.up, { passive: false });
    el.addEventListener('touchstart', this.touchStart, { passive: false });
    el.addEventListener('touchend', this.touchEnd, { passive: false });
    window.addEventListener('keydown', this.keyDown);
    window.addEventListener('keyup', this.keyUp);
    window.addEventListener('blur', () => this.clear());
  }

  private down = (e: PointerEvent) => {
    e.preventDefault();
    this.onTap?.();
    const leftSide = e.clientX < window.innerWidth / 2;
    if (leftSide && this.steerId === null) {
      this.steerId = e.pointerId;
      this.steerOrigin = e.clientX;
      this.onStick?.(e.clientX, e.clientY, e.clientX);
    } else if (!leftSide) {
      this.holdIds.add(e.pointerId);
    }
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      // synthetic events in tests can't be captured
    }
  };

  private move = (e: PointerEvent) => {
    if (e.pointerId !== this.steerId) return;
    e.preventDefault();
    let dx = e.clientX - this.steerOrigin;
    // Floating stick: drag the origin along if the thumb goes past the range.
    if (Math.abs(dx) > STEER_RANGE_PX) {
      this.steerOrigin = e.clientX - Math.sign(dx) * STEER_RANGE_PX;
      dx = Math.sign(dx) * STEER_RANGE_PX;
    }
    this.steer = dx / STEER_RANGE_PX;
    this.onStick?.(this.steerOrigin, e.clientY, e.clientX);
  };

  private up = (e: PointerEvent) => {
    if (e.pointerId === this.steerId) {
      this.steerId = null;
      this.steer = 0;
      this.onStick?.(-1, 0, -1);
    }
    if (this.holdIds.delete(e.pointerId) && this.holdIds.size === 0) this.releasePending = true;
  };

  private touchStart = (e: TouchEvent) => {
    e.preventDefault(); // no double-tap zoom, no callouts
    this.touchCount = Math.max(this.touchCount, e.touches.length);
    if (e.touches.length === 3) this.onThreeFingerTap?.();
  };

  private touchEnd = (e: TouchEvent) => {
    e.preventDefault();
    if (e.touches.length === 0) this.touchCount = 0;
  };

  private keyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    this.keys.add(e.code);
    if (e.code === 'Space') e.preventDefault();
    if (e.code === 'F1') e.preventDefault();
    this.onKey?.(e.code);
    this.onTap?.();
  };

  private keyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'KeyS') this.releasePending = true;
  };

  private clear() {
    this.keys.clear();
    this.holdIds.clear();
    this.steerId = null;
    this.steer = 0;
  }

  /** Current steer from touch or keys. */
  read(): { steer: number; hold: boolean } {
    let steer = this.steer;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) steer -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) steer += 1;
    const hold = this.holdIds.size > 0 || this.keys.has('Space') || this.keys.has('ArrowDown') || this.keys.has('KeyS');
    return { steer: Math.max(-1, Math.min(1, steer)), hold };
  }

  /** True once after the hold ends. */
  consumeRelease(): boolean {
    const r = this.releasePending;
    this.releasePending = false;
    return r;
  }
}
