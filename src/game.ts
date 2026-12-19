// Wires world, rider, camera, input, FX, audio and UI together.
// App states: title (autopilot rides in the background) → run.

import * as THREE from 'three';
import { tuning } from './config/tuning';
import { FixedLoop, SIM_DT } from './core/loop';
import { createTerrain, type TerrainSampler } from './world/terrain';
import { TerrainStreamer } from './world/chunks';
import { Sky } from './world/sky';
import { Rider, type RiderInput } from './player/rider';
import { PrimitiveRider } from './rider/primitiveRider';
import { RiderAnimator } from './rider/animator';
import { CameraRig } from './camera/cameraRig';
import { Input } from './input/input';
import { SnowParticles } from './fx/particles';
import { AudioEngine } from './audio/audio';
import { Hud } from './ui/hud';
import { strings } from './ui/strings';
import { Autopilot } from './debug/autopilot';
import { DebugPanel } from './debug/debugPanel';
import { FlightFx } from './fx/flightFx';
import { SnowTrack } from './fx/snowTrack';
import { Snowfall } from './fx/snowfall';
import { Features } from './world/features';
import { ScoreKeeper } from './tricks/scoreKeeper';
import { fmt, type MenuAction } from './ui/hud';
import { FREE_RIDE, LEVELS, applyLevel, finishDistance, loadProgress, recordRun, starsFor, type Level } from './world/levels';
import { FinishGate } from './world/finish';
import { save } from './core/save';
import { Tutorial } from './ui/tutorial';
import { BOARDS, SUITS, findGear, levelFor, loadProfile, saveProfile, unlockedBetween, xpForRun, type Profile } from './core/profile';

type AppState = 'title' | 'run' | 'results';

const START_Z = -8;

export interface GameOptions {
  autopilot: boolean; // bot rides during the run (smoke test)
  smoke: boolean; // skip the title, deterministic-ish settings
  debug: boolean;
  level?: string; // start straight in this run (id or 1-based number)
}

export class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  private terrain!: TerrainSampler;
  private streamer!: TerrainStreamer;
  private rider!: Rider;
  private readonly sky: Sky;
  private readonly visual = new PrimitiveRider();
  private animator!: RiderAnimator;
  private camRig!: CameraRig;
  private readonly input: Input;
  private readonly particles = new SnowParticles();
  private readonly audio = new AudioEngine();
  private readonly hud: Hud;
  private autopilot!: Autopilot;
  private flightFx!: FlightFx;
  private features!: Features;
  private track!: SnowTrack;
  private readonly snowfall = new Snowfall();
  private readonly snowTint = new THREE.Color();
  readonly tuning = tuning; // for the console and screenshot tools
  private score = new ScoreKeeper();
  private tricksLanded = 0;
  private rebounds = 0;
  private slowTimer = 0;
  private slowScale = 1;
  private readonly debug = new DebugPanel();
  private readonly loop: FixedLoop;
  private state: AppState = 'title';
  private level: Level = FREE_RIDE;
  private tutorial: Tutorial | null = null;
  private finishAt = Infinity; // m from the start to the finish line
  private gate: FinishGate | null = null;
  private lastStars = 0;
  private profile: Profile = loadProfile();
  private soundOn = save.get<boolean>('sound', true) !== false;
  private xpPaid = false; // this run's XP has been handed out
  private paused = false;
  private time = 0;
  private runTime = 0; // s since the run started (drives the time of day)
  private dpr: number;
  private readonly maxDpr: number;
  private fpsAcc = { frames: 0, time: 0 };
  private readonly side = new THREE.Vector3();
  private flights = 0;
  private grades: string[] = [];

  constructor(
    private readonly container: HTMLElement,
    private readonly opts: GameOptions,
  ) {
    this.maxDpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = this.maxDpr;
    this.renderer = new THREE.WebGLRenderer({ antialias: this.maxDpr < 2, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    // Which mountain: the smoke test rides the endless default one, a ?level= link starts
    // that run, and the title screen shows the run played last.
    const byParam = opts.level ? (LEVELS.find((l) => l.id === opts.level) ?? LEVELS[Number(opts.level) - 1]) : undefined;
    const lastPlayed = LEVELS.find((l) => l.id === save.get('lastLevel', ''));
    this.level = byParam ?? (opts.smoke || opts.autopilot ? FREE_RIDE : (lastPlayed ?? LEVELS[0]));
    applyLevel(this.level);

    this.sky = new Sky(this.scene, tuning.world.viewDistance);
    this.scene.add(this.visual.object, this.particles.points, this.snowfall.points);
    this.buildWorld();

    this.hud = new Hud(container);
    this.makeFlightFx();
    this.input = new Input(this.renderer.domElement);
    this.input.onTap = () => this.onTap();
    this.input.onThreeFingerTap = () => this.debug.toggle();
    this.input.onKey = (code) => {
      if (code === 'F1' || code === 'Backquote') this.debug.toggle();
      if (code === 'KeyR' && this.state !== 'title') this.onMenu('retry');
      if (code === 'Escape' && this.state === 'run') this.onMenu(this.paused ? 'resume' : 'pause');
      if (code === 'Enter' && this.state === 'results') this.onMenu('next');
      // Title screen: number keys pick a run (if it's open), Enter plays the one shown.
      if (this.state === 'title') {
        const n = /^Digit([1-9])$/.exec(code);
        const pick = code === 'Enter' ? this.level : n ? (LEVELS[Number(n[1]) - 1] ?? FREE_RIDE) : null;
        if (pick) this.hud.pickIfOpen(pick.id);
      }
    };
    this.input.onStick = (ox, oy, x, y) => this.hud.setStick(ox, oy, x, y, this.rider?.mode === 'riding');
    this.hud.onWings = () => this.input.pressWings();
    this.hud.setLevels(loadProgress());
    this.hud.onPickLevel = (id) => {
      const level = id === FREE_RIDE.id ? FREE_RIDE : LEVELS.find((l) => l.id === id);
      if (level) this.playLevel(level);
    };
    this.hud.onMenu = (action) => this.onMenu(action);
    this.audio.setEnabled(this.soundOn);
    this.hud.setSound(this.soundOn);
    this.hud.onSound = () => {
      this.soundOn = !this.soundOn;
      save.set('sound', this.soundOn);
      this.audio.unlock();
      this.audio.setEnabled(this.soundOn);
      this.hud.setSound(this.soundOn);
    };
    // With the gear picker open the picture slides up, so the rider stands clear of it.
    this.hud.onGear = (open) => {
      const cam = this.camRig.camera;
      if (open) cam.setViewOffset(this.viewW, this.viewH, 0, this.viewH * 0.24, this.viewW, this.viewH);
      else cam.clearViewOffset();
    };
    this.hud.onEquip = (kind, id) => {
      this.profile[kind] = id;
      saveProfile(this.profile);
      this.wearGear();
    };
    this.wearGear();
    this.debug.onWorldChange = () => {
      this.buildWorld();
      this.startRun(this.state === 'title');
    };
    this.debug.onCopied = () => this.hud.flash(strings.copied);

    this.loop = new FixedLoop({ step: (dt) => this.step(dt), render: (a, dt) => this.render(a, dt) });

    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => window.setTimeout(() => this.forceResize(), 300));
    window.visualViewport?.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.setPaused(true);
      else if (this.state === 'title') this.setPaused(false);
      else this.hud.showPaused(true); // resume on purpose with a tap
    });
    this.resize();

    if (opts.debug) this.debug.toggle();
    if (opts.smoke || opts.autopilot || byParam) {
      this.state = 'run';
      this.hud.showTitle(false);
    }
    this.startRun(this.state === 'title');
  }

  private buildWorld(): void {
    if (this.streamer) this.scene.remove(this.streamer.group);
    if (this.features) this.scene.remove(this.features.group);
    if (this.flightFx) this.scene.remove(this.flightFx.marker.object);
    this.terrain = createTerrain(tuning.world.seed);
    if (this.gate) {
      this.scene.remove(this.gate.group);
      this.gate.dispose();
      this.gate = null;
    }
    this.finishAt = finishDistance(this.level, this.terrain, START_Z);
    if (isFinite(this.finishAt)) this.scene.add((this.gate = new FinishGate(this.terrain, START_Z - this.finishAt)).group);
    this.streamer = new TerrainStreamer(this.terrain, tuning.world.seed);
    this.scene.add(this.streamer.group);
    this.rider = new Rider(this.terrain, this.streamer.colliders);
    if (this.animator) this.animator.setTerrain(this.terrain);
    else this.animator = new RiderAnimator(this.visual, this.terrain);
    this.camRig = new CameraRig(this.terrain);
    this.autopilot = new Autopilot(this.terrain);
    this.features = new Features(this.terrain);
    if (this.track) this.track.setTerrain(this.terrain);
    else this.scene.add((this.track = new SnowTrack(this.terrain)).mesh);
    this.scene.add(this.features.group);
    if (this.hud) this.makeFlightFx();
    this.forceResize();
  }

  private makeFlightFx(): void {
    this.flightFx = new FlightFx(this.terrain, this.particles, this.audio, this.hud, this.camRig);
    this.scene.add(this.flightFx.marker.object);
  }

  private slowMo(scale: number, seconds: number): void {
    this.slowScale = scale;
    this.slowTimer = seconds;
  }

  /** Jump to a time of day (0..1) – for screenshots and the debug console. */
  setTimeOfDay(t: number): void {
    tuning.sky.startTime = t;
    this.runTime = 0;
  }

  start(): void {
    this.loop.start();
  }

  /** Expose a few numbers for the smoke test. */
  get debugInfo() {
    return {
      state: this.state,
      mode: this.rider.mode,
      flights: this.flights,
      score: this.score.combo.banked + this.score.combo.pot,
      tricks: this.tricksLanded,
      rebounds: this.rebounds,
      grades: this.grades.join(','),
      speedKmh: this.rider.speed * 3.6,
      distance: this.rider.distance,
      crashes: this.rider.crashes,
      level: this.level.id,
      finishAt: this.finishAt,
      stars: this.lastStars,
      fps: this.debug.stats.fps,
      calls: this.debug.stats.calls,
      triangles: this.debug.stats.triangles,
    };
  }

  private startRun(titleMode = false): void {
    this.score = new ScoreKeeper();
    this.tutorial = this.level.tutorial && !titleMode ? new Tutorial(this.hud.isTouch) : null;
    this.hud.setTip('');
    this.xpPaid = false;
    this.runTime = 0;
    this.rider.reset(START_Z, titleMode ? 10 : 8);
    this.track.clear();
    this.animator.reset();
    this.streamer.update(this.rider.pos.x, this.rider.pos.z, Infinity);
    this.camRig.snap(this.rider.pos, this.rider.vel);
  }

  private onTap(): void {
    this.audio.unlock();
    if (this.paused) {
      this.setPaused(false);
      return;
    }
  }

  /** Put the chosen suit and board on the rider and refresh the gear lists. */
  private wearGear(): void {
    this.visual.setGear(findGear(SUITS, this.profile.suit).palette, findGear(BOARDS, this.profile.board).palette);
    this.hud.setProfile(this.profile);
  }

  /** Hand out XP for the run so far (once per run). Returns what it gave and what it opened. */
  private payXp(stars: number): { xp: number; gear: string } {
    if (this.xpPaid || this.opts.smoke) return { xp: 0, gear: '' };
    this.xpPaid = true;
    const xp = xpForRun(this.score.combo.banked, this.rider.distance, stars);
    const before = levelFor(this.profile.xp).level;
    this.profile.xp += xp;
    saveProfile(this.profile);
    const gear = unlockedBetween(before, levelFor(this.profile.xp).level).map((g) => g.name).join(', ');
    this.hud.setProfile(this.profile);
    return { xp, gear };
  }

  /** Load a run's mountain and drop in. */
  private playLevel(level: Level): void {
    this.audio.unlock();
    this.audio.start();
    if (level !== this.level) {
      this.level = level;
      applyLevel(level);
      this.buildWorld();
    }
    save.set('lastLevel', level.id);
    this.beginRun();
  }

  private beginRun(): void {
    this.state = 'run';
    this.hud.showResults(null);
    this.hud.showTitle(false);
    this.setPaused(false);
    this.startRun();
  }

  private onMenu(action: MenuAction): void {
    this.audio.unlock();
    switch (action) {
      case 'pause':
        if (this.state === 'run') this.setPaused(true);
        break;
      case 'resume':
        this.setPaused(false);
        break;
      case 'retry':
      case 'restart':
        this.leaveRun();
        this.beginRun();
        break;
      case 'next': {
        const next = LEVELS[LEVELS.indexOf(this.level) + 1];
        if (next) this.playLevel(next);
        else this.beginRun();
        break;
      }
      case 'levels':
        this.leaveRun();
        this.state = 'title';
        this.hud.setLevels(loadProgress());
        this.hud.showResults(null);
        this.hud.showTitle(true);
        this.setPaused(false);
        this.startRun(true);
        break;
    }
  }

  /** Leaving a run before the finish (restart, back to the runs): the metres and points still count. */
  private leaveRun(): void {
    if (this.state !== 'run') return;
    const { xp, gear } = this.payXp(0);
    if (xp > 0) this.hud.flash(gear ? `${strings.levelUp} ${gear}` : `+${fmt(xp)} ${strings.xp}`, gear ? 3 : 1.5);
  }

  /** Crossed the finish line: bank the combo, count the stars, save, show the results. */
  private finish(): void {
    const level = this.level;
    this.hud.setTip('');
    this.score.combo.bank();
    this.handleScore();
    const score = this.score.combo.banked;
    const stars = starsFor(level, score);
    const before = loadProgress();
    const first = (before.stars[level.id] ?? 0) === 0;
    const { progress, newBest } = recordRun(level, score, stars);
    const index = LEVELS.indexOf(level);
    const next = LEVELS[index + 1];
    const unlocked = first ? [next?.name, index === 0 ? FREE_RIDE.name : ''].filter(Boolean).join(' + ') : '';
    this.lastStars = stars;
    const paid = this.payXp(stars);
    this.state = 'results';
    this.hud.showResults({ level, score, stars, best: progress.best[level.id] ?? score, newBest, hasNext: !!next, unlocked, xp: paid.xp, xpTotal: this.profile.xp, gear: paid.gear });
    this.audio.perfect();
    this.slowMo(0.3, 1.2);
  }



  private setPaused(p: boolean): void {
    if (p === this.paused) return;
    this.paused = p;
    this.audio.setMuted(p);
    this.hud.showPaused(p && !document.hidden);
    if (p) this.loop.stop();
    else this.loop.start();
  }

  private step(dt: number): void {
    const bot = this.state !== 'run' || this.opts.autopilot;
    let input: RiderInput;
    if (bot) {
      input = this.autopilot.input(this.rider, dt);
      this.input.consumeRelease();
    } else {
      const r = this.input.read();
      const g = this.input.consumeGestures();
      input = {
        steer: r.steer,
        pitch: r.pitch,
        brake: r.brake,
        kick: r.kick,
        hold: r.hold,
        released: this.input.consumeRelease(),
        deploy: g.spread,
        flare: g.swipes.includes('up'),
        roll: g.swipes.includes('left') ? -1 : g.swipes.includes('right') ? 1 : 0,
        spin: g.swipes.filter((w) => w === 'right').length - g.swipes.filter((w) => w === 'left').length,
        flip: g.swipes.includes('up') ? 1 : g.swipes.includes('down') ? -1 : 0,
        grabDir: this.input.grabDir(),
        press: this.input.press(),
      };
    }
    if (bot) this.input.consumeGestures();
    this.rider.step(dt, input);
    if (this.tutorial && this.state === 'run') {
      this.tutorial.step(dt, this.rider, input, this.rider.events);
      const tip = this.tutorial.tip(this.rider);
      this.hud.setTip(tip.text, tip.step, tip.total, tip.done);
    }
    this.score.step(dt, this.rider, this.rider.events);
    this.handleScore();
    this.handleEvents();
    this.time += dt;
    this.runTime += dt;
    if (this.state === 'run' && this.rider.distance >= this.finishAt) this.finish();
  }

  private handleScore(): void {
    const run = this.state === 'run';
    for (const e of this.score.combo.events) {
      if (e.type === 'trick') {
        this.tricksLanded++;
        if (run) this.hud.pushFeed(e.points > 0 ? `${e.name}  +${fmt(e.points)}` : e.name);
        this.audio.tick(e.count);
      } else if (e.type === 'bank') {
        if (run) this.hud.pushFeed(`+${fmt(e.amount)} ${strings.banked}`, 'bank');
        this.audio.bank();
      } else if (run) {
        this.hud.pushFeed(strings.comboLost, 'lose');
        this.audio.lose();
      }
    }
    this.score.combo.events.length = 0;
  }

  private handleEvents(): void {
    for (const e of this.rider.events) {
      switch (e.type) {
        case 'pop':
          this.audio.pop(e.strength);
          break;
        case 'land': {
          this.audio.thump(e.impact);
          const fromFlight = e.grade !== undefined;
          const puff = tuning.fx.landingPuff * (e.surface === 'powder' ? 1.6 : 1) * (fromFlight ? 3 : 1);
          this.particles.burst(this.rider.pos, this.rider.vel, Math.round(puff), 1 + e.impact / 12 + (fromFlight ? 1 : 0));
          this.camRig.kick(Math.min(0.6, e.impact / 25));
          if (e.grade) {
            this.grades.push(e.grade);
            this.camRig.dipDown(1.2);
            if (this.state === 'run') this.hud.showGrade(e.grade);
            if (e.grade === 'PERFECT') {
              this.audio.perfect();
              this.slowMo(tuning.flare.perfectSlowMo, tuning.flare.perfectSlowMoTime);
            }
          }
          break;
        }
        case 'deploy':
          this.flights++;
          this.audio.deploy();
          this.camRig.kick(0.5);
          this.particles.burst(this.rider.pos, this.rider.vel, 25, 0.6);
          if (e.first) this.slowMo(tuning.wingsuit.deploySlowMo, tuning.wingsuit.deploySlowMoTime);
          break;
        case 'flare':
          this.audio.flare();
          break;
        case 'roll':
          break;
        case 'crash':
          this.audio.crash();
          this.particles.burst(this.rider.pos, this.rider.vel, 90, 1.4);
          this.camRig.kick(0.8);
          if (this.state === 'run' && e.reason !== 'bail') this.hud.flash(strings.crashed);
          break;
        case 'rebound':
          // The board springs back at the edge change: a puff of snow and a soft snap.
          this.rebounds++;
          this.audio.rebound(e.strength);
          this.particles.burst(this.rider.pos, this.rider.vel, Math.round(6 + 10 * e.strength), 0.45);
          break;
        case 'respawn':
          this.animator.reset();
          this.camRig.snap(this.rider.pos, this.rider.vel);
          break;
        case 'takeoff':
          break;
      }
    }
    this.rider.events.length = 0;
  }

  private render(alpha: number, realDt: number): void {
    this.resize();
    const r = this.rider;
    if (this.slowTimer > 0) this.slowTimer -= realDt;
    this.loop.timeScale = tuning.time.slowMo * (this.slowTimer > 0 ? this.slowScale : 1);
    // The animator places and poses the rider (smoothed, so nothing pops).
    this.animator.update(r, alpha, realDt, this.time);
    const renderPos = this.animator.renderPos;
    const speed = r.speed;

    // Snow spray from the board edge: a little from a clean carve, a lot when the board
    // slides (a skid or the brake). It flies the way the board is sliding.
    if (r.mode === 'riding' && speed > 3) {
      const load = Math.min(1, r.carve / 20);
      const skid = Math.min(1, r.edge.skid / 4);
      const powder = r.surface === 'powder' ? 1.8 : r.surface === 'ice' ? 0.3 : 1;
      const amount = Math.min(1, (0.12 + 0.3 * load) * Math.min(1, speed / 18) + skid * Math.min(1, speed / 8)) * powder;
      r.forward(this.side);
      this.side.set(-this.side.z, 0, this.side.x); // across the board, toward the toes of a regular rider
      const slide = this.side.x * r.vel.x + this.side.z * r.vel.z;
      this.side.multiplyScalar(Math.abs(slide) > 0.5 ? Math.sign(slide) : -Math.sign(r.steer || 1));
      this.particles.spray(renderPos, r.vel, this.side, amount, tuning.fx.sprayRate, realDt);
    }
    // The board's line in the snow: a thin trench in a carve, a wide scrape in a skid.
    if (r.mode === 'riding' && speed > 1.5) {
      const skidW = Math.min(1.3, 1.5 * Math.abs(Math.sin(r.edge.slip)));
      const depth = r.surface === 'powder' ? 0.55 : r.surface === 'ice' ? 0.15 : r.surface === 'rock' ? 0 : 0.34;
      this.track.add(renderPos, r.vel.x, r.vel.z, (r.carving ? 0.16 : 0.26) + skidW, depth);
    } else {
      this.track.stop();
    }
    // Hand dragging in the snow during a deep carve.
    if (r.mode === 'riding' && this.visual.hand.touching) {
      this.particles.spray(this.visual.hand.world, r.vel, this.side, 0.35 * Math.min(1, speed / 15), tuning.fx.sprayRate * 0.5, realDt);
    }
    this.particles.update(realDt);

    this.camRig.update(renderPos, r.vel, realDt);
    this.sky.update(this.camRig.camera, renderPos, Sky.timeOfDay(this.runTime));
    const at = this.sky.atmosphere;
    this.snowTint.copy(at.hemiSky).lerp(at.sun, 0.5).multiplyScalar(1 - 0.35 * at.night);
    this.snowfall.update(this.time, this.camRig.camera.position, this.snowTint, tuning.fx.snowfall, this.renderer.domElement.height);
    this.particles.setLight(this.snowTint);
    this.streamer.update(r.pos.x, r.pos.z, 2);
    this.features.update(r.pos.z, tuning.world.viewDistance, this.time);
    this.flightFx.update(r, renderPos, realDt, this.time, this.state === 'run');
    // Scrape: loud when the board slides, a soft hiss from a clean carve.
    this.audio.update(speed, Math.max(Math.min(1, r.edge.skid / 3), 0.4 * Math.min(1, r.carve / 20)), r.mode === 'riding', r.surface === 'ice');

    if (this.state === 'run') this.hud.setStats(speed, r.distance, this.finishAt);
    const c = this.score.combo;
    this.hud.setScore(c.banked, c.pot, c.multiplier, c.timer / tuning.score.comboTime, this.state === 'run');
    this.hud.setBalance(this.state === 'run' && r.mode === 'grinding', r.grind.balance);
    this.hud.update(realDt);

    this.renderer.render(this.scene, this.camRig.camera);
    this.updateStats(realDt);
  }

  private updateStats(dt: number): void {
    const f = this.fpsAcc;
    f.frames++;
    f.time += dt;
    if (f.time < 1) return;
    const fps = f.frames / f.time;
    f.frames = 0;
    f.time = 0;
    // Dynamic resolution: trade sharpness for frame rate.
    if (!this.opts.smoke) {
      if (fps < 50 && this.dpr > 1) this.setDpr(this.dpr - 0.25);
      else if (fps > 58 && this.dpr < this.maxDpr) this.setDpr(this.dpr + 0.25);
    }
    const s = this.debug.stats;
    const info = this.renderer.info.render;
    s.fps = Math.round(fps);
    s.calls = info.calls;
    s.triangles = info.triangles;
    s.tiles = this.streamer.tileCount;
    s.dpr = this.dpr;
    s.speedKmh = Math.round(this.rider.speed * 3.6);
    s.mode = this.rider.mode;
    s.surface = this.rider.surface;
  }

  private setDpr(d: number): void {
    this.dpr = Math.max(1, Math.min(this.maxDpr, d));
    this.renderer.setPixelRatio(this.dpr);
  }

  private viewW = 0;
  private viewH = 0;

  /**
   * Match the drawing buffer and camera to the real on-screen size.
   * The canvas is sized by CSS (100% of the fixed #app), never by inline pixels, because
   * iOS Home Screen apps can report a stale (portrait) size at launch and miss the
   * resize event after rotating. render() calls this every frame; it only acts on change.
   */
  private resize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w === this.viewW && h === this.viewH) return;
    this.viewW = w;
    this.viewH = h;
    this.renderer?.setSize(w, h, false);
    this.camRig?.resize(w, h);
  }

  private forceResize(): void {
    this.viewW = this.viewH = 0;
    this.resize();
  }

  /** Steps needed by tests/tools that run without rAF. */
  static readonly dt = SIM_DT;
}
