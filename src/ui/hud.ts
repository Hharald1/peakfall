// HTML overlay: title screen, in-run HUD, steer stick, short messages.

import { strings } from './strings';
import type { LandingGrade } from '../player/landing';
import type { ProximityTier } from '../player/proximity';

export interface FlightHud {
  flying: boolean;
  altitude: number;
  tier: ProximityTier;
  proximity: number; // 0..1 (1 = touching)
  warning: boolean;
  stalled: boolean;
  flareHint: boolean;
}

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
  private wingsBtn: HTMLElement;
  private flightEl: HTMLElement;
  private altEl: HTMLElement;
  private tierEl: HTMLElement;
  private warnEl: HTMLElement;
  private linesEl: HTMLElement;
  private hintEl: HTMLElement;
  private gradeEl: HTMLElement;
  private gradeTimer = 0;
  private touch: boolean;
  onWings: (() => void) | null = null;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'ui';
    const touch = matchMedia('(pointer: coarse)').matches;
    this.touch = touch;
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
      <div class="speedlines"></div>
      <div class="warn"></div>
      <div class="flight hidden"><span class="alt">0</span><small>${strings.altitude}</small><div class="tier"></div></div>
      <div class="msg"></div>
      <div class="grade"></div>
      <div class="hint-flare hidden">${touch ? strings.flareHint : strings.flareHintKeys}</div>
      <button class="wings hidden">${strings.wings}</button>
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
    this.wingsBtn = q('.wings');
    this.flightEl = q('.flight');
    this.altEl = q('.flight .alt');
    this.tierEl = q('.flight .tier');
    this.warnEl = q('.warn');
    this.linesEl = q('.speedlines');
    this.hintEl = q('.hint-flare');
    this.gradeEl = q('.grade');
    this.wingsBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.onWings?.();
    });
  }

  showWings(show: boolean): void {
    this.wingsBtn.classList.toggle('hidden', !show);
  }

  setFlight(f: FlightHud): void {
    this.flightEl.classList.toggle('hidden', !f.flying);
    this.altEl.textContent = String(Math.max(0, Math.round(f.altitude)));
    this.tierEl.textContent = f.stalled ? strings.stall : strings.tiers[f.tier];
    this.tierEl.className = `tier ${f.stalled ? 'stall' : f.tier.toLowerCase()}`;
    this.warnEl.classList.toggle('on', f.warning);
    this.linesEl.style.opacity = f.flying ? String(Math.min(1, f.proximity * 1.4)) : '0';
    this.hintEl.classList.toggle('hidden', !f.flareHint);
  }

  showGrade(grade: LandingGrade): void {
    this.gradeEl.textContent = strings.grades[grade];
    this.gradeEl.className = `grade show ${grade.toLowerCase()}`;
    this.gradeTimer = 1.6;
  }

  get isTouch(): boolean {
    return this.touch;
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
    if (this.gradeTimer > 0) {
      this.gradeTimer -= dt;
      if (this.gradeTimer <= 0) this.gradeEl.classList.remove('show');
    }
    if (this.msgTimer > 0) {
      this.msgTimer -= dt;
      if (this.msgTimer <= 0) this.msg.classList.remove('show');
    }
  }
}
