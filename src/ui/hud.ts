// HTML overlay: title screen, in-run HUD, steer stick, short messages.

import { strings } from './strings';

export class Hud {
  private root: HTMLElement;
  private title: HTMLElement;
  private hud: HTMLElement;
  private speedEl: HTMLElement;
  private distEl: HTMLElement;
  private msg: HTMLElement;
  private stick: HTMLElement;
  private stickKnob: HTMLElement;
  private paused: HTMLElement;
  private msgTimer = 0;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'ui';
    const touch = matchMedia('(pointer: coarse)').matches;
    this.root.innerHTML = `
      <div class="title">
        <h1>${strings.title}</h1>
        <p class="tag">${strings.tagline}</p>
        <p class="tap">${strings.tapToDrop}</p>
        <p class="hint">${touch ? strings.hintTouch : strings.hintKeys}</p>
      </div>
      <div class="hud hidden">
        <div class="speed"><span class="v">0</span><small>${strings.kmh}</small></div>
        <div class="dist"><span class="v">0</span><small>${strings.distance}</small></div>
      </div>
      <div class="msg"></div>
      <div class="stick hidden"><div class="knob"></div></div>
      <div class="paused hidden">${strings.paused}</div>
      <div class="rotate"><div class="phone"></div><p>${strings.rotate}</p></div>
    `;
    parent.appendChild(this.root);
    const q = (s: string) => this.root.querySelector(s) as HTMLElement;
    this.title = q('.title');
    this.hud = q('.hud');
    this.speedEl = q('.speed .v');
    this.distEl = q('.dist .v');
    this.msg = q('.msg');
    this.stick = q('.stick');
    this.stickKnob = q('.stick .knob');
    this.paused = q('.paused');
  }

  showTitle(show: boolean): void {
    this.title.classList.toggle('hidden', !show);
    this.hud.classList.toggle('hidden', show);
  }

  showPaused(show: boolean): void {
    this.paused.classList.toggle('hidden', !show);
  }

  setStats(speedMs: number, distance: number): void {
    this.speedEl.textContent = String(Math.round(speedMs * 3.6));
    this.distEl.textContent = String(Math.round(distance));
  }

  flash(text: string, seconds = 1.2): void {
    this.msg.textContent = text;
    this.msg.classList.add('show');
    this.msgTimer = seconds;
  }

  setStick(originX: number, y: number, currentX: number): void {
    if (originX < 0) {
      this.stick.classList.add('hidden');
      return;
    }
    this.stick.classList.remove('hidden');
    this.stick.style.transform = `translate(${originX - 60}px, ${y - 60}px)`;
    this.stickKnob.style.transform = `translateX(${Math.max(-70, Math.min(70, currentX - originX))}px)`;
  }

  update(dt: number): void {
    if (this.msgTimer > 0) {
      this.msgTimer -= dt;
      if (this.msgTimer <= 0) this.msg.classList.remove('show');
    }
  }
}
