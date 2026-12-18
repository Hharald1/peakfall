// Placeholder low-poly rider in Alfred's colors, animated procedurally.
// Implements RiderVisual so a GLB rider can replace it later (M10).

import * as THREE from 'three';

export interface RiderPose {
  lean: number; // -1..1 steering input (right positive): arms and upper body
  bank: number; // -1..1 how far the whole rider is banked into the carve (game tilts the object)
  crouch: number; // 0..1 tuck / charge
  squash: number; // 0..1 landing compression
  air: boolean;
  tumble: number; // 0..1 crash tumble progress (0 = not crashed)
  time: number;
  wingsuit: number; // 0..1 blend into the flying pose
  flare: number; // 0..1 flare (body pitches up)
  grab: boolean;
  switchStance: boolean;
}

export interface RiderVisual {
  readonly object: THREE.Object3D;
  setPose(pose: RiderPose): void;
}

const Z_AXIS = new THREE.Vector3(0, 0, 1);

const COLORS = {
  jacket: 0xf26a1b,
  grey: 0x8a8f99,
  pants: 0x3a3d44,
  beanie: 0x1e2026,
  goggles: 0xff8a2a,
  skin: 0xe8b894,
  board: 0x2a6fdb,
  boardArt: 0xffffff,
};

function box(w: number, h: number, d: number, color: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color, flatShading: true }));
  m.castShadow = true;
  return m;
}

export class PrimitiveRider implements RiderVisual {
  readonly object = new THREE.Group(); // positioned/rotated by the game (board on the snow)
  private body = new THREE.Group(); // leans and crouches
  private board: THREE.Group;
  private hips = new THREE.Group();
  private torso = new THREE.Group();
  private legL: THREE.Mesh;
  private legR: THREE.Mesh;
  private armL = new THREE.Group();
  private armR = new THREE.Group();
  private membranes: THREE.Mesh;
  private standQ = new THREE.Quaternion();
  private flyQ = new THREE.Quaternion();
  private flareQ = new THREE.Quaternion();
  private switchQ = new THREE.Quaternion();

  constructor() {
    // Board along local −Z (direction of travel).
    this.board = new THREE.Group();
    const deck = box(0.3, 0.04, 1.55, COLORS.board);
    deck.position.y = 0.02;
    this.board.add(deck);
    // Simple white mountain graphic on the deck.
    const art = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.2, 3),
      new THREE.MeshBasicMaterial({ color: COLORS.boardArt }),
    );
    art.rotation.x = -Math.PI / 2;
    art.position.set(0, 0.045, 0.25);
    art.scale.set(1, 1, 0.15);
    this.board.add(art);
    const art2 = art.clone();
    art2.position.set(0.06, 0.045, 0.15);
    art2.scale.set(0.7, 0.7, 0.15);
    this.board.add(art2);
    this.object.add(this.board);

    // Rider stands sideways on the board (facing +X, i.e. right of travel), regular stance.
    this.object.add(this.body);
    this.body.add(this.hips);
    this.legL = box(0.17, 0.78, 0.2, COLORS.pants);
    this.legR = box(0.17, 0.78, 0.2, COLORS.pants);
    this.legL.position.set(0, 0.42, -0.24);
    this.legR.position.set(0, 0.42, 0.24);
    this.hips.add(this.legL, this.legR);

    this.torso.position.y = 0.85;
    this.hips.add(this.torso);
    const chest = box(0.34, 0.6, 0.5, COLORS.jacket);
    chest.position.y = 0.3;
    this.torso.add(chest);
    const shoulders = box(0.36, 0.12, 0.6, COLORS.grey);
    shoulders.position.y = 0.58;
    this.torso.add(shoulders);
    const head = box(0.26, 0.26, 0.26, COLORS.skin);
    head.position.y = 0.8;
    this.torso.add(head);
    const beanie = box(0.28, 0.14, 0.28, COLORS.beanie);
    beanie.position.y = 0.95;
    this.torso.add(beanie);
    const goggles = box(0.06, 0.08, 0.24, COLORS.goggles);
    goggles.position.set(0.14, 0.84, 0);
    this.torso.add(goggles);

    for (const [arm, side] of [
      [this.armL, -1],
      [this.armR, 1],
    ] as const) {
      arm.position.set(0, 0.55, side * 0.33);
      const upper = box(0.13, 0.32, 0.13, COLORS.jacket);
      upper.position.y = -0.16;
      const fore = box(0.12, 0.3, 0.12, COLORS.grey);
      fore.position.y = -0.46;
      arm.add(upper, fore);
      this.torso.add(arm);
    }
    // Open the stance a bit toward the direction of travel.
    this.body.rotation.y = -0.35;
    this.standQ.copy(this.body.quaternion);
    this.switchQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI).multiply(this.standQ);
    // Flying pose: head forward (−Z), chest (+X in body space) facing down.
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0));
    this.flyQ.setFromRotationMatrix(m);
    this.flareQ.copy(this.flyQ).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.9));

    // Wingsuit membranes: arm wings (shoulder → hand → hip) and a leg wing.
    const v = (x: number, y: number, z: number) => [x, y, z];
    const tris = [
      ...v(0, 1.38, -0.3), ...v(0, 1.38, -1.0), ...v(0, 0.55, -0.24),
      ...v(0, 1.38, 0.3), ...v(0, 1.38, 1.0), ...v(0, 0.55, 0.24),
      ...v(0, 0.75, -0.24), ...v(0, 0.02, -0.42), ...v(0, 0.02, 0.42),
      ...v(0, 0.75, -0.24), ...v(0, 0.02, 0.42), ...v(0, 0.75, 0.24),
    ];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
    geo.computeVertexNormals();
    this.membranes = new THREE.Mesh(
      geo,
      new THREE.MeshLambertMaterial({ color: COLORS.jacket, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }),
    );
    this.membranes.visible = false;
    this.hips.add(this.membranes);
  }

  setPose(p: RiderPose): void {
    const crouch = Math.min(1, (p.grab ? 1 : p.crouch * 0.8) + p.squash);
    // Legs bend: shorten and drop the hips.
    const legScale = 1 - crouch * 0.35;
    this.legL.scale.y = this.legR.scale.y = legScale;
    this.legL.position.y = this.legR.position.y = 0.42 * legScale;
    this.torso.position.y = 0.85 * legScale + 0.05;
    this.torso.rotation.z = -crouch * 0.45; // lean forward over the toes

    // The game banks the whole rider + board into the carve (pose.bank); here only a
    // little extra upper-body lean. Knees bend in a deep carve via crouch.
    const lean = Math.max(-1, Math.min(1, p.lean)) * 0.12;
    this.board.rotation.z = 0;

    // Arms balance: counter the lean, flap a bit in the air.
    const flap = p.air ? Math.sin(p.time * 9) * 0.25 : 0;
    this.armL.rotation.x = -0.4 - lean * 0.8 + flap;
    this.armR.rotation.x = 0.4 - lean * 0.8 - flap;
    this.armL.rotation.z = this.armR.rotation.z = 0.25 + crouch * 0.4;
    if (p.grab) {
      // Reach down to the board.
      this.armR.rotation.set(0, 0, -1.9);
      this.armL.rotation.set(-0.9, 0, 0.6);
    }

    // Wingsuit: blend the body to lying flat, arms and legs spread, membranes out.
    if (p.wingsuit > 0.001) {
      const target = p.flare > 0 ? this.flareQ : this.flyQ;
      this.body.quaternion.slerpQuaternions(this.standQ, target, p.wingsuit);
      const flutter = Math.sin(p.time * 40) * 0.03;
      this.armL.rotation.set((Math.PI / 2) * p.wingsuit + flutter, 0, 0);
      this.armR.rotation.set((-Math.PI / 2) * p.wingsuit - flutter, 0, 0);
      this.legL.rotation.x = 0.25 * p.wingsuit;
      this.legR.rotation.x = -0.25 * p.wingsuit;
      this.membranes.visible = p.wingsuit > 0.5;
      this.membranes.scale.set(1, 1, 0.3 + 0.7 * p.wingsuit + flutter);
      this.board.rotation.z = 0;
    } else {
      this.body.quaternion.copy(p.switchStance ? this.switchQ : this.standQ);
      this.legL.rotation.x = this.legR.rotation.x = 0;
      this.membranes.visible = false;
    }

    // Crash tumble: spin the whole rider.
    if (p.wingsuit <= 0.001) {
      // Carve lean: the body tilts into the turn (after the stance rotation).
      this.body.rotateOnWorldAxis(Z_AXIS, -lean);
    }
    if (p.tumble > 0) {
      this.body.rotateX(p.tumble * Math.PI * 4);
      this.board.rotation.x = p.tumble * Math.PI * 4;
    } else {
      this.board.rotation.x = 0;
    }
  }
}
