// The low-poly rider from Alfred's model sheet, animated procedurally.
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
import { RiderExtras } from './riderExtras';
import { recolor, SWATCH } from './riderParts';
import { repaintDeck, type DeckPalette } from './boardDeck';

/** Everything the rig needs for one frame. The animator smooths these before they get here. */
export interface RiderPose {
  dt: number; // s since the last pose (secondary motion)
  time: number;
  crouch: number; // 0..1 knees bend, hips drop
  squash: number; // −0.5..1 landing absorption (springy); below 0 the legs stretch (carve rebound)
  tuck: number; // 0..1 flip tuck: knees to the chest, board pulled up, one arm out
  carve: number; // 0..1 carve depth: lean in, inside hand down to the snow
  brake: number; // 0..1 skidding to a stop: arms out in front for balance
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
  tumbleAngle?: number; // rad he has rolled so far (default: two somersaults over the tumble)
  tumbleAxis?: THREE.Vector3; // rig-space axis he rolls around (default X: over the nose)
  tumbleLift?: number; // m he bounces off the snow
  switchStance: boolean;
  facing: number; // −1..1 smoothed: +1 = moving toward the regular nose (rig −Z); turns gradually in spins
  spinRate: number; // rad/s yaw rate: arms trail behind in spins
}

export interface HandContact {
  touching: boolean; // inside hand is dragging in the snow
  index: number; // which hand: 0 = left, 1 = right (turn left → left hand)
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

/** How far from the shoulder the hand may reach for the snow in a carve (m, arm + a little stretch). */
const DRAG_REACH = 0.62;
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
  readonly hand: HandContact = { touching: false, index: 0, world: new THREE.Vector3() };
  private readonly rig = new THREE.Group(); // stance, tumble and the wingsuit body turn
  private readonly body: RiderBody;
  private readonly extras: RiderExtras; // scarf and pompom (secondary motion)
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
  private readonly ease = { toe: new Smooth(), heel: new Smooth(), reach: [new Smooth(), new Smooth()], bend: new Smooth(), yaw: new Smooth() };
  private readonly reach = [0, 0]; // per hand: 0..1 how far it reaches for the snow in a carve
  private primed = false;
  private bend = 0;

  constructor() {
    this.object.add(this.rig);
    this.body = buildRiderBody(this.rig);
    this.extras = new RiderExtras(this.object, this.body);
    // Flying pose: head forward (−Z), chest (+X) facing down.
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0));
    this.flyQ.setFromRotationMatrix(m);
    this.flareQ.copy(this.flyQ).premultiply(new THREE.Quaternion().setFromAxisAngle(X_AXIS, 0.9));
  }

  /** Dress the rider (suit colours) and paint the board (see core/profile.ts for the gear). */
  setGear(suit: Partial<Record<keyof typeof SWATCH, number>>, board: DeckPalette): void {
    recolor(this.object, suit);
    const deck = this.body.board.getObjectByName('deck') as THREE.Mesh | undefined;
    if (deck) repaintDeck(deck, board);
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
    // (Squash < 0 is a stretch: the legs push long as the board springs back after a carve.)
    let crouch = Math.max(0, Math.min(1, p.crouch + p.squash * 0.7)) * ride;
    if (p.tumble > 0) crouch += (0.3 + 0.3 * Math.sin(p.time * 6.7) * smoothstep(1, 0.75, p.tumble) - crouch) * smoothstep(0, 0.1, p.tumble);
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
    // Ragdoll: the whole body rolls around its middle and goes limp (arms, legs and board
    // flop about), then he ends up lying in the snow.
    const limp = smoothstep(0, 0.1, p.tumble);
    const rollAngle = p.tumble > 0 ? (p.tumbleAngle ?? p.tumble * Math.PI * 4) : 0;
    const flail = limp * smoothstep(1, 0.75, p.tumble);
    if (p.tumble > 0) this.q.multiply(this.q2.setFromAxisAngle(p.tumbleAxis ?? X_AXIS, rollAngle));
    this.rig.quaternion.copy(this.q);
    this.pivot.set(0, 0.6 + 0.26 * w, 0);
    this.rig.position.copy(this.pivot).sub(this.v.copy(this.pivot).applyQuaternion(this.q));
    if (p.tumble > 0) {
      // Keep the lowest part of the rolling body on the snow: feet, then side, then head.
      const c = Math.cos(rollAngle);
      const along = c > 0 ? 0.6 * c : 1.05 * c;
      this.rig.position.y += Math.hypot(along, 0.28 * Math.sin(rollAngle)) - 0.6 + (p.tumbleLift ?? 0);
    }

    // --- Board: pulled up in the tuck and in grabs, tweaked by the grab. In the wingsuit it
    // goes up behind the legs, edge-on to the camera (feet end at FLY_FEET, see riderBody).
    // Grab points belong to the board's ends as they were at take-off (stance, not facing).
    const g = p.grab ? GRABS[p.grab] : null;
    const style = p.grabAmount * (0.4 + 0.6 * p.tweak) * ride;
    board.position.set(-0.05 * tuck - 0.42 * w, tuck * 0.3 + p.grabAmount * 0.34 * ride + p.air * 0.05 * ride + 0.42 * w, 0);
    board.rotation.set(g ? g.pitch * sw * style : 0, 0, (g ? g.roll * style : 0) - w * Math.PI / 2);
    if (flail > 0) {
      board.rotation.x += flail * 0.4 * Math.sin(p.time * 8.3);
      board.rotation.z += flail * 0.35 * Math.sin(p.time * 6.1 + 2);
      board.position.y += limp * 0.06;
    }
    board.updateMatrix();
    for (const i of [0, 1]) this.ankle[i].set(-0.02, RIG.ankle, (i === 0 ? -1 : 1) * RIG.footHalf).applyMatrix4(board.matrix);

    // --- Pelvis: drops when crouching, shifts over the toes (or heels) in a carve.
    pelvis.position.set(
      (0.02 + crouch * 0.05 + carveToe * 0.06 - carveHeel * 0.1 - tuck * 0.04) * ride,
      RIG.hipHeight - crouch * 0.3 - tuck * 0.2 - carveHeel * 0.16,
      -sw * p.press * 0.16, // (by stance, not by where he looks: in a butter the stance flips every half turn)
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
    // Heelside carve: shoulders open further toward where he's going, so the front hand
    // comes down beside the front foot. (Relative to facing, so switch mirrors regular.)
    const yaw = ease(this.ease.yaw, facing * (RIG.openYaw * (1 + carveHeel) + steerToe * 0.15) * ride, 0.1);
    const sideBend = (-sw * p.press * 0.24 + p.balance * p.rail * 0.25) * ride + flail * 0.35 * Math.sin(p.time * 5.3 + 1);
    bend += limp * -0.2 + flail * 0.4 * Math.sin(p.time * 7.1);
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
    // Deep carve: the hand on the inside of the turn goes down to the snow – the rear hand
    // on the toe edge, the front hand on the heel edge, so a left turn puts the left hand
    // down. Only while leaning well over: the hand lifts before the edge change, and each
    // hand eases on its own so the other one takes over smoothly. Bend at the waist just
    // enough that the hand gets there.
    const reachT = smoothstep(0.35, 0.85, p.carve) * smoothstep(0.2, 0.5, Math.abs(toe)) * ride;
    const reach = this.reach;
    reach[trail] = ease(this.ease.reach[trail], reachT * toeSide, 0.12);
    reach[lead] = ease(this.ease.reach[lead], reachT * (1 - toeSide), 0.12);
    this.snowN.set(-Math.sin(toe), Math.cos(toe), 0); // world up in rig space (riding)
    this.snowF.set(Math.cos(toe), Math.sin(toe), 0); // forward over the toes, along the snow
    const snowD = this.snowN.x * side * 0.14; // snow plane passes through the inside edge
    for (const i of [0, 1]) {
      if (reach[i] <= 0.001) continue;
      const zl = (i === 0 ? -1 : 1) * RIG.shoulderHalf;
      const solved = this.bendToReach(pelvis.position, yaw, zl, toe, snowD, 0.5, bend);
      if (solved !== null) bend += (solved - bend) * reach[i];
    }
    bend = this.bend = ease(this.ease.bend, bend, 0.12);
    torso.position.copy(pelvis.position);
    torso.rotation.set(sideBend + endLean, yaw, -bend, 'YZX');
    torso.updateMatrix();
    // Head looks where he's going (over the leading shoulder), a bit less down than the chest.
    const look = facing * (1.05 * ride + steerToe * 0.2) - yaw;
    head.rotation.set(flail * 0.4 * Math.sin(p.time * 9.1 + 0.5), look * (1 - limp), bend * 0.55 - tuck * 0.45 + w * 0.9 + flail * 0.35 * Math.sin(p.time * 7.7), 'YZX');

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
      // Braking: arms out in front for balance – reaching over the toes when he sits back
      // on the heel edge, out wide when he's up on his toes.
      lerpTo(t, this.at(this.v, s, mix(0.34, 0.02, toeSide), mix(-0.14, 0.06, toeSide), out * mix(mix(0.2, 0.36, f), 0.42, toeSide)), p.brake * ride);
      // In the air: out to the sides for balance.
      lerpTo(t, this.at(this.v, s, mix(0.02, 0.16, f), mix(-0.16, -0.12, f), out * 0.42), p.air);
      // On a rail: wide, windmilling against the wobble.
      lerpTo(t, this.at(this.v, s, 0.06, -0.04 + p.balance * 0.22 * (2 * f - 1), out * 0.5), p.rail);
    }
    // Deep carve: the inside hand goes down to the snow, the other one balances.
    for (const d of [0, 1]) {
      if (reach[d] <= 0.001) continue;
      const s = this.shoulder[d];
      const onSnow = this.v.copy(s).addScaledVector(this.snowN, -(this.snowN.dot(s) - snowD - 0.02));
      onSnow.addScaledVector(this.snowF, 0.08 * side).add(this.tmp(0, 0, 0.16 * facing)); // to the inside, trailing behind
      // Never further than the arm reaches: when he rises out of the carve the hand lifts
      // off with the shoulder instead of being yanked up at full stretch.
      const len = onSnow.distanceTo(s);
      if (len > DRAG_REACH) onSnow.sub(s).multiplyScalar(DRAG_REACH / len).add(s);
      lerpTo(this.target[d], onSnow, reach[d]);
      const o = 1 - d;
      const out = o === 0 ? -1 : 1;
      // Toeside (rear hand down): front arm up and out over the nose.
      // Heelside (front hand down): rear arm forward over the toes, for balance.
      this.at(this.tmpB, this.shoulder[o], mix(0.42, -0.1, toeSide), mix(0, 0.18, toeSide), out * mix(0.18, 0.4, toeSide));
      lerpTo(this.target[o], this.tmpB, reach[d]);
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
      lerpTo(this.target[0], this.v.copy(this.shoulder[0]).add(this.tmp(0.02, 0, -0.6)), w);
      lerpTo(this.target[1], this.v.copy(this.shoulder[1]).add(this.tmp(0.02, 0, 0.6)), w);
    }
    // Ragdoll: arms flung out and flopping, then sprawled in the snow.
    if (limp > 0) {
      for (const i of [0, 1]) {
        const out = i === 0 ? -1 : 1;
        const ph = p.time * 9.5 + i * 2.4;
        this.v.copy(this.shoulder[i]).add(this.tmp(0.12 + flail * 0.3 * Math.sin(ph), 0.12 + flail * 0.32 * Math.sin(ph * 0.73 + 1), out * (0.46 + flail * 0.12 * Math.sin(ph * 1.31))));
        lerpTo(this.target[i], this.v, limp);
      }
    }
    // Spins: hands trail a little behind the turn.
    const lag = Math.max(-0.3, Math.min(0.3, p.spinRate * 0.025)) * ride;
    for (const i of [0, 1]) {
      const t = this.target[i];
      t.add(this.v.set(-lag * t.z, 0, lag * t.x));
      // The hand in the snow follows a little tighter, so it stays planted.
      const contact = Math.max(reach[i], i === grabHand ? p.grabAmount * ride : 0);
      const smoothed = this.hands[i].update(t, mix(0.07, 0.04, reach[i]), p.dt);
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
    for (const i of [0, 1]) {
      const hp = this.wrist[i];
      if (reach[i] > 0.6 && this.snowN.dot(hp) - snowD < 0.09) {
        this.object.updateMatrixWorld(true);
        this.hand.world.copy(hp).applyMatrix4(this.rig.matrixWorld);
        this.hand.touching = true;
        this.hand.index = i;
      }
    }

    // Scarf and pompom follow the finished pose.
    this.extras.update(dt, p.time);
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
