// Placeholder low-poly rider in Alfred's colors, animated procedurally.
// Articulated rig: knees and elbows bend with two-bone IK, so he crouches, tucks,
// grabs the board and drags a hand in the snow like a person.
// Implements RiderVisual so a GLB rider can replace it later (M10).
//
// Rig space: the rider faces +X (toes), the board runs along Z (nose at −Z when
// riding regular), board bottom at y = 0. Switch stance turns the whole rig 180°.

import * as THREE from 'three';
import type { GrabName } from '../tricks/naming';
import { Smooth, SmoothVec3, smoothstep } from '../core/spring';
import { placeBone, SOFT_START, solveTwoBone } from './ik';
import { buildRiderBody, RIG, type RiderBody } from './riderBody';

/** Everything the rig needs for one frame. The animator smooths these before they get here. */
export interface RiderPose {
  dt: number; // s since the last pose (secondary motion)
  time: number;
  crouch: number; // 0..1 knees bend, hips drop
  squash: number; // 0..~1 landing absorption (springy)
  tuck: number; // 0..1 flip tuck: knees to the chest, board pulled up, one arm out
  carve: number; // 0..1 carve depth: lean in, inside hand down to the snow
  bank: number; // rad the game banks the rig, + toward object +X
  steer: number; // −1..1 smoothed steer (upper body leads the turn)
  air: number; // 0..1 airborne: arms out for balance
  grab: GrabName | null;
  grabAmount: number; // 0..1 reach for the grab
  tweak: number; // 0..1 extra style the longer a grab is held
  press: number; // −1 tail press .. +1 nose press
  rail: number; // 0..1 on a rail: arms out wide
  balance: number; // −1..1 rail wobble (arms windmill against it)
  wingsuit: number; // 0..1 blend into the flying pose
  flare: number; // 0..1 flare (body pitches up)
  tumble: number; // 0..1 crash tumble progress
  switchStance: boolean;
  facing: number; // −1..1 smoothed: +1 = moving toward the regular nose (rig −Z); turns gradually in spins
  spinRate: number; // rad/s yaw rate: arms trail behind in spins
}

export interface HandContact {
  touching: boolean; // inside hand is dragging in the snow
  readonly world: THREE.Vector3;
}

export interface RiderVisual {
  readonly object: THREE.Object3D;
  readonly hand: HandContact;
  setPose(pose: RiderPose): void;
}

interface GrabDef {
  hand: 'front' | 'back';
  at: [number, number, number]; // where on the board (regular stance, nose at −Z)
  roll: number; // + lifts the toe edge
  pitch: number; // + lifts the nose
}

const GRABS: Record<GrabName, GrabDef> = {
  INDY: { hand: 'back', at: [0.15, 0.04, 0.16], roll: 0.15, pitch: 0 },
  MELON: { hand: 'front', at: [-0.15, 0.04, -0.18], roll: -0.2, pitch: 0 },
  METHOD: { hand: 'front', at: [-0.15, 0.04, -0.2], roll: -0.55, pitch: -0.1 },
  NOSE: { hand: 'front', at: [0, 0.04, -0.68], roll: 0, pitch: 0.35 },
  TAIL: { hand: 'back', at: [0, 0.04, 0.68], roll: 0, pitch: -0.35 },
  STALEFISH: { hand: 'back', at: [-0.02, 0.04, 0.16], roll: -0.25, pitch: 0 },
};

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const X_AXIS = new THREE.Vector3(1, 0, 0);

/** Joint positions (rig space) after the last setPose, for tests and debugging. */
export interface RiderJoints {
  readonly hip: readonly THREE.Vector3[];
  readonly knee: readonly THREE.Vector3[];
  readonly foot: readonly THREE.Vector3[]; // where the leg IK ended
  readonly ankle: readonly THREE.Vector3[]; // where the boot is (leg target)
  readonly shoulder: readonly THREE.Vector3[];
  readonly elbow: readonly THREE.Vector3[];
  readonly wrist: readonly THREE.Vector3[]; // glove tip
  readonly grabAt: THREE.Vector3; // grab point on the board
  readonly boardLift: number; // m the board is pulled up toward the body
  readonly bend: number; // rad the upper body bends forward at the waist
}

export class PrimitiveRider implements RiderVisual {
  readonly object = new THREE.Group(); // positioned/rotated by the animator (board on the snow)
  readonly hand: HandContact = { touching: false, world: new THREE.Vector3() };
  private readonly rig = new THREE.Group(); // stance, tumble and the wingsuit body turn
  private readonly body: RiderBody;
  private readonly hands = [new SmoothVec3(), new SmoothVec3()];
  private readonly flyQ = new THREE.Quaternion();
  private readonly flareQ = new THREE.Quaternion();
  // scratch
  private readonly q = new THREE.Quaternion();
  private readonly q2 = new THREE.Quaternion();
  private readonly v = new THREE.Vector3();
  private readonly pivot = new THREE.Vector3();
  private readonly ankle = [new THREE.Vector3(), new THREE.Vector3()];
  private readonly hip = [new THREE.Vector3(), new THREE.Vector3()];
  private readonly knee = [new THREE.Vector3(), new THREE.Vector3()];
  private readonly foot = [new THREE.Vector3(), new THREE.Vector3()];
  private readonly shoulder = [new THREE.Vector3(), new THREE.Vector3()];
  private readonly elbow = [new THREE.Vector3(), new THREE.Vector3()];
  private readonly wrist = [new THREE.Vector3(), new THREE.Vector3()];
  private readonly target = [new THREE.Vector3(), new THREE.Vector3()];
  private readonly kneePole = [new THREE.Vector3(1, 0.1, -0.25).normalize(), new THREE.Vector3(1, 0.1, 0.25).normalize()];
  private readonly elbowPole = [new THREE.Vector3(-0.7, -0.5, -0.6).normalize(), new THREE.Vector3(-0.7, -0.5, 0.6).normalize()];
  private readonly snowN = new THREE.Vector3();
  private readonly snowF = new THREE.Vector3();
  private readonly grabAt = new THREE.Vector3();
  private readonly hinge = new THREE.Vector3();
  // Derived pose values get their own easing, so nothing in the body can jump between frames.
  private readonly ease = { toe: new Smooth(), heel: new Smooth(), reach: new Smooth(), bend: new Smooth(), yaw: new Smooth() };
  private primed = false;
  private bend = 0;

  constructor() {
    this.object.add(this.rig);
    this.body = buildRiderBody(this.rig);
    // Flying pose: head forward (−Z), chest (+X) facing down.
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0));
    this.flyQ.setFromRotationMatrix(m);
    this.flareQ.copy(this.flyQ).premultiply(new THREE.Quaternion().setFromAxisAngle(X_AXIS, 0.9));
  }

  get joints(): RiderJoints {
    return {
      hip: this.hip,
      knee: this.knee,
      foot: this.foot,
      ankle: this.ankle,
      shoulder: this.shoulder,
      elbow: this.elbow,
      wrist: this.wrist,
      grabAt: this.grabAt,
      boardLift: this.body.board.position.y,
      bend: this.bend,
    };
  }

  setPose(p: RiderPose): void {
    const { board, pelvis, torso, head, membranes } = this.body;
    const sw = p.switchStance ? -1 : 1; // stance: the rig is turned 180° when riding switch
    const facing = p.facing; // smoothed: +1 = moving toward rig −Z (where he looks, which hand leads)
    const w = p.wingsuit;
    const ride = 1 - w;
    const toe = p.bank * sw; // lean toward the toes (+) or heels (−), rig space
    const toeSide = smoothstep(-0.15, 0.15, toe); // 0 heels .. 1 toes, soft through upright
    const side = 2 * toeSide - 1;
    const dt = p.dt;
    const prime = !this.primed;
    this.primed = true;
    const ease = (s: Smooth, target: number, time: number) => (prime ? (s.snap(target), target) : s.update(target, time, dt));
    // Toe/heel carve weights fade to zero as the lean passes upright, so an edge change
    // flows from one side to the other instead of switching poses in one frame.
    const carveToe = ease(this.ease.toe, p.carve * smoothstep(0, 0.35, toe) * ride, 0.1);
    const carveHeel = ease(this.ease.heel, p.carve * smoothstep(0, 0.35, -toe) * ride, 0.1);
    const crouch = Math.min(1, p.crouch + p.squash * 0.7) * ride;
    const tuck = p.tuck * ride;
    const steerToe = p.steer * sw * ride;
    const lead = facing >= 0 ? 0 : 1; // hand/foot on the side he's moving toward
    const trail = 1 - lead;

    // --- Whole rig: stance, wingsuit body turn, crash tumble (pivot near the middle of the body).
    this.q.setFromAxisAngle(Y_AXIS, p.switchStance ? Math.PI : 0);
    if (w > 0.001) {
      this.q2.slerpQuaternions(this.flyQ, this.flareQ, p.flare);
      this.q.slerp(this.q2, w);
    }
    if (p.tumble > 0) this.q.multiply(this.q2.setFromAxisAngle(X_AXIS, p.tumble * Math.PI * 4));
    this.rig.quaternion.copy(this.q);
    this.pivot.set(0, 0.6 + 0.26 * w, 0);
    this.rig.position.copy(this.pivot).sub(this.v.copy(this.pivot).applyQuaternion(this.q));

    // --- Board: pulled up in the tuck and in grabs, tweaked by the grab. In the wingsuit it
    // goes up behind the legs, edge-on to the camera (feet end at FLY_FEET, see riderBody).
    // Grab points belong to the board's ends as they were at take-off (stance, not facing).
    const g = p.grab ? GRABS[p.grab] : null;
    const style = p.grabAmount * (0.4 + 0.6 * p.tweak) * ride;
    board.position.set(-0.05 * tuck - 0.42 * w, tuck * 0.3 + p.grabAmount * 0.34 * ride + p.air * 0.05 * ride + 0.42 * w, 0);
    board.rotation.set(g ? g.pitch * sw * style : 0, 0, (g ? g.roll * style : 0) - w * Math.PI / 2);
    board.updateMatrix();
    for (const i of [0, 1]) this.ankle[i].set(-0.02, RIG.ankle, (i === 0 ? -1 : 1) * RIG.footHalf).applyMatrix4(board.matrix);

    // --- Pelvis: drops when crouching, shifts over the toes (or heels) in a carve.
    pelvis.position.set(
      (0.02 + crouch * 0.05 + carveToe * 0.06 - carveHeel * 0.1 - tuck * 0.04) * ride,
      RIG.hipHeight - crouch * 0.3 - tuck * 0.2 - carveHeel * 0.16,
      -facing * p.press * 0.1,
    );
    pelvis.rotation.set(0, facing * RIG.openYaw * 0.5 * ride, 0);
    pelvis.updateMatrix();

    // --- Legs (two-bone IK, knees bend over the toes).
    for (const i of [0, 1]) {
      this.hip[i].set(0, -0.03, (i === 0 ? -1 : 1) * RIG.hipHalf).applyMatrix4(pelvis.matrix);
      solveTwoBone(this.hip[i], this.ankle[i], RIG.thigh, RIG.shin, this.kneePole[i], this.knee[i], this.foot[i], this.hinge);
      placeBone(this.body.thighs[i], this.hip[i], this.knee[i], this.hinge);
      placeBone(this.body.shins[i], this.knee[i], this.foot[i], this.hinge);
    }

    // --- Upper body: opens toward the nose, bends forward with the knees, leans into the carve.
    let bend = (0.12 + crouch * 0.35 + tuck * 0.5 - carveToe * 0.2 + p.air * 0.08 + carveHeel * 0.1) * ride;
    // Heelside carve: shoulders turn back toward the tail so the trailing hand can reach the snow.
    const yaw = ease(this.ease.yaw, (facing * RIG.openYaw * (1 - carveHeel * 1.8) + steerToe * 0.15) * ride, 0.1);
    const sideBend = (-facing * p.press * 0.18 + p.balance * p.rail * 0.25) * ride;
    // Grab: bend down toward the board so the hand gets there; nose/tail grabs lean to that end.
    const stanceFront = p.switchStance ? 1 : 0;
    const grabHand = g ? (g.hand === 'front' ? stanceFront : 1 - stanceFront) : -1;
    if (g && p.grabAmount > 0.001) {
      this.grabAt.set(g.at[0], g.at[1], g.at[2] * sw).applyMatrix4(board.matrix);
      const zl = (grabHand === 0 ? -1 : 1) * RIG.shoulderHalf;
      const solved = this.bendToReach(pelvis.position, yaw, zl, 0, this.grabAt.y, 0.38, bend);
      if (solved !== null) bend += (solved - bend) * p.grabAmount * ride;
    }
    const endLean = g && Math.abs(g.at[2]) > 0.5 ? Math.sign(g.at[2]) * sw * 0.35 * p.grabAmount * ride : 0;
    // Deep carve: bend at the waist just enough that the trailing hand reaches the snow.
    // Only while leaning well over – the hand lifts before the edge change.
    const reach = ease(this.ease.reach, smoothstep(0.35, 0.85, p.carve) * smoothstep(0.2, 0.5, Math.abs(toe)) * ride, 0.12);
    this.snowN.set(-Math.sin(toe), Math.cos(toe), 0); // world up in rig space (riding)
    this.snowF.set(Math.cos(toe), Math.sin(toe), 0); // forward over the toes, along the snow
    const snowD = this.snowN.x * side * 0.14; // snow plane passes through the inside edge
    const dragHand = reach > 0.001 ? trail : -1;
    if (dragHand >= 0) {
      const zl = (dragHand === 0 ? -1 : 1) * RIG.shoulderHalf;
      const solved = this.bendToReach(pelvis.position, yaw, zl, toe, snowD, 0.5, bend);
      if (solved !== null) bend += (solved - bend) * reach;
    }
    bend = this.bend = ease(this.ease.bend, bend, 0.12);
    torso.position.copy(pelvis.position);
    torso.rotation.set(sideBend + endLean, yaw, -bend, 'YZX');
    torso.updateMatrix();
    // Head looks where he's going (over the leading shoulder), a bit less down than the chest.
    const look = facing * 1.05 * ride - yaw + steerToe * 0.2;
    head.rotation.set(0, look, bend * 0.55 - tuck * 0.45 + w * 0.9, 'YZX');

    // --- Arms: blend hand targets for the moment, then IK. Offsets are in a snow-aligned
    // frame (forward over the toes, up from the snow, outward along the board) so arms hang
    // and balance the same way however far he leans. Each hand blends between its
    // "leading" and "trailing" offsets by how much it leads, so turning around is smooth.
    for (const i of [0, 1]) {
      const out = i === 0 ? -1 : 1; // outward along the board, rig z
      const s = this.shoulder[i].set(0, RIG.shoulderY, out * RIG.shoulderHalf).applyMatrix4(torso.matrix);
      const f = Math.max(0, Math.min(1, (1 - out * facing) / 2)); // 1 = leading hand
      const t = this.target[i];
      // Riding: relaxed, a little forward and out; further forward the lower he crouches.
      this.at(t, s, mix(0.06 + crouch * 0.1, 0.18 + crouch * 0.12, f), mix(-0.4, -0.38, f) + crouch * 0.06, out * mix(0.17, 0.22, f));
      // In the air: out to the sides for balance.
      lerpTo(t, this.at(this.v, s, mix(0.02, 0.16, f), mix(-0.16, -0.12, f), out * 0.42), p.air);
      // On a rail: wide, windmilling against the wobble.
      lerpTo(t, this.at(this.v, s, 0.06, -0.04 + p.balance * 0.22 * (2 * f - 1), out * 0.5), p.rail);
    }
    // Deep carve: the trailing hand goes down to the snow, the leading one balances.
    if (dragHand >= 0) {
      const s = this.shoulder[dragHand];
      const onSnow = this.v.copy(s).addScaledVector(this.snowN, -(this.snowN.dot(s) - snowD - 0.02));
      onSnow.addScaledVector(this.snowF, 0.08 * side).add(this.tmp(0, 0, 0.16 * facing)); // to the inside, trailing behind
      lerpTo(this.target[dragHand], onSnow, reach);
      const fs = this.shoulder[lead];
      const out = lead === 0 ? -1 : 1;
      // Toeside: up and out over the nose. Heelside: forward over the toes, for balance.
      this.at(this.tmpB, fs, mix(0.42, -0.1, toeSide), mix(0, 0.18, toeSide), out * mix(0.18, 0.4, toeSide));
      lerpTo(this.target[lead], this.tmpB, reach);
    }
    // Grab: one hand to the board.
    if (g && p.grabAmount > 0.001) lerpTo(this.target[grabHand], this.grabAt, p.grabAmount * ride);
    // Flip tuck: leading arm straight out, trailing hand on the shin.
    if (tuck > 0.001) {
      const out = lead === 0 ? -1 : 1;
      lerpTo(this.target[lead], this.v.copy(this.shoulder[lead]).add(this.tmp(0.25, -0.15, out * 0.55)), tuck);
      lerpTo(this.target[trail], this.v.copy(this.knee[trail]).add(this.tmp(0.1, 0.02, 0)), tuck);
    }
    // Wingsuit: arms straight out to the sides.
    if (w > 0.001) {
      lerpTo(this.target[0], this.v.copy(this.shoulder[0]).add(this.tmp(0, 0, -0.6)), w);
      lerpTo(this.target[1], this.v.copy(this.shoulder[1]).add(this.tmp(0, 0, 0.6)), w);
    }
    // Spins: hands trail a little behind the turn.
    const lag = Math.max(-0.3, Math.min(0.3, p.spinRate * 0.025)) * ride;
    for (const i of [0, 1]) {
      const t = this.target[i];
      t.add(this.v.set(-lag * t.z, 0, lag * t.x));
      // The hand in the snow follows a little tighter, so it stays planted.
      const contact = i === dragHand ? reach : i === grabHand ? p.grabAmount * ride : 0;
      const smoothed = this.hands[i].update(t, i === dragHand ? mix(0.07, 0.04, reach) : 0.07, p.dt);
      // A hand that must touch something (board in a grab, snow in a carve) may stretch the
      // forearm a little – invisible on this blocky rider, but the hand really gets there.
      let lower = RIG.foreArm + RIG.hand;
      if (contact > 0) {
        // Long enough that the target sits inside the soft reach (see ik.ts).
        const need = smoothed.distanceTo(this.shoulder[i]) / SOFT_START - RIG.upperArm;
        lower = Math.max(lower, Math.min(lower + 0.14 * contact, need));
      }
      this.body.foreArms[i].scale.y = lower / (RIG.foreArm + RIG.hand);
      solveTwoBone(this.shoulder[i], smoothed, RIG.upperArm, lower, this.elbowPole[i], this.elbow[i], this.wrist[i], this.hinge);
      placeBone(this.body.upperArms[i], this.shoulder[i], this.elbow[i], this.hinge);
      placeBone(this.body.foreArms[i], this.elbow[i], this.wrist[i], this.hinge);
    }

    // Wingsuit membranes.
    membranes.visible = w > 0.5;
    if (membranes.visible) {
      const flutter = Math.sin(p.time * 40) * 0.03;
      membranes.scale.set(1, 1, 0.3 + 0.7 * w + flutter);
    }

    // Hand in the snow? (for the spray)
    this.hand.touching = false;
    if (dragHand >= 0 && reach > 0.6) {
      const hp = this.wrist[dragHand];
      if (this.snowN.dot(hp) - snowD < 0.09) {
        this.object.updateMatrixWorld(true);
        this.hand.world.copy(hp).applyMatrix4(this.rig.matrixWorld);
        this.hand.touching = true;
      }
    }
  }

  private readonly tmpV = new THREE.Vector3();
  private readonly tmpB = new THREE.Vector3();
  private tmp(x: number, y: number, z: number): THREE.Vector3 {
    return this.tmpV.set(x, y, z);
  }

  /**
   * Waist bend (rad, forward +) that puts a shoulder `height` above the snow plane,
   * the solution closest to `current`. Torso = yaw ψ then bend β around the pelvis:
   * h(β) = A + B·sin β + C·cos β. Null if it can't get there.
   */
  private bendToReach(pelvis: THREE.Vector3, yaw: number, zl: number, toe: number, snowD: number, height: number, current: number): number | null {
    const st = Math.sin(toe);
    const ct = Math.cos(toe);
    const sy = RIG.shoulderY;
    const A = -st * (pelvis.x + zl * Math.sin(yaw)) + ct * pelvis.y - snowD;
    const B = -st * sy * Math.cos(yaw);
    const C = ct * sy;
    const now = A + B * Math.sin(current) + C * Math.cos(current);
    if (now <= height) return null; // already close enough
    const R = Math.hypot(B, C);
    const k = (height - A) / R;
    if (Math.abs(k) > 1) return null;
    const phi = Math.atan2(B, C);
    const a = phi + Math.acos(k);
    const b = phi - Math.acos(k);
    const pick = Math.abs(wrap(a - current)) < Math.abs(wrap(b - current)) ? a : b;
    const out = current + wrap(pick - current);
    return Math.max(-0.7, Math.min(1.2, out));
  }

  /** out = from + f·forward + n·up + z along the board (snow-aligned frame). */
  private at(out: THREE.Vector3, from: THREE.Vector3, f: number, n: number, z: number): THREE.Vector3 {
    return out.copy(from).addScaledVector(this.snowF, f).addScaledVector(this.snowN, n).add(this.tmpV.set(0, 0, z));
  }
}

function wrap(a: number): number {
  return a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpTo(v: THREE.Vector3, to: THREE.Vector3, t: number): void {
  if (t > 0) v.lerp(to, Math.min(1, t));
}
