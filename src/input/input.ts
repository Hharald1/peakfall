// Touch + keyboard → abstract actions.
// Left half: floating steer stick (where you put the thumb is the center);
// pull it back (down the screen) to brake.
// Right half: hold = tuck/charge, release = ollie.

import { tuning } from '../config/tuning';

export interface InputState {
  steer: number;
  hold: boolean;
  released: boolean; // consumed once per sim step via consumeRelease()
}

export const STEER_RANGE_PX = 80; // thumb travel for full steer

const SWIPE_MIN_PX = 45;
const SWIPE_MAX_MS = 350;
const SPREAD_PX = 70;

export type Swipe = 'up' | 'down' | 'left' | 'right';
export type GrabDir = 'none' | 'up' | 'down' | 'left' | 'right' | 'diag';
const DRAG_PX = 28; // thumb drag that picks a grab or a press

export class Input {
  steer = 0;
  pitch = 0; // left thumb vertical: up = pull up (+1), down = dive (−1)
  hold = false;
  private releasePending = false;
  private steerId: number | null = null;
  private steerOrigin = 0;
  private steerOriginY = 0;
  private steerPos = { x: 0, y: 0 };
  private holdStart = new Map<number, { x: number; y: number; t: number }>();
  private holdPos = new Map<number, { x: number; y: number }>();
  private spreadStart = -1;
  private swipes: Swipe[] = [];
  private spreadPending = false;
  private holdIds = new Set<number>();
  private keys = new Set<string>();
  private touchCount = 0;
  /** Called for gestures the game handles outside riding (tap to start, three-finger tap). */
  onTap: (() => void) | null = null;
  onThreeFingerTap: (() => void) | null = null;
  onKey: ((code: string) => void) | null = null;
  /** Visual feedback for the steer stick: its center and the thumb (originX < 0 when released). */
  onStick: ((originX: number, originY: number, x: number, y: number) => void) | null = null;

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
      this.steerOriginY = e.clientY;
      this.steerPos = { x: e.clientX, y: e.clientY };
      this.onStick?.(e.clientX, e.clientY, e.clientX, e.clientY);
    } else if (!leftSide) {
      this.holdIds.add(e.pointerId);
      this.holdStart.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
      this.holdPos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    this.checkSpreadStart();
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      // synthetic events in tests can't be captured
    }
  };

  private move = (e: PointerEvent) => {
    if (this.holdPos.has(e.pointerId)) {
      this.holdPos.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.checkSpread();
      return;
    }
    if (e.pointerId !== this.steerId) return;
    e.preventDefault();
    this.steerPos = { x: e.clientX, y: e.clientY };
    this.checkSpread();
    let dy = e.clientY - this.steerOriginY;
    if (Math.abs(dy) > STEER_RANGE_PX) {
      this.steerOriginY = e.clientY - Math.sign(dy) * STEER_RANGE_PX;
      dy = Math.sign(dy) * STEER_RANGE_PX;
    }
    this.pitch = -dy / STEER_RANGE_PX;
    let dx = e.clientX - this.steerOrigin;
    // Floating stick: drag the origin along if the thumb goes past the range.
    if (Math.abs(dx) > STEER_RANGE_PX) {
      this.steerOrigin = e.clientX - Math.sign(dx) * STEER_RANGE_PX;
      dx = Math.sign(dx) * STEER_RANGE_PX;
    }
    this.steer = dx / STEER_RANGE_PX;
    this.onStick?.(this.steerOrigin, this.steerOriginY, e.clientX, e.clientY);
  };

  private up = (e: PointerEvent) => {
    if (e.pointerId === this.steerId) {
      this.steerId = null;
      this.steer = 0;
      this.pitch = 0;
      this.onStick?.(-1, 0, 0, 0);
    }
    const start = this.holdStart.get(e.pointerId);
    if (start) {
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      const quick = performance.now() - start.t < SWIPE_MAX_MS;
      if (quick && Math.max(Math.abs(dx), Math.abs(dy)) > SWIPE_MIN_PX) {
        this.swipes.push(Math.abs(dy) > Math.abs(dx) ? (dy < 0 ? 'up' : 'down') : dx < 0 ? 'left' : 'right');
      }
      this.holdStart.delete(e.pointerId);
      this.holdPos.delete(e.pointerId);
    }
    if (this.holdIds.delete(e.pointerId) && this.holdIds.size === 0) this.releasePending = true;
    this.spreadStart = -1;
  };

  /** Two thumbs down at once: remember how far apart they started. */
  private checkSpreadStart() {
    const right = [...this.holdPos.values()][0];
    if (this.steerId !== null && right) this.spreadStart = Math.hypot(right.x - this.steerPos.x, right.y - this.steerPos.y);
  }

  /** Both thumbs pulled apart (like spreading your arms) → WINGS. */
  private checkSpread() {
    const right = [...this.holdPos.values()][0];
    if (this.spreadStart < 0 || this.steerId === null || !right) return;
    const d = Math.hypot(right.x - this.steerPos.x, right.y - this.steerPos.y);
    if (d - this.spreadStart > SPREAD_PX) {
      this.spreadPending = true;
      this.spreadStart = -1;
    }
  }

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
    if (e.code === 'KeyE') this.spreadPending = true;
    if (e.code === 'KeyI') this.swipes.push('up');
    if (e.code === 'KeyK') this.swipes.push('down');
    if (e.code === 'KeyJ') this.swipes.push('left');
    if (e.code === 'KeyL') this.swipes.push('right');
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
  /** Where the right thumb has been dragged since it went down (grab direction / press). */
  private holdDrag(): { dx: number; dy: number } | null {
    for (const [id, start] of this.holdStart) {
      const p = this.holdPos.get(id);
      if (p) return { dx: p.x - start.x, dy: p.y - start.y };
    }
    return null;
  }

  grabDir(): GrabDir {
    const d = this.holdDrag();
    if (!d || Math.hypot(d.dx, d.dy) < DRAG_PX) return 'none';
    const ax = Math.abs(d.dx);
    const ay = Math.abs(d.dy);
    if (ay > 2 * ax) return d.dy < 0 ? 'up' : 'down';
    if (ax > 2 * ay) return d.dx < 0 ? 'left' : 'right';
    return d.dy > 0 ? 'diag' : 'up';
  }

  press(): 'nose' | 'tail' | null {
    if (this.keys.has('KeyI')) return 'nose';
    if (this.keys.has('KeyK')) return 'tail';
    const d = this.holdDrag();
    if (!d || Math.abs(d.dy) < DRAG_PX || Math.abs(d.dy) < Math.abs(d.dx)) return null;
    return d.dy < 0 ? 'nose' : 'tail';
  }

  read(): { steer: number; pitch: number; hold: boolean; brake: number; kick: number } {
    let steer = this.steer;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) steer -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) steer += 1;
    let pitch = this.pitch;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) pitch += 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) pitch -= 1;
    const hold = this.holdIds.size > 0 || this.keys.has('Space') || this.keys.has('ArrowDown') || this.keys.has('KeyS');
    const clamp = (v: number) => Math.max(-1, Math.min(1, v));
    // Brake: the left thumb pulled back past the dead zone (or B on the keyboard).
    const dz = tuning.brake.deadZone;
    const brake = this.keys.has('KeyB') ? 1 : Math.max(0, Math.min(1, (-this.pitch - dz) / (1 - dz)));
    // Kick: the left thumb pushed forward (or W / arrow up).
    const kz = tuning.kick.deadZone;
    const kick = brake > 0 ? 0 : Math.max(0, Math.min(1, (clamp(pitch) - kz) / (1 - kz)));
    return { steer: clamp(steer), pitch: clamp(pitch), hold, brake, kick };
  }

  /** Swipes and gestures since the last call. */
  consumeGestures(): { swipes: Swipe[]; spread: boolean } {
    const out = { swipes: this.swipes, spread: this.spreadPending };
    this.swipes = [];
    this.spreadPending = false;
    return out;
  }

  /** WINGS button on screen. */
  pressWings(): void {
    this.spreadPending = true;
  }

  /** True once after the hold ends. */
  consumeRelease(): boolean {
    const r = this.releasePending;
    this.releasePending = false;
    return r;
  }
}
