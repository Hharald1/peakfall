// HTML overlay: title screen, in-run HUD, steer stick, short messages.

import { strings } from './strings';
import { tuning } from '../config/tuning';
import { STEER_RANGE_PX } from '../input/input';
import type { LandingGrade } from '../player/landing';
import type { ProximityTier } from '../player/proximity';
import { BOARDS, SUITS, levelFor, type GearItem, type Profile } from '../core/profile';
import { SWATCH } from '../rider/riderParts';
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
  private tipEl: HTMLElement;
  private gradeEl: HTMLElement;
  private gradeTimer = 0;
  private touch: boolean;
  onWings: (() => void) | null = null;
  onPickLevel: ((id: string) => void) | null = null;
  onMenu: ((action: MenuAction) => void) | null = null;
  onEquip: ((kind: 'board' | 'suit', id: string) => void) | null = null;
  private gearEl!: HTMLElement;
  private soundBtn!: HTMLElement;
  onSound: (() => void) | null = null;
  onGear: ((open: boolean) => void) | null = null;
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
        <div class="riderbar">
          <span class="lvl"></span><span class="xpbar"><i></i></span><span class="xptext"></span>
          <button class="gear-btn">${strings.gear}</button>
        </div>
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
      <div class="tip hidden"><span class="n"></span><span class="t"></span></div>
      <div class="msg"></div>
      <div class="grade"></div>
      <div class="hint-flare hidden">${touch ? strings.flareHint : strings.flareHintKeys}</div>
      <button class="wings hidden">${strings.wings}</button>
      <div class="stick hidden"><div class="knob"></div></div>
      <button class="pause-btn hidden" aria-label="Pause"><i></i><i></i></button>
      <button class="sound-btn" aria-label="Sound"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="#fff"/><path class="waves" d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/><path class="cross" d="M17 9l5 6M22 9l-5 6"/></svg></button>
      <div class="paused hidden">
        <p>${strings.paused}</p>
        <div class="row">
          <button data-act="resume" class="primary">${strings.resume}</button>
          <button data-act="restart">${strings.restart}</button>
          <button data-act="levels">${strings.levels}</button>
        </div>
      </div>
      <div class="gear hidden">
        <div class="gear-row"><b>${strings.boards}</b><div class="items" data-kind="board"></div></div>
        <div class="gear-row"><b>${strings.suits}</b><div class="items" data-kind="suit"></div></div>
        <div class="row"><button data-act="close" class="primary">${strings.close}</button></div>
      </div>
      <div class="results hidden">
        <h2>${strings.finish}</h2>
        <p class="name"></p>
        <div class="bigstars"><i>★</i><i>★</i><i>★</i></div>
        <p class="total"><span class="v">0</span> <small class="best"></small></p>
        <p class="goals"></p>
        <p class="unlock"></p>
        <div class="xpline"><span class="gain"></span><span class="lvl"></span><span class="xpbar"><i></i></span></div>
        <p class="levelup"></p>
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
    this.tipEl = q('.tip');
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
    this.soundBtn = q('.sound-btn');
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
    this.gearEl = q('.gear');
    press(this.title, (b) => {
      if (b.classList.contains('gear-btn')) this.showGear(true);
    });
    press(this.gearEl, (b) => {
      if (b.dataset.act === 'close') this.showGear(false);
      else if (b.dataset.id && !b.classList.contains('locked')) this.onEquip?.((b.parentElement as HTMLElement).dataset.kind as 'board' | 'suit', b.dataset.id);
    });
    press(this.paused, (b) => this.onMenu?.(b.dataset.act as MenuAction));
    press(this.root, (b) => {
      if (b === this.pauseBtn) this.onMenu?.('pause');
      if (b === this.soundBtn) this.onSound?.();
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
    if (!show) this.showGear(false);
    this.hud.classList.toggle('hidden', show);
    this.pauseBtn.classList.toggle('hidden', show);
    this.soundBtn.classList.toggle('in-run', !show);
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

  /** Show the sound button as on or off (crossed out). */
  setSound(on: boolean): void {
    this.soundBtn.classList.toggle('off', !on);
  }

  /** Rider level bar on the title screen and the gear lists (what's open, what's worn). */
  setProfile(p: Profile): void {
    const l = levelFor(p.xp);
    const bar = this.title.querySelector('.riderbar') as HTMLElement;
    (bar.querySelector('.lvl') as HTMLElement).textContent = `${strings.level} ${l.level}`;
    (bar.querySelector('.xpbar i') as HTMLElement).style.transform = `scaleX(${l.need ? l.into / l.need : 1})`;
    (bar.querySelector('.xptext') as HTMLElement).textContent = l.need ? `${fmt(l.into)} / ${fmt(l.need)} ${strings.xp}` : strings.maxLevel;
    const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;
    const item = (g: GearItem, worn: string, a: number, b: number) => {
      const open = g.level <= l.level;
      return `<button class="item${open ? '' : ' locked'}${g.id === worn ? ' on' : ''}" data-id="${g.id}"><i style="background:linear-gradient(135deg, ${css(a)} 50%, ${css(b)} 50%)"></i><span>${g.name}</span><small>${open ? '' : `${strings.level} ${g.level}`}</small></button>`;
    };
    (this.gearEl.querySelector('[data-kind="board"]') as HTMLElement).innerHTML = BOARDS.map((g) =>
      item(g, p.board, g.palette.teal ?? SWATCH.teal, g.palette.orange ?? SWATCH.orange),
    ).join('');
    (this.gearEl.querySelector('[data-kind="suit"]') as HTMLElement).innerHTML = SUITS.map((g) =>
      item(g, p.suit, g.palette.tealDark ?? SWATCH.tealDark, g.palette.coral ?? SWATCH.coral),
    ).join('');
  }

  /** The gear picker hides the run cards so the rider behind it is easy to see. */
  showGear(show: boolean): void {
    this.gearEl.classList.toggle('hidden', !show);
    this.onGear?.(show);
    this.title.classList.toggle('behind', show);
  }

  /** Pick a run by id as if its card was tapped (keyboard). */
  pickIfOpen(id: string): void {
    const card = this.levelsEl.querySelector(`[data-id="${id}"]`);
    if (card && !card.classList.contains('locked')) this.onPickLevel?.(id);
  }

  /** The end-of-run panel. `unlocked` names what this run opened (or ''). */
  showResults(r: { level: Level; score: number; stars: number; best: number; newBest: boolean; hasNext: boolean; unlocked: string; xp: number; xpTotal: number; gear: string } | null): void {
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
    const before = levelFor(r.xpTotal - r.xp);
    const after = levelFor(r.xpTotal);
    q('.gain').textContent = `+${fmt(r.xp)} ${strings.xp}`;
    q('.xpline .lvl').textContent = `${strings.level} ${after.level}`;
    // The bar starts where it was (or empty after a level-up) and fills to the new XP.
    const fill = q('.xpline .xpbar i');
    fill.style.transition = 'none';
    fill.style.transform = `scaleX(${after.level > before.level || !before.need ? 0 : before.into / before.need})`;
    void fill.offsetWidth;
    fill.style.transition = '';
    fill.style.transform = `scaleX(${after.need ? after.into / after.need : 1})`;
    q('.levelup').textContent = after.level > before.level ? `${strings.levelUp}${r.gear ? ` ${strings.newGear} ${r.gear}` : ''}` : '';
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

  /** Ride School tip under the score ('' hides it). */
  setTip(text: string, step = 0, total = 0, done = false): void {
    const key = `${text}|${done}`;
    if (key === this.tipKey) return;
    this.tipKey = key;
    this.tipEl.classList.toggle('hidden', text === '');
    this.tipEl.classList.toggle('done', done);
    (this.tipEl.querySelector('.n') as HTMLElement).textContent = done ? '✓' : step > 0 ? `${step}/${total}` : '';
    (this.tipEl.querySelector('.t') as HTMLElement).textContent = text;
  }
  private tipKey = '';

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
    const kicking = riding && -dy > tuning.kick.deadZone * R;
    this.stickKnob.classList.toggle('kick', kicking);
    this.stickKnob.classList.toggle('carve', !braking && !kicking && Math.abs(dx) >= tuning.riding.carveThreshold * R);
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
