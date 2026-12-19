// HTML overlay: title screen, in-run HUD, steer stick, short messages.

import { strings } from './strings';
import { tuning } from '../config/tuning';
import { STEER_RANGE_PX } from '../input/input';
import type { LandingGrade } from '../player/landing';
import type { ProximityTier } from '../player/proximity';
import { FREE_RIDE, LEVELS, freeRideUnlocked, isUnlocked, totalStars, type Level, type Progress } from '../world/levels';

export type MenuAction = 'next' | 'retry' | 'levels' | 'resume' | 'restart' | 'pause';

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
  onPickLevel: ((id: string) => void) | null = null;
  onMenu: ((action: MenuAction) => void) | null = null;
  private levelsEl!: HTMLElement;
  private resultsEl!: HTMLElement;
  private pauseBtn!: HTMLElement;
  private distUnit!: HTMLElement;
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
        <p class="pick">${strings.pickLevel} <span class="total"></span></p>
        <div class="levels"></div>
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
      <button class="pause-btn hidden" aria-label="Pause"><i></i><i></i></button>
      <div class="paused hidden">
        <p>${strings.paused}</p>
        <div class="row">
          <button data-act="resume" class="primary">${strings.resume}</button>
          <button data-act="restart">${strings.restart}</button>
          <button data-act="levels">${strings.levels}</button>
        </div>
      </div>
      <div class="results hidden">
        <h2>${strings.finish}</h2>
        <p class="name"></p>
        <div class="bigstars"><i>★</i><i>★</i><i>★</i></div>
        <p class="total"><span class="v">0</span> <small class="best"></small></p>
        <p class="goals"></p>
        <p class="unlock"></p>
        <div class="row">
          <button data-act="next" class="primary">${strings.next}</button>
          <button data-act="retry">${strings.retry}</button>
          <button data-act="levels">${strings.levels}</button>
        </div>
      </div>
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
    this.levelsEl = q('.levels');
    this.resultsEl = q('.results');
    this.pauseBtn = q('.pause-btn');
    this.distUnit = q('.dist small');
    // Buttons act on pointerdown (no 300 ms wait on phones) and never reach the game canvas.
    const press = (el: HTMLElement, fn: (target: HTMLElement) => void) =>
      el.addEventListener('pointerdown', (e) => {
        const b = (e.target as HTMLElement).closest('button');
        if (!b) return;
        e.preventDefault();
        e.stopPropagation();
        fn(b as HTMLElement);
      });
    press(this.levelsEl, (b) => {
      if (!b.classList.contains('locked')) this.onPickLevel?.(b.dataset.id!);
    });
    press(this.resultsEl, (b) => this.onMenu?.(b.dataset.act as MenuAction));
    press(this.paused, (b) => this.onMenu?.(b.dataset.act as MenuAction));
    press(this.root, (b) => {
      if (b === this.pauseBtn) this.onMenu?.('pause');
    });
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
    this.pauseBtn.classList.toggle('hidden', show);
  }

  /** Fill the run picker on the title screen from the saved progress. */
  setLevels(progress: Progress): void {
    const stars = (n: number) => `<i>${'★'.repeat(n)}</i>${'★'.repeat(3 - n)}`;
    const card = (l: Level, i: number, open: boolean, lockText: string) => {
      const n = progress.stars[l.id] ?? 0;
      const best = progress.best[l.id];
      const endless = !isFinite(l.length);
      const info = !open
        ? `<small class="lock">${lockText}</small>`
        : `<small>${l.blurb}</small><span class="meta">${endless ? '' : `<span class="stars">${stars(n)}</span>`}${best !== undefined ? `<span>${strings.best} ${fmt(best)}</span>` : ''}</span>`;
      return `<button class="card${open ? '' : ' locked'}" data-id="${l.id}"><span class="num">${endless ? '∞' : i + 1}</span><b>${l.name}</b>${info}</button>`;
    };
    this.levelsEl.innerHTML =
      LEVELS.map((l, i) => card(l, i, isUnlocked(i, progress), strings.locked)).join('') +
      card(FREE_RIDE, LEVELS.length, freeRideUnlocked(progress), strings.lockedFree);
    (this.title.querySelector('.pick .total') as HTMLElement).textContent = `★ ${totalStars(progress)} / ${LEVELS.length * 3}`;
  }

  /** Pick a run by id as if its card was tapped (keyboard). */
  pickIfOpen(id: string): void {
    const card = this.levelsEl.querySelector(`[data-id="${id}"]`);
    if (card && !card.classList.contains('locked')) this.onPickLevel?.(id);
  }

  /** The end-of-run panel. `unlocked` names what this run opened (or ''). */
  showResults(r: { level: Level; score: number; stars: number; best: number; newBest: boolean; hasNext: boolean; unlocked: string } | null): void {
    this.resultsEl.classList.toggle('hidden', !r);
    this.pauseBtn.classList.toggle('hidden', !!r || !this.title.classList.contains('hidden'));
    if (!r) return;
    const q = (s: string) => this.resultsEl.querySelector(s) as HTMLElement;
    q('.name').textContent = r.level.name;
    this.resultsEl.querySelectorAll('.bigstars i').forEach((el, i) => {
      el.className = i < r.stars ? 'on' : '';
      (el as HTMLElement).style.animationDelay = `${0.25 + i * 0.3}s`;
    });
    q('.total .v').textContent = fmt(Math.round(r.score));
    q('.best').textContent = r.newBest ? strings.newBest : `${strings.best} ${fmt(r.best)}`;
    q('.best').classList.toggle('new', r.newBest);
    q('.goals').textContent = `★★ ${fmt(r.level.stars[0])}   ★★★ ${fmt(r.level.stars[1])}`;
    q('.unlock').textContent = r.unlocked ? `${strings.unlocked} ${r.unlocked}` : '';
    q('[data-act="next"]').classList.toggle('hidden', !r.hasNext);
    q('[data-act="retry"]').classList.toggle('primary', !r.hasNext);
  }

  showPaused(show: boolean): void {
    this.paused.classList.toggle('hidden', !show);
  }

  /** Speed and distance; with a finish line it counts down the metres left. */
  setStats(speedMs: number, distance: number, finish = Infinity): void {
    this.speedEl.textContent = String(Math.round(speedMs * 3.6));
    const left = isFinite(finish);
    this.distEl.textContent = String(Math.max(0, Math.round(left ? finish - distance : distance)));
    const unit = left ? strings.toGo : strings.distance;
    if (this.distUnit.textContent !== unit) this.distUnit.textContent = unit;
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
