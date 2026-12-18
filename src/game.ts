// Wires world, rider, camera, input, FX, audio and UI together.
// App states: title (autopilot rides in the background) → run.

import * as THREE from 'three';
import { tuning } from './config/tuning';
import { FixedLoop, SIM_DT } from './core/loop';
import { createTerrain, type TerrainSampler } from './world/terrain';
import { TerrainStreamer } from './world/chunks';
import { Sky } from './world/sky';
import { Rider, wrapAngle, type RiderInput } from './player/rider';
import { PrimitiveRider } from './rider/primitiveRider';
import { CameraRig } from './camera/cameraRig';
import { Input } from './input/input';
import { SnowParticles } from './fx/particles';
import { AudioEngine } from './audio/audio';
import { Hud } from './ui/hud';
import { strings } from './ui/strings';
import { Autopilot } from './debug/autopilot';
import { DebugPanel } from './debug/debugPanel';
import { FlightFx } from './fx/flightFx';
import { Features } from './world/features';
import { ScoreKeeper } from './tricks/scoreKeeper';
import { fmt } from './ui/hud';

type AppState = 'title' | 'run';

/** Carve-boost spark colours per level. */
const BOOST_COLORS = [0x6fd3ff, 0xffa53a, 0xff5ad8];
const Y_UP = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const X_AXIS = new THREE.Vector3(1, 0, 0);

export interface GameOptions {
  autopilot: boolean; // bot rides during the run (smoke test)
  smoke: boolean; // skip the title, deterministic-ish settings
  debug: boolean;
}

export class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  private terrain!: TerrainSampler;
  private streamer!: TerrainStreamer;
  private rider!: Rider;
  private readonly sky: Sky;
  private readonly visual = new PrimitiveRider();
  private camRig!: CameraRig;
  private readonly input: Input;
  private readonly particles = new SnowParticles();
  private readonly audio = new AudioEngine();
  private readonly hud: Hud;
  private autopilot!: Autopilot;
  private flightFx!: FlightFx;
  private features!: Features;
  private score = new ScoreKeeper();
  private tricksLanded = 0;
  private boosts = 0;
  private slowTimer = 0;
  private slowScale = 1;
  private readonly debug = new DebugPanel();
  private readonly loop: FixedLoop;
  private state: AppState = 'title';
  private paused = false;
  private time = 0;
  private dpr: number;
  private readonly maxDpr: number;
  private fpsAcc = { frames: 0, time: 0 };
  private readonly renderPos = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private wingBlend = 0;
  private readonly tiltQ = new THREE.Quaternion();
  private readonly q1 = new THREE.Quaternion();
  private readonly q2 = new THREE.Quaternion();
  private readonly q3 = new THREE.Quaternion();
  private readonly q4 = new THREE.Quaternion();
  private readonly q5 = new THREE.Quaternion();
  private carveLean = 0; // rad, visual bank into the turn (right positive)
  private flipTurn = 0; // 0..1: body turned 90° to face downhill during a flip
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

    this.sky = new Sky(this.scene, tuning.world.viewDistance);
    this.scene.add(this.visual.object, this.particles.points);
    this.buildWorld();

    this.hud = new Hud(container);
    this.makeFlightFx();
    this.input = new Input(this.renderer.domElement);
    this.input.onTap = () => this.onTap();
    this.input.onThreeFingerTap = () => this.debug.toggle();
    this.input.onKey = (code) => {
      if (code === 'F1' || code === 'Backquote') this.debug.toggle();
      if (code === 'KeyR' && this.state === 'run') this.startRun();
    };
    this.input.onStick = (o, y, c) => this.hud.setStick(o, y, c);
    this.hud.onWings = () => this.input.pressWings();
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
    if (opts.smoke || opts.autopilot) {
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
    this.streamer = new TerrainStreamer(this.terrain, tuning.world.seed);
    this.scene.add(this.streamer.group);
    this.rider = new Rider(this.terrain, this.streamer.colliders);
    this.camRig = new CameraRig(this.terrain);
    this.autopilot = new Autopilot(this.terrain);
    this.features = new Features(this.terrain);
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
      boosts: this.boosts,
      grades: this.grades.join(','),
      speedKmh: this.rider.speed * 3.6,
      distance: this.rider.distance,
      crashes: this.rider.crashes,
      fps: this.debug.stats.fps,
      calls: this.debug.stats.calls,
      triangles: this.debug.stats.triangles,
    };
  }

  private startRun(titleMode = false): void {
    this.score = new ScoreKeeper();
    this.rider.reset(-8, titleMode ? 10 : 8);
    this.streamer.update(this.rider.pos.x, this.rider.pos.z, Infinity);
    this.camRig.snap(this.rider.pos, this.rider.vel);
  }

  private onTap(): void {
    this.audio.unlock();
    if (this.paused) {
      this.setPaused(false);
      return;
    }
    if (this.state === 'title') {
      this.state = 'run';
      this.hud.showTitle(false);
      this.startRun();
      this.audio.start();
    }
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
    const bot = this.state === 'title' || this.opts.autopilot;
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
    this.score.step(dt, this.rider, this.rider.events);
    this.handleScore();
    this.handleEvents();
    this.time += dt;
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
        case 'charge':
          this.audio.charge(e.level);
          break;
        case 'boost':
          this.boosts++;
          this.audio.boost(e.level);
          this.camRig.kick(0.15 + 0.08 * e.level);
          this.particles.setTint(BOOST_COLORS[e.level - 1]);
          this.particles.burst(this.rider.pos, this.rider.vel, 12 + 8 * e.level, 0.6);
          this.particles.setTint();
          if (this.state === 'run') this.hud.pushFeed(strings.boost[e.level - 1], 'boost');
          break;
        case 'respawn':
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
    this.renderPos.lerpVectors(r.prevPos, r.pos, alpha);
    const heading = r.prevHeading + (r.heading - r.prevHeading) * alpha;

    // Rider visual: yaw from heading, tilt to the slope normal.
    const o = this.visual.object;
    o.position.copy(this.renderPos);
    if (r.mode === 'wingsuit') {
      // Flight attitude: yaw, pitch along the flight path, bank, plus barrel roll.
      const f = r.flight;
      const roll = r.rollTimer > 0 ? r.rollDir * Math.PI * 2 * (1 - r.rollTimer / tuning.wingsuit.barrelRollTime) : 0;
      const target = new THREE.Quaternion().setFromEuler(new THREE.Euler(f.gamma, -heading, -f.phi - roll, 'YXZ'));
      o.quaternion.slerp(target, Math.min(1, realDt * 12));
    } else {
      // Tilt to the snow (smoothed), then yaw (spins), flip and press directly so fast spins stay crisp.
      const up = r.mode === 'riding' ? r.normal : this.tmp.set(0, 1, 0);
      const tilt = this.q1.setFromUnitVectors(Y_UP, up);
      this.tiltQ.slerp(tilt, r.mode === 'riding' ? Math.min(1, realDt * 20) : Math.min(1, realDt * 5));
      const yaw = this.q2.setFromAxisAngle(Y_UP, -heading);
      const pitch = (r.mode === 'air' ? -r.air.flip : 0) + (r.press === 'nose' ? -0.22 : r.press === 'tail' ? 0.22 : 0);
      const flip = this.q3.setFromAxisAngle(X_AXIS, pitch);

      // Carve bank: rider and board lean into the turn together, pivoting on the edge.
      // Mix of the real turn (tan lean = v·ω / g) and the thumb, so it answers right away.
      const maxLean = (tuning.riding.maxLeanDeg * Math.PI) / 180;
      let leanTarget = 0;
      if (r.mode === 'riding' && r.speed > 2) {
        const omega = wrapAngle(r.heading - r.prevHeading) * 60;
        const physical = Math.atan((r.speed * omega) / tuning.riding.gravity);
        const fromThumb = r.steer * maxLean * 0.75 * Math.min(1, r.speed / 12);
        leanTarget = Math.max(-maxLean, Math.min(maxLean, physical * 0.6 + fromThumb));
      } else if (r.mode === 'grinding') {
        leanTarget = r.grind.balance * 0.35;
      }
      this.carveLean += (leanTarget - this.carveLean) * Math.min(1, realDt * tuning.riding.leanResponse);
      const bank = this.q4.setFromAxisAngle(Z_AXIS, -this.carveLean);

      // Flips: turn the body 90° to face down the hill (board across), tuck, then flip.
      const flipping = r.mode === 'air' && (Math.abs(r.air.flipTarget - r.air.flip) > 0.05 || Math.abs(wrapAngle(r.air.flip)) > 0.35);
      this.flipTurn += ((flipping ? 1 : 0) - this.flipTurn) * Math.min(1, realDt * 10);
      const turn = this.q5.setFromAxisAngle(Y_UP, (r.switchStance ? -1 : 1) * (Math.PI / 2) * this.flipTurn);
      o.quaternion.copy(this.tiltQ).multiply(yaw).multiply(bank).multiply(flip).multiply(turn);
      if (r.press) o.position.y += 0.18;
    }
    this.wingBlend += ((r.mode === 'wingsuit' ? 1 : 0) - this.wingBlend) * Math.min(1, realDt * 8);
    const speed = r.speed;
    this.visual.setPose({
      lean: r.mode === 'crashed' ? 0 : r.mode === 'grinding' ? r.grind.balance * 2 : r.steer * Math.min(1, speed / 10),
      bank: this.carveLean / ((tuning.riding.maxLeanDeg * Math.PI) / 180),
      crouch: Math.max(r.tuck ? 0.5 + r.charge * 0.5 : 0, this.flipTurn, (Math.abs(this.carveLean) / ((tuning.riding.maxLeanDeg * Math.PI) / 180)) * 0.55),
      squash: r.squash,
      air: r.mode === 'air',
      tumble: r.mode === 'crashed' ? 1 - r.crashTimer / tuning.crash.tumbleTime : 0,
      time: this.time,
      wingsuit: this.wingBlend,
      flare: r.flareTimer > 0 ? 1 : 0,
      grab: r.mode === 'air' && r.air.grab !== null,
      switchStance: r.switchStance,
    });

    // Carve spray from the board edge.
    if (r.mode === 'riding' && speed > 3) {
      const carve = Math.min(1, r.carve / 12);
      const powder = r.surface === 'powder' ? 1.8 : r.surface === 'ice' ? 0.3 : 1;
      const amount = Math.min(1, (0.15 + carve) * (speed / 20)) * powder;
      r.forward(this.side);
      this.side.set(-this.side.z, 0, this.side.x).multiplyScalar(-Math.sign(r.steer || 1));
      // A charged carve sprays coloured sparks (blue → orange → pink), like a drift.
      const level = r.carveLevel;
      if (level > 0) this.particles.setTint(BOOST_COLORS[level - 1]);
      this.particles.spray(this.renderPos, r.vel, this.side, Math.max(amount, level > 0 ? 0.5 : 0), tuning.fx.sprayRate, realDt);
      this.particles.setTint();
    }
    // Boost trail behind the board.
    if (r.mode === 'riding' && r.boostTimer > 0) {
      this.particles.setTint(0xffd27a);
      this.particles.trail(this.renderPos, 3);
      this.particles.setTint();
    }
    this.particles.update(realDt);

    this.camRig.update(this.renderPos, r.vel, realDt);
    this.sky.update(this.camRig.camera, this.renderPos);
    this.streamer.update(r.pos.x, r.pos.z, 2);
    this.features.update(r.pos.z, tuning.world.viewDistance, this.time);
    this.flightFx.update(r, this.renderPos, realDt, this.time, this.state === 'run');
    this.audio.update(speed, Math.min(1, r.carve / 10), r.mode === 'riding', r.surface === 'ice');

    if (this.state === 'run') this.hud.setStats(speed, r.distance);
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
