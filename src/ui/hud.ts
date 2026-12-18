// HTML overlay: title screen, in-run HUD, steer stick, short messages.

import { strings } from './strings';
import { tuning } from '../config/tuning';
import { STEER_RANGE_PX } from '../input/input';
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
  private scoreEl!: HTMLElement;
  private scoreV!: HTMLElement;
  private comboEl!: HTMLElement;
  private potEl!: HTMLElement;
  private multEl!: HTMLElement;
  private timerEl!: HTMLElement;
  private feedEl!: HTMLElement;
  private balanceEl!: HTMLElement;
  private balanceDot!: HTMLElement;
  private proxBar!: HTMLElement;
  private shownScore = 0;
  private targetScore = 0;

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
      <div class="score hidden"><span class="v">0</span></div>
      <div class="combo hidden"><div class="pot"><span class="p">0</span><span class="x">x1</span></div><div class="timer"><i></i></div></div>
      <div class="feed"></div>
      <div class="balance hidden"><i></i></div>
      <div class="speedlines"></div>
      <div class="warn"></div>
      <div class="flight hidden"><span class="alt">0</span><small>${strings.altitude}</small><div class="tier"></div><div class="prox"><i></i></div></div>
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
    this.scoreEl = q('.score');
    this.scoreV = q('.score .v');
    this.comboEl = q('.combo');
    this.potEl = q('.combo .p');
    this.multEl = q('.combo .x');
    this.timerEl = q('.combo .timer i');
    this.feedEl = q('.feed');
    this.balanceEl = q('.balance');
    this.balanceDot = q('.balance i');
    this.proxBar = q('.flight .prox i');
    this.wingsBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.onWings?.();
    });
  }

  /** Banked score (counts up), the live combo, and its timer (0..1). */
  setScore(banked: number, pot: number, multiplier: number, timer: number, show: boolean): void {
    this.scoreEl.classList.toggle('hidden', !show);
    this.targetScore = banked;
    const active = show && pot > 0;
    this.comboEl.classList.toggle('hidden', !active);
    if (active) {
      this.potEl.textContent = fmt(Math.round(pot));
      this.multEl.textContent = `x${multiplier}`;
      this.timerEl.style.transform = `scaleX(${Math.max(0, Math.min(1, timer))})`;
    }
  }

  /** A line in the trick feed; kind colors it. */
  pushFeed(text: string, kind: 'trick' | 'bank' | 'lose' = 'trick'): void {
    const el = document.createElement('div');
    el.className = `item ${kind}`;
    el.textContent = text;
    this.feedEl.prepend(el);
    while (this.feedEl.children.length > 3) this.feedEl.lastElementChild?.remove();
    window.setTimeout(() => el.classList.add('fade'), kind === 'trick' ? 1600 : 2200);
    window.setTimeout(() => el.remove(), kind === 'trick' ? 2200 : 2800);
  }

  setBalance(show: boolean, balance: number): void {
    this.balanceEl.classList.toggle('hidden', !show);
    if (show) {
      this.balanceDot.style.left = `${50 + Math.max(-1, Math.min(1, balance)) * 50}%`;
      this.balanceDot.classList.toggle('danger', Math.abs(balance) > 0.65);
    }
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
    this.proxBar.style.transform = `scaleX(${f.flying ? Math.max(0, Math.min(1, f.proximity)) : 0})`;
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

  setStick(originX: number, originY: number, x: number, y: number, riding: boolean): void {
    if (originX < 0) {
      this.stick.classList.add('hidden');
      return;
    }
    this.stick.classList.remove('hidden');
    const R = STEER_RANGE_PX;
    this.stick.style.transform = `translate(${originX - R}px, ${originY - R}px)`;
    const dx = Math.max(-R, Math.min(R, x - originX));
    const dy = Math.max(-R, Math.min(R, y - originY));
    this.stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    // Pulled back: braking. Past the carve threshold to the side: a real carve.
    const braking = riding && dy > tuning.brake.deadZone * R;
    this.stickKnob.classList.toggle('brake', braking);
    this.stickKnob.classList.toggle('carve', !braking && Math.abs(dx) >= tuning.riding.carveThreshold * R);
  }


  update(dt: number): void {
    if (this.shownScore !== this.targetScore) {
      const step = Math.max(1, Math.abs(this.targetScore - this.shownScore) * Math.min(1, dt * 6));
      this.shownScore += Math.sign(this.targetScore - this.shownScore) * Math.min(step, Math.abs(this.targetScore - this.shownScore));
      this.scoreV.textContent = fmt(Math.round(this.shownScore));
    }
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

/** 12450 → "12 450" (Swedish-style thin grouping, readable at a glance). */
export function fmt(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u2009');
}
