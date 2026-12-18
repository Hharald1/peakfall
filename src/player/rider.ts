// Rider physics: arcade snowboarding on the heightfield, stepped at a fixed 60 Hz.

import { Vector3 } from 'three';
import { tuning, type Surface } from '../config/tuning';
import type { TerrainSampler } from '../world/terrain';
import type { ColliderHash } from '../world/props';
import { Flight } from './wingsuit';
import { approach, gradeLanding, type LandingGrade } from './landing';
import { scanProximity, type ProximityResult } from './proximity';
import { AirTricks, GRAB_BY_DIR, type GrabDir } from '../tricks/airTricks';
import type { AirTrick } from '../tricks/naming';
import { Grind, findMount, railHeading, type GrindMount } from './grind';

export type RiderMode = 'riding' | 'air' | 'grinding' | 'wingsuit' | 'crashed';

export interface RiderInput {
  steer: number; // -1..1
  hold: boolean; // tuck + charge (riding) / arms in (wingsuit)
  released: boolean; // true on the step the hold was released → ollie
  pitch?: number; // -1 dive .. +1 pull up (wingsuit)
  deploy?: boolean; // WINGS
  flare?: boolean; // swipe up
  roll?: number; // -1 / +1 barrel roll
  spin?: number; // −1 / +1: swipe left/right in the air
  flip?: number; // +1 front / −1 back: swipe up/down in the air
  grabDir?: GrabDir; // direction of the held right thumb (picks the grab)
  press?: 'nose' | 'tail' | null; // right thumb held and dragged up/down on the snow
}

/** A finished air phase that went well (landed on snow or onto a rail). */
export interface AirResult extends AirTrick {
  grabTime: number;
  landedSwitch: boolean;
  airTime: number;
}

export type RiderEvent =
  | { type: 'pop'; strength: number }
  | { type: 'takeoff' }
  | { type: 'land'; impact: number; surface: Surface; grade?: LandingGrade; flightTime?: number }
  | { type: 'air'; result: AirResult }
  | { type: 'grind'; name: string }
  | { type: 'grindEnd'; clean: boolean }
  | { type: 'crash'; reason: CrashReason }
  | { type: 'deploy'; first: boolean }
  | { type: 'flare' }
  | { type: 'roll'; dir: number }
  | { type: 'respawn' }
  | { type: 'charge'; level: number } // carve held long enough for the next boost level
  | { type: 'boost'; level: number }; // carve released: speed kick

const UP = new Vector3(0, 1, 0);
const tmpN = new Vector3();
const tmpF = new Vector3();
const tmpS = new Vector3();
const tmpV = new Vector3();

export type CrashReason = 'impact' | 'angle' | 'obstacle' | 'bail' | 'stall' | 'grab' | 'flip' | 'rail';

const physicsSurface = (s: Surface): Exclude<Surface, 'rock'> => (s === 'rock' ? 'groomed' : s);

export class Rider {
  readonly pos = new Vector3();
  readonly prevPos = new Vector3();
  readonly vel = new Vector3();
  readonly normal = new Vector3(0, 1, 0);
  heading = 0; // yaw; 0 = facing −Z (downhill)
  prevHeading = 0;
  mode: RiderMode = 'riding';
  steer = 0; // smoothed steer
  tuck = false;
  charge = 0;
  carve = 0; // sideways slip removed this step (m/s²) – drives spray and scrape
  carveCharge = 0; // s the current carve has been held (drift-style boost)
  private carveSide = 0; // −1 / +1 side of the held carve, 0 = none
  boostTimer = 0; // s of boost push left
  private boostAccel = 0;
  carving = false; // stick pulled far enough (and the board far enough across) for a real carve
  /** Visual-only corrections (snapping onto a rail, lining up after a landing): the renderer eases these in. */
  snapYaw = 0;
  readonly snapPos = new Vector3();
  surface: Surface = 'groomed';
  airTime = 0;
  crashTimer = 0;
  squash = 0; // 0..1 landing compression, decays
  distance = 0; // meters travelled downhill (−Z)
  crashes = 0;
  readonly events: RiderEvent[] = [];
  // Wingsuit
  readonly flight = new Flight();
  clearance = 0; // m of air under the rider
  canDeploy = false;
  flareTimer = 0;
  rollTimer = 0;
  rollDir = 0;
  flightTime = 0;
  prox: ProximityResult = { distance: 99, tier: 'NONE', multiplier: 0, timeToImpact: Infinity };
  private lastDeployCliff = -1;
  // Tricks
  readonly air = new AirTricks();
  readonly grind = new Grind();
  switchStance = false;
  press: 'nose' | 'tail' | null = null;
  private airBase = 0; // board heading in the air before spins
  private grabArmed = false;
  private holdAir = 0;
  private grindCooldown = 0;

  private readonly safePos = new Vector3();
  private safeHeading = 0;
  private safeTimer = 0;
  private startZ = 0;

  constructor(
    private readonly terrain: TerrainSampler,
    private readonly colliders: ColliderHash,
  ) {}

  /** Place the rider at the top of the course, moving downhill. */
  reset(z = -8, speed = 8): void {
    const x = this.terrain.spineX(z);
    this.pos.set(x, this.terrain.height(x, z), z);
    this.prevPos.copy(this.pos);
    this.heading = this.prevHeading = 0;
    this.vel.set(0, 0, -speed);
    this.alongSlope(speed);
    this.mode = 'riding';
    this.charge = 0;
    this.carveCharge = 0;
    this.carveSide = 0;
    this.boostTimer = 0;
    this.crashTimer = 0;
    this.airTime = 0;
    this.distance = 0;
    this.crashes = 0;
    this.switchStance = false;
    this.startZ = z;
    this.safePos.copy(this.pos);
    this.safeHeading = 0;
    this.events.length = 0;
  }

  get speed(): number {
    return this.vel.length();
  }

  /** Point the velocity along the snow (tangent plane) so a spawn doesn't launch off the slope. */
  private alongSlope(speed: number): void {
    const n = this.terrain.normal(this.pos.x, this.pos.z, tmpN) as Vector3;
    this.normal.copy(n);
    this.vel.addScaledVector(n, -this.vel.dot(n)).normalize().multiplyScalar(speed);
  }

  /** Heading that points straight down the course line just ahead. */
  courseHeading(): number {
    const z = this.pos.z;
    const ahead = 12;
    const dx = this.terrain.spineX(z - ahead) - this.terrain.spineX(z);
    // Unwrapped near the current heading so the board never spins a full turn.
    return this.heading + wrapAngle(Math.atan2(dx, ahead) - this.heading);
  }

  /** Board forward direction in the XZ plane. */
  forward(out: Vector3): Vector3 {
    return out.set(Math.sin(this.heading), 0, -Math.cos(this.heading));
  }

  step(dt: number, input: RiderInput): void {
    this.prevPos.copy(this.pos);
    this.prevHeading = this.heading;
    const r = tuning.riding;
    this.steer += (input.steer - this.steer) * (1 - Math.exp(-r.steerResponse * dt));
    this.squash *= Math.exp(-6 * dt);
    this.grindCooldown -= dt;
    if (this.mode !== 'riding') this.press = null;

    if (this.mode === 'crashed') {
      this.stepCrashed(dt);
    } else if (this.mode === 'riding') {
      this.stepRiding(dt, input);
    } else if (this.mode === 'grinding') {
      this.stepGrinding(dt, input);
    } else if (this.mode === 'wingsuit') {
      this.stepWingsuit(dt, input);
    } else {
      this.stepAir(dt, input);
    }
    this.distance = Math.max(this.distance, this.startZ - this.pos.z);
  }

  private stepRiding(dt: number, input: RiderInput): void {
    const r = tuning.riding;
    const t = this.terrain;
    const g = r.gravity;
    const n = t.normal(this.pos.x, this.pos.z, tmpN) as Vector3;
    this.normal.copy(n);
    this.surface = t.surface(this.pos.x, this.pos.z);
    const surf = physicsSurface(this.surface);
    const speed = this.vel.length();

    // Steering: the thumb sets a carve angle relative to the course direction,
    // capped at maxCarveDeg, so you can never turn across or back up the hill.
    // Progressive: a small drag is a gentle turn, only a big drag turns hard (and carves).
    // The board eases toward the angle (fast at first, softly at the end) – no jerks.
    // Let go and the board swings back down the line. Turn rate drops a little at speed.
    const speedT = Math.min(1, speed / 25);
    const rate = r.turnRate * (1 + (r.highSpeedTurnFactor - 1) * speedT);
    const target = this.courseHeading() + carveAngle(this.steer);
    const diff = wrapAngle(target - this.heading);
    this.heading += Math.sign(diff) * Math.min(Math.abs(diff) * r.steerEase, rate) * dt;

    // Nearly stopped: the board swings toward the fall line so you never get stuck.
    if (speed < r.minSpeedForGrip) {
      const fall = Math.atan2(n.x, -n.z);
      const diff = wrapAngle(fall - this.heading);
      this.heading += diff * Math.min(1, 2.5 * (1 - speed / r.minSpeedForGrip) * dt);
    }

    this.stepCarveBoost(dt, speed);

    // Gravity, then the snow pushes back (remove the into-surface component).
    this.vel.y -= g * dt;
    const vn = this.vel.dot(n);
    if (vn < 0) this.vel.addScaledVector(n, -vn);

    // Carving: sideways slip is removed by edge grip, most of it turns into forward speed.
    const f = this.forward(tmpF);
    f.addScaledVector(n, -f.dot(n)).normalize();
    const side = tmpS.crossVectors(n, f).normalize();
    let along = this.vel.dot(f);
    const sideV = this.vel.dot(side);
    const normalV = this.vel.dot(n);
    const newSide = sideV * Math.exp(-r.grip[surf] * dt);
    const removed = Math.abs(sideV) - Math.abs(newSide);
    // Grip rotates the velocity toward the board instead of creating speed:
    // keep the planar speed, minus a loss for the share that doesn't carve cleanly.
    const planar = Math.hypot(along, sideV);
    const loss = planar > 1e-3 ? (removed / planar) * (1 - r.carveEfficiency) : 0;
    const kept = planar * (1 - loss);
    along = Math.sign(along || 1) * Math.sqrt(Math.max(0, kept * kept - newSide * newSide));
    this.carve = removed / dt;
    this.vel.copy(f).multiplyScalar(along).addScaledVector(side, newSide).addScaledVector(n, normalV);

    // Friction and air drag.
    this.tuck = input.hold;
    const k = this.tuck ? r.tuckDrag : r.drag;
    const v = this.vel.length();
    if (v > 1e-4) {
      const decel = r.friction[surf] * g * Math.max(0, n.y) + k * v * v;
      this.vel.multiplyScalar(Math.max(0, v - decel * dt) / v);
    }

    // Carve boost push along the board.
    if (this.boostTimer > 0) {
      const push = Math.min(dt, this.boostTimer);
      this.vel.addScaledVector(f, this.boostAccel * push);
      this.boostTimer -= dt;
    }

    // Nose/tail press: hold the right thumb and drag it up/down.
    this.press = input.hold && input.press && speed > 4 ? input.press : null;

    // Charge while holding; release = ollie.
    if (input.hold) this.charge = Math.min(1, this.charge + dt / r.chargeTime);
    if (input.released) {
      const h = r.ollieMinHeight + (r.ollieMaxHeight - r.ollieMinHeight) * this.charge;
      const pop = Math.sqrt(2 * g * h);
      this.vel.addScaledVector(n, pop);
      this.charge = 0;
      this.events.push({ type: 'pop', strength: h });
      this.takeOff();
      this.pos.addScaledVector(this.vel, dt);
      return;
    }

    this.pos.addScaledVector(this.vel, dt);

    // Stay glued unless the terrain drops away faster than we can follow (crests).
    const ground = t.height(this.pos.x, this.pos.z);
    const gap = this.pos.y - ground;
    if (gap <= r.snapTolerance) {
      this.pos.y = ground;
    } else {
      this.takeOff();
    }

    if (this.checkObstacle()) return;
    if (this.tryMount(false)) return;
    this.updateSafePoint(dt);
  }

  private tryMount(airborne: boolean): boolean {
    if (this.grindCooldown > 0) return false;
    const m = findMount(this.terrain, this.pos, this.vel, this.heading, airborne);
    if (!m) return false;
    if (airborne && !this.finishAir()) return true; // crashed (still grabbing / mid-flip)
    this.startGrind(m);
    return true;
  }

  private startGrind(m: GrindMount): void {
    const dir = tmpF.set(m.rail.x1 - m.rail.x0, 0, m.rail.z1 - m.rail.z0).normalize();
    this.grind.start(m, this.vel.x * dir.x + this.vel.z * dir.z);
    const base = railHeading(m.rail) + (m.reverse ? Math.PI : 0) + (m.boardslide ? Math.PI / 2 : 0);
    const before = tmpV.copy(this.pos);
    this.grind.position(this.pos);
    this.snapTo(before, this.heading + wrapAngle(base - this.heading));
    this.mode = 'grinding';
    this.press = null;
    this.events.push({ type: 'grind', name: this.grind.name });
  }

  private stepGrinding(dt: number, input: RiderInput): void {
    const res = this.grind.step(dt, this.steer);
    this.grind.position(this.pos);
    this.grind.velocity(this.vel);
    const base = railHeading(this.grind.rail!) + (this.grind.reverse ? Math.PI : 0);
    this.heading = this.heading + wrapAngle(base + (this.grind.boardslide ? Math.PI / 2 : 0) - this.heading);
    if (res === 'fall') {
      this.events.push({ type: 'grindEnd', clean: false });
      return this.crash('rail');
    }
    if (res === 'end' || input.released) {
      if (input.released) {
        this.vel.y += Math.sqrt(2 * tuning.riding.gravity * tuning.rails.popHeight);
        this.events.push({ type: 'pop', strength: tuning.rails.popHeight });
      }
      // Leave the rail lined up so you can land (a boardslide turns back straight).
      this.snapTo(tmpV.copy(this.pos), this.heading + wrapAngle(base - this.heading));
      this.grindCooldown = 0.4;
      this.events.push({ type: 'grindEnd', clean: true });
      this.takeOff();
      this.pos.addScaledVector(this.vel, dt);
    }
  }

  private stepAir(dt: number, input: RiderInput): void {
    const r = tuning.riding;
    const g = r.gravity;
    this.airTime += dt;
    this.tuck = input.hold;
    if (input.hold) this.charge = Math.min(1, this.charge + dt / r.chargeTime);
    if (input.released) this.charge = 0;

    // Light air control: rotate the board and a little of the velocity.
    // The board stays within airMaxAngleDeg of the flight direction, so steering
    // in the air can't make you land sideways (spins get their own input in M3).
    const before = this.airBase;
    const velHeading = this.airBase + wrapAngle(Math.atan2(this.vel.x, -this.vel.z) - this.airBase);
    const target = velHeading + (this.steer * r.airMaxAngleDeg * Math.PI) / 180;
    const diff = wrapAngle(target - this.airBase);
    this.airBase += Math.sign(diff) * Math.min(Math.abs(diff), r.airTurnRate * dt);
    rotateY(this.vel, (this.airBase - before) * 0.35);

    // Tricks: swipes spin and flip; a hold that starts in the air is a grab.
    if (!input.hold) this.grabArmed = true;
    this.holdAir = input.hold && this.grabArmed ? this.holdAir + dt : 0;
    const grabbing = this.holdAir > tuning.tricks.grabMinHold;
    this.air.step(dt, {
      spin: input.spin ?? 0,
      flip: input.flip ?? 0,
      grab: grabbing ? GRAB_BY_DIR[input.grabDir ?? 'none'] : null,
    });
    this.heading = this.airBase + this.air.spin;

    this.vel.y -= g * dt;
    const v = this.vel.length();
    if (v > 1e-4) this.vel.multiplyScalar(Math.max(0, v - r.drag * v * v * dt) / v);
    this.pos.addScaledVector(this.vel, dt);

    if (this.checkObstacle()) return;

    const ground = this.terrain.height(this.pos.x, this.pos.z);
    this.clearance = this.pos.y - ground;
    this.canDeploy = this.clearance >= tuning.wingsuit.minClearance;
    if (input.deploy && this.canDeploy) return this.deploy();
    if (this.tryMount(true)) return;
    if (this.pos.y <= ground) this.land(ground);
  }

  /** End of a clean air phase: report the trick. False if a grab or flip makes you crash. */
  private finishAir(landedSwitch = false): boolean {
    const problem = this.air.landingProblem();
    if (problem) {
      this.crash(problem);
      return false;
    }
    const result: AirResult = { ...this.air.result(), grabTime: this.air.bestGrabTime, landedSwitch, airTime: this.airTime };
    this.events.push({ type: 'air', result });
    return true;
  }

  private deploy(): void {
    const w = tuning.wingsuit;
    this.mode = 'wingsuit';
    this.canDeploy = false;
    this.flight.fromVelocity(this.vel);
    // The suit snaps open with a kick of speed so you're flying, not stalling.
    this.flight.s = Math.max(this.flight.s, w.refSpeed * 0.75);
    this.flight.gamma = Math.max(this.flight.gamma, (w.gammaGlideDeg * Math.PI) / 180);
    this.flight.phi = 0;
    this.flight.psi = this.heading + wrapAngle(this.flight.psi - this.heading);
    this.flight.velocity(this.vel);
    this.flareTimer = 0;
    this.rollTimer = 0;
    this.flightTime = 0;
    const cliff = this.terrain.cliffsBetween(this.pos.z - 50, this.pos.z + 400).filter((c) => c.z0 >= this.pos.z).pop();
    const index = cliff ? cliff.index : -2;
    this.events.push({ type: 'deploy', first: index !== this.lastDeployCliff });
    this.lastDeployCliff = index;
  }

  private stepWingsuit(dt: number, input: RiderInput): void {
    const f = tuning.flare;
    const t = this.terrain;
    this.tuck = input.hold;
    this.flightTime += dt;
    if (input.flare && this.flareTimer <= 0) {
      this.flareTimer = f.duration;
      this.events.push({ type: 'flare' });
    }
    if (input.roll && this.rollTimer <= 0) {
      this.rollTimer = tuning.wingsuit.barrelRollTime;
      this.rollDir = Math.sign(input.roll);
      this.events.push({ type: 'roll', dir: this.rollDir });
    }
    this.rollTimer = Math.max(0, this.rollTimer - dt);

    const flaring = this.flareTimer > 0;
    if (flaring) {
      // FLARE: the suit stops gliding; speed into the slope below settles to a soft touch,
      // and a little forward speed bleeds off. Too early and it runs out before the snow.
      this.flareTimer -= dt;
      const n = t.normal(this.pos.x, this.pos.z, tmpN) as Vector3;
      const vn = this.vel.dot(n);
      const settle = -f.settleSpeed;
      this.vel.addScaledVector(n, (settle - vn) * (1 - Math.exp(-f.normalDamping * dt)));
      this.vel.multiplyScalar(1 - (f.speedLoss * dt) / f.duration);
      this.flight.fromVelocity(this.vel, true);
      this.flight.stallTimer = 0;
    } else {
      const tumble = this.flight.step(dt, { steer: this.steer, pitch: input.pitch ?? 0, tuck: input.hold });
      if (tumble) return this.crash('stall');
      this.flight.velocity(this.vel);
    }
    this.heading = this.flight.psi;
    this.pos.addScaledVector(this.vel, dt);
    this.prox = scanProximity(t, this.colliders, this.pos, this.vel);
    if (this.checkObstacle()) return;

    const ground = t.height(this.pos.x, this.pos.z);
    this.clearance = this.pos.y - ground;
    if (this.pos.y <= ground) this.landWingsuit(ground);
  }

  private landWingsuit(ground: number): void {
    const n = this.terrain.normal(this.pos.x, this.pos.z, tmpN) as Vector3;
    this.surface = this.terrain.surface(this.pos.x, this.pos.z);
    const a = approach(this.vel, n);
    // Flying into a wall is never a landing.
    const grade = n.y < 0.45 ? 'BAIL' : gradeLanding(a.normalSpeed, a.angleDeg, this.surface);
    this.pos.y = ground;
    this.events.push({ type: 'land', impact: a.normalSpeed, surface: this.surface, grade, flightTime: this.flightTime });
    this.flareTimer = 0;
    this.prox = { distance: 99, tier: 'NONE', multiplier: 0, timeToImpact: Infinity };
    if (grade === 'BAIL') return this.crash('bail');
    // Wings fold, the board hits the snow, and you ride on at the same speed.
    this.vel.addScaledVector(n, -this.vel.dot(n));
    if (grade === 'PERFECT') this.vel.multiplyScalar(tuning.flare.perfectBoost);
    this.snapTo(tmpV.copy(this.pos), this.heading + wrapAngle(Math.atan2(this.vel.x, -this.vel.z) - this.heading));
    this.mode = 'riding';
    this.normal.copy(n);
    this.squash = Math.min(1, a.normalSpeed * tuning.landing.squashPerImpact + 0.25);
  }

  private land(ground: number): void {
    const l = tuning.landing;
    const n = this.terrain.normal(this.pos.x, this.pos.z, tmpN) as Vector3;
    if (n.y < 0.45) {
      // Brushing a cliff face: slide off it and keep falling instead of "landing" on a wall.
      this.pos.y = ground + 0.05;
      const into = this.vel.x * n.x + this.vel.z * n.z;
      if (into < 0) {
        this.vel.x -= n.x * into;
        this.vel.z -= n.z * into;
      }
      this.vel.x += n.x * 1.5;
      this.vel.z += n.z * 1.5;
      return;
    }
    this.surface = this.terrain.surface(this.pos.x, this.pos.z);
    const surf = physicsSurface(this.surface);
    const vn = this.vel.dot(n);
    const impact = Math.max(0, -vn);
    const tangent = tmpV.copy(this.vel).addScaledVector(n, -vn);
    const f = this.forward(tmpF);
    f.addScaledVector(n, -f.dot(n)).normalize();
    const tl = tangent.length();
    const cos = tl > 0.5 ? f.dot(tangent) / tl : 1;
    const angle = (Math.acos(Math.min(1, Math.abs(cos))) * 180) / Math.PI;

    this.pos.y = ground;
    if (impact > l.maxImpact[surf]) return this.crash('impact');
    if (angle > l.maxAngleDeg) return this.crash('angle');
    if (!this.finishAir(cos < 0)) return;

    if (cos < 0) {
      // Landed backward: ride on switch (the board is symmetric; only the stance flips).
      this.heading += Math.PI;
      this.prevHeading += Math.PI; // the body doesn't move; only the stance label flips
      this.switchStance = !this.switchStance;
    }
    this.vel.copy(tangent);
    this.mode = 'riding';
    this.normal.copy(n);
    this.squash = Math.min(1, impact * l.squashPerImpact + 0.15);
    this.events.push({ type: 'land', impact, surface: this.surface });
  }

  /**
   * Jump the physics to a new heading (and from position `before` to the current one)
   * without a visual pop: the interpolation start moves along, and the renderer gets
   * the difference to ease out over a few frames.
   */
  private snapTo(before: Vector3, heading: number): void {
    const dh = heading - this.heading;
    this.heading = heading;
    this.prevHeading += dh;
    this.snapYaw -= dh;
    this.prevPos.add(this.pos).sub(before);
    this.snapPos.add(before).sub(this.pos);
  }

  /** Current carve-boost level (0 = not charged yet). */
  get carveLevel(): number {
    return tuning.boost.levelTimes.filter((t) => this.carveCharge >= t).length;
  }

  /**
   * Drift-style boost: hold a deep carve to charge (levels at levelTimes),
   * then switch edge or straighten out to cash it in as a short speed kick.
   */
  private stepCarveBoost(dt: number, speed: number): void {
    const B = tuning.boost;
    const angle = wrapAngle(this.heading - this.courseHeading());
    this.carving =
      Math.abs(this.steer) >= tuning.riding.carveThreshold &&
      Math.abs(angle) >= (B.minCarveDeg * Math.PI) / 180 &&
      Math.sign(angle) === Math.sign(this.steer) &&
      speed >= B.minSpeed;
    const side = this.carving ? Math.sign(angle) : 0;
    if (side !== 0 && side === this.carveSide) {
      const before = this.carveLevel;
      this.carveCharge += dt;
      const after = this.carveLevel;
      if (after > before) this.events.push({ type: 'charge', level: after });
      return;
    }
    const level = this.carveLevel;
    if (this.carveSide !== 0 && level > 0) {
      this.boostTimer = B.time;
      this.boostAccel = B.speeds[level - 1] / B.time;
      this.events.push({ type: 'boost', level });
    }
    this.carveSide = side;
    this.carveCharge = 0;
  }

  private takeOff(): void {
    // Leaving the snow drops an uncashed carve charge.
    this.carveCharge = 0;
    this.carveSide = 0;
    this.carving = false;
    this.mode = 'air';
    this.airTime = 0;
    this.air.start(this.switchStance);
    this.airBase = this.heading;
    this.grabArmed = false;
    this.holdAir = 0;
    this.press = null;
    this.events.push({ type: 'takeoff' });
  }

  private checkObstacle(): boolean {
    if (this.colliders.hit(this.pos.x, this.pos.y, this.pos.z, 0.35)) {
      // Bounce back a little so the tumble doesn't happen inside the tree.
      this.vel.multiplyScalar(-0.25);
      this.crash('obstacle');
      return true;
    }
    return false;
  }

  private crash(reason: CrashReason): void {
    this.mode = 'crashed';
    this.press = null;
    this.air.start(this.switchStance);
    this.canDeploy = false;
    this.flareTimer = 0;
    this.prox = { distance: 99, tier: 'NONE', multiplier: 0, timeToImpact: Infinity };
    this.crashTimer = tuning.crash.tumbleTime;
    this.crashes++;
    this.charge = 0;
    this.events.push({ type: 'crash', reason });
  }

  private stepCrashed(dt: number): void {
    this.crashTimer -= dt;
    this.vel.multiplyScalar(Math.exp(-tuning.crash.tumbleDrag * dt));
    this.vel.y = 0;
    this.pos.addScaledVector(this.vel, dt);
    this.pos.y = this.terrain.height(this.pos.x, this.pos.z);
    if (this.crashTimer <= 0) this.respawn();
  }

  private respawn(): void {
    this.pos.copy(this.safePos);
    this.pos.y = this.terrain.height(this.pos.x, this.pos.z);
    this.prevPos.copy(this.pos);
    this.heading = this.prevHeading = this.safeHeading;
    this.forward(this.vel);
    this.alongSlope(tuning.riding.respawnSpeed);
    this.mode = 'riding';
    this.steer = 0;
    this.events.push({ type: 'respawn' });
  }

  private updateSafePoint(dt: number): void {
    this.safeTimer += dt;
    if (this.safeTimer < tuning.crash.safePointInterval) return;
    this.safeTimer = 0;
    if (this.speed < 4 || this.surface === 'rock') return;
    if (this.colliders.nearest(this.pos.x, this.pos.z, 6) < 5) return;
    // Respawn facing down the course line rather than wherever we were pointing.
    const z = this.pos.z;
    const ahead = this.terrain.spineX(z - 20);
    this.safePos.copy(this.pos);
    this.safeHeading = Math.atan2(ahead - this.pos.x, 20);
  }
}

/**
 * Board angle (rad, relative to the course) for a stick position −1..1.
 * Progressive: small drags turn gently, full lock gives maxCarveDeg.
 */
export function carveAngle(steer: number): number {
  const r = tuning.riding;
  return Math.sign(steer) * Math.pow(Math.min(1, Math.abs(steer)), r.steerCurve) * ((r.maxCarveDeg * Math.PI) / 180);
}

/** The stick position that asks for a given board angle (inverse of carveAngle). */
export function steerForAngle(angle: number): number {
  const r = tuning.riding;
  const frac = Math.min(1, Math.abs(angle) / ((r.maxCarveDeg * Math.PI) / 180));
  return Math.sign(angle) * Math.pow(frac, 1 / r.steerCurve);
}

export function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function rotateY(v: Vector3, angle: number): void {
  v.applyAxisAngle(UP, -angle);
}
