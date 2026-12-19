// Turns the physics rider into a moving body: places and orients the visual every
// frame and eases every pose value (lean, crouch, tuck, grabs…) so nothing pops.

import * as THREE from 'three';
import { tuning } from '../config/tuning';
import { SIM_DT } from '../core/loop';
import { Smooth, Spring, smoothstep } from '../core/spring';
import { wrapAngle, type Rider, type RiderMode } from '../player/rider';
import type { TerrainSampler } from '../world/terrain';
import type { GrabName } from '../tricks/naming';
import type { RiderVisual } from './primitiveRider';

const Y_UP = new THREE.Vector3(0, 1, 0);
const X_AXIS = new THREE.Vector3(1, 0, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const DEG = Math.PI / 180;

export class RiderAnimator {
  /** Where the rider is drawn this frame (the camera follows it). */
  readonly renderPos = new THREE.Vector3();
  private readonly tiltQ = new THREE.Quaternion();
  private readonly flyQ = new THREE.Quaternion();
  private readonly rideQ = new THREE.Quaternion();
  private readonly q1 = new THREE.Quaternion();
  private readonly q2 = new THREE.Quaternion();
  private readonly q3 = new THREE.Quaternion();
  private readonly q4 = new THREE.Quaternion();
  private readonly up = new THREE.Vector3();
  private readonly n = new THREE.Vector3();
  private readonly pivot = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private readonly offset = new THREE.Vector3();
  private readonly offset2 = new THREE.Vector3();
  private readonly bank = new Smooth();
  private readonly carve = new Smooth();
  private readonly crouch = new Smooth();
  private readonly tuck = new Smooth();
  private readonly flipTurn = new Smooth();
  private readonly air = new Smooth();
  private readonly grab = new Smooth();
  private readonly tweak = new Smooth();
  private readonly press = new Smooth();
  private readonly rail = new Smooth();
  private readonly steer = new Smooth();
  private readonly wing = new Smooth();
  private readonly flare = new Smooth();
  private readonly spin = new Smooth();
  private readonly omega = new Smooth();
  private readonly brake = new Smooth();
  private brakeSide = -1; // last side he swung the board to brake (stays while the brake eases out)
  private readonly facing = new Smooth(1);
  private readonly squash = new Spring();
  private readonly flyEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private yawOffset = 0;
  private readonly posOffset = new THREE.Vector3();
  private pitchLeft = 0; // flip rotation still to settle after a landing that wasn't quite round
  private lastPitch = 0;
  private lastYaw = 0;
  private lastMode: RiderMode = 'riding';
  private lastSwitch = false;
  private facingTarget = 1;
  private primed = false;

  constructor(
    private readonly visual: RiderVisual,
    private terrain: TerrainSampler,
  ) {}

  setTerrain(terrain: TerrainSampler): void {
    this.terrain = terrain;
  }

  /** Jump straight to the rider's state (start of a run, respawn). */
  reset(): void {
    for (const s of [this.bank, this.carve, this.crouch, this.tuck, this.flipTurn, this.air, this.grab, this.tweak, this.press, this.rail, this.steer, this.wing, this.flare, this.spin, this.omega, this.brake]) s.snap(0);
    this.squash.snap(0);
    this.yawOffset = 0;
    this.posOffset.set(0, 0, 0);
    this.pitchLeft = 0;
    this.lastMode = 'riding';
    this.lastGrab = null;
    this.primed = false;
  }

  update(r: Rider, alpha: number, dt: number, time: number): void {
    const R = tuning.riding;
    // Teleport-like corrections from the physics (snapping onto a rail, lining up after
    // a landing) are eased in over a few frames instead of popping.
    this.yawOffset += r.snapYaw;
    this.posOffset.add(r.snapPos);
    r.snapYaw = 0;
    r.snapPos.set(0, 0, 0);
    const settle = Math.exp(-dt / 0.07);
    this.yawOffset *= settle;
    this.posOffset.multiplyScalar(settle);

    // Landing backward flips the stance, and the physics turns the heading 180° in the same
    // step, so the body stays put: mirror the values that live in the board's frame.
    if (this.primed && r.switchStance !== this.lastSwitch) {
      for (const sm of [this.bank, this.steer, this.press]) {
        sm.value = -sm.value;
        sm.vel = -sm.vel;
      }
      this.pitchLeft = -this.pitchLeft;
      this.lastPitch = -this.lastPitch;
    }
    this.lastSwitch = r.switchStance;

    this.renderPos.lerpVectors(r.prevPos, r.pos, alpha).add(this.posOffset);
    // (A butter spins the board on the snow, away from the way he's going.)
    const heading = r.prevHeading + (r.heading - r.prevHeading) * alpha + this.yawOffset + r.prevButter + (r.butter - r.prevButter) * alpha;
    const riding = r.mode === 'riding';
    const inAir = r.mode === 'air';
    const flying = r.mode === 'wingsuit';

    // --- Lean: a light lean for small stick moves, a deep carve only near full lock,
    // plus a little from the real turn so course bends and edge changes feel physical.
    const speedT = smoothstep(3, 11, r.speed);
    const s = riding && !r.press ? r.steer : 0;
    const deep = smoothstep(R.carveThreshold - 0.12, 1, Math.abs(s)) * speedT;
    const light = Math.min(1, Math.abs(s) / R.carveThreshold) * speedT;
    const turn = riding ? wrapAngle(r.heading - r.prevHeading) / SIM_DT : 0;
    const omega = this.omega.update(turn, 0.12, dt);
    // Brake: he sits into the hill on the edge he skids on, less as he slows down.
    if (r.brakeSide !== 0) this.brakeSide = r.brakeSide;
    const brake = this.brake.update(riding ? r.brake : 0, 0.1, dt);
    let bankTarget = Math.sign(s) * (R.lightLeanDeg * light + (R.maxLeanDeg - R.lightLeanDeg) * deep) * DEG;
    bankTarget += Math.atan((r.speed * omega) / R.gravity) * 0.25 * speedT * (1 - brake); // not from the brake swing
    const brakeLean = this.brakeSide * tuning.brake.leanDeg * DEG * smoothstep(1, 6, r.speed);
    bankTarget += (brakeLean - bankTarget) * brake;
    if (r.mode === 'grinding') bankTarget = r.grind.balance * 0.3;
    const maxLean = R.maxLeanDeg * DEG;
    const bank = this.bank.update(Math.max(-maxLean, Math.min(maxLean, bankTarget)), R.leanSmoothTime, dt);
    const carve = this.carve.update(Math.max(deep * (1 - brake), 0.4 * brake), 0.16, dt);

    // --- Flips: turn 90° to face down the hill, tuck, flip around the middle of the body.
    const flipping = inAir && (Math.abs(r.air.flipTarget - r.air.flip) > 0.05 || Math.abs(wrapAngle(r.air.flip)) > 0.35);
    const flipTurn = this.flipTurn.update(flipping ? 1 : 0, 0.07, dt);
    const tuck = this.tuck.update(flipping ? 1 : 0, 0.07, dt);
    // Coming in to land he swings out of the flying pose and gets the board under him,
    // so he touches down standing in his snowboard stance.
    const F = tuning.flare;
    if (!flying || r.clearance > F.standUpBelow * 1.5) this.standing = false;
    else if ((r.prox.timeToImpact < F.standUpAt || r.flareTimer > 0) && r.clearance < F.standUpBelow) this.standing = true;
    else if (r.clearance < 1.2) this.standing = true;
    const standUp = this.standing;
    const wing = this.wing.update(flying && !standUp ? 1 : 0, standUp ? F.standUpTime : 0.1, dt);
    // Coming in to land he already lifts his chest as the snow gets close, then flares fully.
    const near = flying ? Math.max(smoothstep(1.7, 0.6, r.prox.timeToImpact) * smoothstep(22, 12, r.clearance), smoothstep(7, 2.5, r.clearance)) : 0;
    const flare = this.flare.update(r.flareTimer > 0 ? 1 : 0.6 * near, r.flareTimer > 0 ? 0.08 : 0.2, dt);
    const press = this.press.update(r.press === 'nose' ? 1 : r.press === 'tail' ? -1 : 0, 0.08, dt);

    // --- Board attitude. "Up" is the snow under him – in the air the slope he'll land on,
    // so the board is already lined up and landings don't snap (cliff walls don't count).
    if (riding || r.mode === 'crashed') {
      this.up.copy(r.normal);
    } else {
      this.terrain.normal(r.pos.x, r.pos.z, this.n);
      this.up.copy(this.n).lerp(Y_UP, smoothstep(0.85, 0.6, this.n.y)).normalize();
    }
    this.q1.setFromUnitVectors(Y_UP, this.up);
    this.tiltQ.slerp(this.q1, this.primed ? 1 - Math.exp(-dt * (inAir ? 6 : 20)) : 1);
    const yawQ = this.q2.setFromAxisAngle(Y_UP, -heading);
    const bankQ = this.q3.setFromAxisAngle(Z_AXIS, -bank);

    // Pitch: flips turn around the middle of the body; a press around the other end of the board.
    let pitch: number;
    if (inAir) {
      pitch = -r.air.flip;
      this.pivot.set(0, 0.62, 0);
    } else {
      if (this.lastMode === 'air') this.pitchLeft = wrapAngle(this.lastPitch);
      this.pitchLeft *= Math.exp(-dt / 0.08);
      pitch = -press * tuning.butter.liftDeg * DEG + this.pitchLeft;
      this.pivot.set(0, Math.abs(this.pitchLeft) > 0.01 ? 0.62 : 0, Math.abs(this.pitchLeft) > 0.01 ? 0 : press >= 0 ? -0.68 : 0.68);
    }
    this.lastPitch = pitch;
    const pitchQ = this.q4.setFromAxisAngle(X_AXIS, pitch);

    // rideQ = tilt · yaw · bank · pitch · (90° flip turn)
    this.rideQ.copy(this.tiltQ).multiply(yawQ);
    // Bank around the inside edge so the edge stays on the snow.
    this.offset.set(Math.sign(bank) * 0.14, 0, 0);
    this.v.copy(this.offset).sub(this.offset2.copy(this.offset).applyQuaternion(bankQ)).applyQuaternion(this.rideQ);
    const pos = this.visual.object.position.copy(this.renderPos).add(this.v);
    this.rideQ.multiply(bankQ);
    this.v.copy(this.pivot).sub(this.offset.copy(this.pivot).applyQuaternion(pitchQ)).applyQuaternion(this.rideQ);
    pos.add(this.v);
    this.rideQ.multiply(pitchQ);
    const turnSign = r.air.switchTakeoff ? -1 : 1;
    this.rideQ.multiply(this.q1.setFromAxisAngle(Y_UP, turnSign * (Math.PI / 2) * flipTurn));

    // Wingsuit attitude: yaw, pitch along the flight path, bank, barrel roll – blended in and out.
    if (flying) {
      if (this.lastMode !== 'wingsuit') this.flyQ.copy(this.rideQ);
      const f = r.flight;
      const roll = r.rollTimer > 0 ? r.rollDir * Math.PI * 2 * (1 - r.rollTimer / tuning.wingsuit.barrelRollTime) : 0;
      this.q1.setFromEuler(this.flyEuler.set(f.gamma, -heading, -f.phi - roll, 'YXZ'));
      this.flyQ.slerp(this.q1, 1 - Math.exp(-dt * 12));
    }
    this.visual.object.quaternion.slerpQuaternions(this.rideQ, this.flyQ, wing);
    if (wing > 0.001) pos.lerp(this.renderPos, wing);

    // --- Pose channels.
    const grabbing = inAir && r.air.grab !== null;
    const grabAmount = this.grab.update(grabbing ? 1 : 0, 0.07, dt);
    const tweak = this.tweak.update(grabbing && r.air.grabTime > tuning.score.tweakAfter ? 1 : 0, 0.25, dt);
    const air = this.air.update(inAir || standUp ? 1 : 0, 0.1, dt);
    const rail = this.rail.update(r.mode === 'grinding' ? 1 : 0, 0.08, dt);
    const charge = riding && r.tuck ? 0.45 + 0.55 * r.charge : 0;
    // Kick: he pumps in time with the pushes – sinks, then drives up and forward.
    const pump = riding && r.kick > 0 ? r.kick * (0.5 - 0.5 * Math.sin(r.kickPhase * 2 * Math.PI)) : 0;
    const crouch = this.crouch.update(
      Math.max(charge, pump * 0.7, carve * 0.5, brake * 0.55, grabbing ? 0.65 : 0, inAir ? 0.2 : 0, r.press ? 0.35 : 0, standUp ? 0.45 : 0, rail * 0.3),
      0.1,
      dt,
    );
    const squash = this.squash.update(r.squash, 22, 0.55, dt);
    const steer = this.steer.update(riding ? r.steer : 0, 0.12, dt);
    const yaw = -heading;
    const rate = this.primed && dt > 0 ? (yaw - this.lastYaw) / dt : 0;
    this.lastYaw = yaw;
    const spinRate = this.spin.update(inAir ? Math.max(-12, Math.min(12, rate)) : 0, 0.05, dt);
    // Which way he faces along the board. In a spin he turns his head and shoulders to the
    // new direction once the board is past sideways – spotting the landing – so a switch
    // landing needs no turn at all.
    const sw = r.switchStance ? -1 : 1;
    if (inAir) {
      const c = Math.cos(r.heading - Math.atan2(r.vel.x, -r.vel.z));
      if (Math.abs(c) > 0.1) this.facingTarget = sw * Math.sign(c);
    } else {
      this.facingTarget = sw;
    }
    if (!this.primed) this.facing.snap(this.facingTarget);
    const facing = this.facing.update(this.facingTarget, 0.12, dt);

    // Ragdoll: how hard he hit decides how many times he rolls; he slows down and ends up
    // lying in the snow for a moment before he's back on his feet.
    const tumble = r.mode === 'crashed' ? Math.max(1e-4, 1 - r.crashTimer / tuning.crash.tumbleTime) : 0;
    if (r.mode === 'crashed') {
      if (this.lastMode !== 'crashed') {
        const k = r.crashes;
        this.rollTurns = Math.max(1, Math.min(3, Math.round(this.lastSpeed / 9)));
        this.rollAxis.set(1, 0.3 * Math.sin(k * 12.9), 0.55 * Math.sin(k * 78.2)).normalize();
        this.rollDir = facing >= 0 ? -1 : 1; // over the nose, the way he was going
      }
      const u = Math.min(1, tumble / tuning.crash.rollPart);
      const e = 1 - Math.pow(1 - u, 2.4);
      this.rollAngle = this.rollDir * e * (this.rollTurns * 2 * Math.PI + Math.PI / 2);
      this.rollLift = tuning.crash.bounce * this.rollTurns * (1 - u) * (1 - u) * Math.abs(Math.sin(this.rollAngle)) * smoothstep(0, 0.08, tumble);
    } else {
      this.lastSpeed = r.speed;
    }

    this.visual.setPose({
      dt,
      time,
      crouch,
      squash,
      tuck,
      carve,
      brake,
      bank,
      steer,
      air,
      grab: r.air.grab ?? (grabAmount > 0.01 ? this.lastGrab : null),
      grabAmount,
      tweak,
      press,
      rail,
      balance: r.mode === 'grinding' ? r.grind.balance : 0,
      wingsuit: wing,
      flare,
      tumble,
      tumbleAngle: this.rollAngle,
      tumbleAxis: this.rollAxis,
      tumbleLift: this.rollLift,
      switchStance: r.switchStance,
      facing,
      spinRate,
    });
    if (r.air.grab) this.lastGrab = r.air.grab;
    this.lastMode = r.mode;
    this.primed = true;
  }

  private lastGrab: GrabName | null = null;
  private standing = false; // wingsuit: he has swung into his snowboard stance for the landing
  private readonly rollAxis = new THREE.Vector3(1, 0, 0);
  private rollAngle = 0;
  private rollLift = 0;
  private rollTurns = 2;
  private rollDir = -1;
  private lastSpeed = 0;
}
