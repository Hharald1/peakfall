// Meshes for the rider, built in code after Alfred's model sheet: beanie with a pompom,
// big goggles, teal puffer jacket with a hood, baggy cargo pants, mittens, chunky boots
// and a board with bindings. Faceted low-poly shapes, merged per body part (one shared
// vertex-coloured material). PrimitiveRider poses them; the skeleton (RIG) is unchanged.
//
// Rig space: the rider faces +X (toes), the board runs along Z (nose at −Z when
// riding regular), board bottom at y = 0. Limb bones hang down (−Y) from their joint.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BOARD, buildDeck } from './boardDeck';
import { ball, band, box, lathe, limb, mixHex, part, selfLit, SWATCH, type Geo } from './riderParts';

const COLORS = {
  jacket: SWATCH.tealDark,
  jacketLight: SWATCH.teal,
  stripe: SWATCH.cream,
  trim: SWATCH.orange, // zip, pocket flaps, straps, neck gaiter and scarf
  pants: SWATCH.navy,
  pocket: mixHex(SWATCH.navy, SWATCH.grey, 0.45),
  mittens: SWATCH.yellow,
  beanie: SWATCH.coral,
  beanieCuff: SWATCH.red,
  pompom: SWATCH.yellow,
  goggleFrame: SWATCH.cream,
  lens: SWATCH.orange,
  lensShine: mixHex(SWATCH.orange, SWATCH.yellow, 0.7),
  strap: SWATCH.navy,
  skin: SWATCH.skin,
  mouth: mixHex(SWATCH.red, SWATCH.hair, 0.4),
  hair: SWATCH.hair,
  boots: SWATCH.navy,
  bootCuff: SWATCH.grey,
  sole: SWATCH.cream,
  binding: mixHex(SWATCH.navy, 0x000000, 0.35),
};

/** Body proportions (m). */
export const RIG = {
  thigh: 0.41,
  shin: 0.41,
  upperArm: 0.27,
  foreArm: 0.25,
  hand: 0.07, // glove beyond the wrist: the point that touches the snow
  hipHeight: 0.86, // pelvis standing tall
  hipHalf: 0.12,
  footHalf: 0.26, // half stance width
  ankle: 0.13,
  shoulderY: 0.5,
  shoulderHalf: 0.29,
  neckY: 0.58,
  openYaw: 0.3, // upper body opens toward the nose
};

/** Feet in the wingsuit pose (knees bent, board up behind): the leg wing ends there. */
export const FLY_FEET = { x: -0.29, y: 0.44 };

/** Where the pompom sits on the beanie (head space). */
export const POM_REST = new THREE.Vector3(-0.047, 0.458, 0);
/** Where the scarf tails leave the neck (torso space) and the way they point at rest. */
export const SCARF_ROOT = new THREE.Vector3(-0.2, 0.7, 0);

export interface RiderBody {
  board: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group; // origin at the waist; holds the head
  head: THREE.Group;
  pom: THREE.Mesh; // pompom, child of the head (wobbles)
  thighs: THREE.Mesh[]; // [nose-side leg, tail-side leg] in regular stance
  shins: THREE.Mesh[];
  upperArms: THREE.Mesh[];
  foreArms: THREE.Mesh[]; // forearm + mitten
  membranes: THREE.Mesh; // wingsuit wings (hidden while riding)
}

/** Turn a finished group of parts around Y and move it (a boot on its binding, say). */
function place(parts: Geo[], x: number, y: number, z: number, ry: number): Geo[] {
  return parts.map((g) => g.rotateY(ry).translate(x, y, z));
}

// Jacket outline, waist to collar: [radius, height above the waist]. The dip is the quilt seam.
const JACKET: [number, number][] = [
  [0.215, -0.02], [0.24, 0.04], [0.244, 0.13], [0.228, 0.215], [0.24, 0.3], [0.234, 0.4], [0.205, 0.475], [0.15, 0.53], [0.1, 0.56], [0, 0.565],
];
const JACKET_DEEP = 0.84;
const JACKET_WIDE = 1.06;

/** A boot strapped into its binding. Local space: toes toward +X, standing on the deck. */
function bootAndBinding(): Geo[] {
  const top = BOARD.thick;
  const tilt = (g: Geo, a: number) => g.rotateZ(a);
  const strap = (x: number, y: number, len: number, lean: number): Geo[] => [
    part(tilt(box(len, 0.022, 0.21), lean), COLORS.trim, x, y, 0),
    part(box(0.036, y - top - 0.02, 0.014), COLORS.binding, x - 0.012, (y + top) / 2 + 0.01, 0.101),
    part(box(0.036, y - top - 0.02, 0.014), COLORS.binding, x - 0.012, (y + top) / 2 + 0.01, -0.101),
  ];
  return [
    // Binding: base plate, highback behind the heel, two straps.
    part(box(0.275, 0.022, 0.2), COLORS.binding, 0, top + 0.011, 0),
    part(tilt(box(0.028, 0.2, 0.15), -0.14), COLORS.binding, -0.158, top + 0.125, 0),
    part(tilt(box(0.03, 0.05, 0.19), -0.14), COLORS.binding, -0.15, top + 0.05, 0),
    ...strap(0.0, top + 0.168, 0.06, -0.55),
    ...strap(0.105, top + 0.128, 0.05, -0.3),
    // Boot: pale sole, rounded toe, heel block, a shaft leaning forward, strap round the cuff.
    part(box(0.31, 0.034, 0.142), COLORS.sole, 0.0, top + 0.039, 0),
    part(ball(0.078, 1.25, 0.8, 0.9), COLORS.boots, 0.07, top + 0.106, 0),
    part(box(0.17, 0.11, 0.14), COLORS.boots, -0.045, top + 0.108, 0),
    part(tilt(new THREE.CylinderGeometry(0.07, 0.078, 0.17, 8), -0.22), COLORS.boots, -0.02, top + 0.2, 0),
    part(tilt(new THREE.CylinderGeometry(0.076, 0.079, 0.032, 8, 1, true), -0.22), COLORS.trim, -0.012, top + 0.236, 0),
    part(tilt(new THREE.CylinderGeometry(0.073, 0.074, 0.03, 8), -0.22), COLORS.bootCuff, 0.0, top + 0.285, 0),
  ];
}

/** Baggy cargo-pant thigh; the pocket with its orange flap sits on the outside (`side`: −1 / +1). */
function thighParts(side: number): Geo[] {
  const a = 0.5; // pocket turned a little toward the front
  const r = 0.122;
  const on = (g: Geo, color: number, y: number, out: number, along = 0) =>
    part(g, color, (r + out) * Math.sin(a) + along * Math.cos(a), y, side * ((r + out) * Math.cos(a) - along * Math.sin(a)), side * a);
  return [
    ...limb(0.134, 0.13, RIG.thigh, COLORS.pants),
    on(box(0.13, 0.15, 0.034), COLORS.pocket, -0.235, 0),
    on(box(0.138, 0.04, 0.04), COLORS.trim, -0.15, 0.003),
    on(box(0.022, 0.11, 0.04), COLORS.trim, -0.225, 0.001, 0.058), // trim down the front edge
  ];
}

/** Pant leg from the knee down: wide, then gathered over the boot. */
function shinParts(): Geo[] {
  return [
    part(ball(0.13), COLORS.pants),
    part(lathe([[0.106, -0.345], [0.158, -0.29], [0.15, -0.15], [0.13, 0]], 8), COLORS.pants),
  ];
}

function headParts(): Geo[] {
  const cx = 0.012; // head centre (head space: origin at the neck)
  const cy = 0.165;
  const tilt = 0.2; // the beanie slouches back on the head
  const onHead = (g: Geo, color: number, lean = 0) => part(g.rotateZ(lean), color, cx, cy, 0);
  // A patch of a ring round the head between two angles (0 = straight ahead, + toward +Z).
  const patch = (profile: [number, number][], from: number, to: number, color: number, segs: number) =>
    onHead(lathe(profile, segs, 1, 1, (to - from) / 2).rotateY(-(from + to) / 2).translate(0, -0.008, 0), color);
  // Goggles: tall at the sides, cut away over the nose. `r` = how far out, `drop` = how far down the sides reach.
  const goggles = (r: number, lip: number, top: number, drop: number, bridge: number, wide: number, color: number): Geo[] => {
    const ring = (bottom: number): [number, number][] => [[r - lip, bottom - 0.012], [r, bottom], [r, top], [r - lip * 0.7, top + 0.012]];
    const NOSE = 0.2;
    return [patch(ring(bridge), -NOSE, NOSE, color, 2), patch(ring(drop), NOSE, wide, color, 4), patch(ring(drop), -wide, -NOSE, color, 4)];
  };
  // A shaggy lock of hair sticking out from under the beanie, `a` rad round from the front.
  const tuft = (a: number, y: number, len: number, droop: number) =>
    part(
      new THREE.ConeGeometry(0.05, len, 4).translate(0, len * 0.3, 0).rotateZ(-Math.PI / 2 - droop).rotateY(-a),
      COLORS.hair,
      cx + Math.cos(a) * 0.105,
      cy + y,
      Math.sin(a) * 0.105,
    );
  const hair = new THREE.SphereGeometry(0.148, 10, 3, Math.PI + 0.78, Math.PI * 2 - 1.56, Math.PI * 0.4, Math.PI * 0.36);
  return [
    // Neck gaiter: a thick roll under the chin, and the neck above it.
    part(lathe([[0.08, -0.1], [0.118, -0.075], [0.124, -0.04], [0.112, -0.016], [0.075, -0.01]], 9), COLORS.trim),
    part(new THREE.CylinderGeometry(0.062, 0.07, 0.12, 8, 1, true), COLORS.skin, 0.004, 0.01, 0), // neck
    part(ball(0.135, 0.97, 1.2, 0.97), COLORS.skin, cx, cy, 0),
    part(ball(0.024, 1.1, 1, 0.9), COLORS.skin, cx + 0.124, cy - 0.084, 0), // nose
    part(box(0.012, 0.012, 0.052), COLORS.mouth, cx + 0.094, cy - 0.118, 0), // a small smile
    part(box(0.012, 0.012, 0.024), COLORS.mouth, cx + 0.093, cy - 0.111, 0.035, -0.5),
    part(box(0.012, 0.012, 0.024), COLORS.mouth, cx + 0.093, cy - 0.111, -0.035, 0.5),
    onHead(hair, COLORS.hair),
    ...[1.0, 1.5, 2.1, 2.7].flatMap((a, i) => [tuft(a, -0.03 - 0.012 * i, 0.12, 0.75), tuft(-a, -0.03 - 0.012 * i, 0.12, 0.75)]),
    tuft(Math.PI, -0.07, 0.11, 0.9),
    // Beanie: wide folded cuff, cream stripe, crown.
    onHead(lathe([[0.142, 0.012], [0.163, 0.024], [0.166, 0.09], [0.159, 0.102]], 9), COLORS.beanieCuff, tilt),
    onHead(lathe([[0.159, 0.1], [0.16, 0.134]], 9), COLORS.stripe, tilt),
    onHead(lathe([[0.159, 0.132], [0.15, 0.166], [0.128, 0.202], [0.092, 0.228], [0.045, 0.242], [0, 0.245]], 9), COLORS.beanie, tilt),
    // Goggles: cream frame, big orange lens (lighter along the top), dark strap round the back.
    ...goggles(0.167, 0.03, 0.052, -0.08, -0.04, 1.12, COLORS.goggleFrame),
    ...goggles(0.172, 0.004, 0.0, -0.046, -0.016, 0.92, COLORS.lens),
    ...goggles(0.172, 0.004, 0.022, 0.0, 0.0, 0.92, COLORS.lensShine),
    onHead(lathe([[0.166, -0.026], [0.172, -0.006], [0.166, 0.014]], 7, 1, 1, Math.PI - 1.0).rotateY(Math.PI), COLORS.strap),
  ];
}

function torsoParts(): Geo[] {
  const jacket = (half = Math.PI, lift = 0, segs = 10, to = JACKET.length) =>
    lathe(JACKET.slice(0, to), segs, JACKET_DEEP, JACKET_WIDE, half, lift);
  // A point on the jacket front, `a` rad round from the zip.
  const front = (g: Geo, color: number, a: number, y: number, r: number, lean: number) =>
    part(g.rotateX(lean), color, r * Math.cos(a) * JACKET_DEEP, y, r * Math.sin(a) * JACKET_WIDE, -a);
  // Hood collar: a fat roll lying on the shoulders, scooped low at the front.
  const roll: [number, number][] = [[0.13, -0.07], [0.2, -0.04], [0.222, 0.03], [0.2, 0.095], [0.145, 0.085]];
  const lean = (g: Geo, a: number) => g.rotateZ(a);
  return [
    part(jacket(), COLORS.jacket),
    part(jacket(0.05, 0.006, 1, 8), COLORS.trim), // zip
    front(box(0.014, 0.135, 0.018), COLORS.trim, 0.74, 0.115, 0.243, 0.3), // pocket zips
    front(box(0.014, 0.135, 0.018), COLORS.trim, -0.74, 0.115, 0.243, -0.3),
    part(lean(lathe(roll, 10, 0.98, 1.26), -0.6), COLORS.jacket, -0.035, 0.53, 0),
    // The gaiter fills the collar and drapes onto the chest.
    part(lean(lathe([[0.1, -0.08], [0.165, -0.05], [0.172, 0.0], [0.135, 0.035]], 9, 0.95, 1.0), -0.5), COLORS.trim, -0.01, 0.535, 0),
    part(ball(0.155, 0.8, 1.0, 1.4), COLORS.jacket, -0.185, 0.5, 0), // the hood, bunched on the back
    part(ball(0.052, 1, 0.9, 1.15), COLORS.trim, SCARF_ROOT.x + 0.02, SCARF_ROOT.y, 0), // scarf knot
  ];
}

/** Build every body part and add it to `rig`. */
export function buildRiderBody(rig: THREE.Object3D): RiderBody {
  const mat = selfLit(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const mesh = (parts: Geo[], parent: THREE.Object3D, name = ''): THREE.Mesh => {
    const m = new THREE.Mesh(mergeGeometries(parts), mat);
    m.name = name;
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  // Board along Z: the painted deck, plus bindings and boots (feet point to +X, duck stance).
  const board = new THREE.Group();
  mesh([...place(bootAndBinding(), 0, 0, -RIG.footHalf, 0.26), ...place(bootAndBinding(), 0, 0, RIG.footHalf, -0.1)], board, 'board');
  board.add(buildDeck());
  rig.add(board);

  // Legs: thigh and shin hang down from their joint; IK points them every frame.
  const thighs = [-1, 1].map((side) => mesh(thighParts(side), rig, 'thigh'));
  const shins = [0, 1].map(() => mesh(shinParts(), rig, 'shin'));

  // Hips: the seat of the pants, and the jacket hem (it stays with the hips when he bends).
  const pelvis = new THREE.Group();
  mesh(
    [
      part(ball(0.16, 0.95, 0.9, 1.42), COLORS.pants, 0, -0.035, 0),
      part(lathe([[0.2, -0.095], [0.238, -0.06], [0.246, 0.01], [0.234, 0.07]], 10, JACKET_DEEP, JACKET_WIDE), COLORS.jacket),
    ],
    pelvis,
    'pelvis',
  );
  rig.add(pelvis);

  // Upper body bends at the waist (torso origin = pelvis).
  const torso = new THREE.Group();
  mesh(torsoParts(), torso, 'torso');
  const head = new THREE.Group();
  head.position.y = RIG.neckY;
  mesh(headParts(), head, 'head');
  // (Its own mesh so it can wobble; the mesh origin stays at the neck like the head's.)
  const pom = mesh([part(ball(0.084), COLORS.pompom, POM_REST.x, POM_REST.y, POM_REST.z)], head, 'pom');
  torso.add(head);
  rig.add(torso);

  // Arms: puffy sleeves with a cream stripe, dark cuffs, big mittens (thumb to the inside).
  const upperArms = [0, 1].map(() =>
    mesh([...limb(0.092, 0.09, RIG.upperArm, COLORS.jacket), band(0.0965, 0.085, -0.1, COLORS.stripe)], rig, 'upperArm'),
  );
  const foreArms = [0, 1].map(() =>
    mesh(
      [
        ...limb(0.09, 0.08, RIG.foreArm, COLORS.jacket),
        band(0.084, 0.045, -RIG.foreArm + 0.035, COLORS.strap),
        part(ball(0.096, 0.74, 1.12, 1.04), COLORS.mittens, 0, -RIG.foreArm - 0.042, 0),
        part(ball(0.042, 1, 1.25, 1), COLORS.mittens, -0.07, -RIG.foreArm - 0.02, 0),
      ],
      rig,
      'foreArm',
    ),
  );

  const membranes = buildWings();
  rig.add(membranes);

  return { board, pelvis, torso, head, pom, thighs, shins, upperArms, foreArms, membranes };
}

/**
 * The wingsuit (rig space, arms straight out along ±Z): two big arm wings that run from
 * the shoulder past the hand to a wingtip and down to the knee, and a tail wing from the
 * hips to both ends of the board. Striped panels with a dark leading edge, so it reads
 * as a wingsuit from far behind. Painted in the sheet's swatches, so suits recolour it.
 */
function buildWings(): THREE.Mesh {
  const sh = RIG.hipHeight + RIG.shoulderY;
  const hy = RIG.hipHeight - 0.03;
  const reach = RIG.shoulderHalf + RIG.upperArm + RIG.foreArm + RIG.hand * 0.5;
  const { x: fx, y: fy } = FLY_FEET;
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  type P = [number, number, number];
  const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const tri = (a: P, b: P, d: P, hex: number) => {
    pos.push(...a, ...b, ...d);
    c.setHex(hex);
    for (let i = 0; i < 3; i++) col.push(c.r, c.g, c.b);
  };
  /** A wing between a leading edge (a0→a1) and a trailing edge (b0→b1), in spanwise stripes. */
  const panel = (a0: P, a1: P, b0: P, b1: P, stripes: number[]) => {
    const n = stripes.length;
    for (let i = 0; i < n; i++) {
      const p0 = lerp(a0, a1, i / n);
      const p1 = lerp(a0, a1, (i + 1) / n);
      const q0 = lerp(b0, b1, i / n);
      const q1 = lerp(b0, b1, (i + 1) / n);
      // Dark band along the leading edge, then the stripe.
      const m0 = lerp(p0, q0, 0.14);
      const m1 = lerp(p1, q1, 0.14);
      tri(p0, p1, m0, SWATCH.navy);
      tri(p1, m1, m0, SWATCH.navy);
      tri(m0, m1, q0, stripes[i]);
      tri(m1, q1, q0, stripes[i]);
    }
  };
  const A = SWATCH.orange;
  const B = SWATCH.cream;
  for (const side of [-1, 1]) {
    // Arm wing: shoulder → wingtip beyond the hand; trailing edge from the knee out to the tip.
    // (Bigger than a real suit on purpose: from the chase camera it has to read as wings.)
    panel([0.03, sh + 0.04, side * 0.1], [0.03, sh - 0.02, side * (reach + 0.85)], [fx * 0.9, fy + 0.05, side * 0.2], [-0.2, sh - 0.62, side * (reach + 0.6)], [A, B, A, B, A, B, A]);
  }
  // Tail wing: hips → the ends of the board held up behind the legs.
  const tail = BOARD.halfL - 0.06;
  panel([-0.02, hy, -0.16], [-0.02, hy, 0.16], [fx - 0.13, fy - 0.05, -tail], [fx - 0.13, fy - 0.05, tail], [B, A, B, A]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const membranes = new THREE.Mesh(geo, selfLit(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.3));
  membranes.name = 'membranes';
  membranes.castShadow = true;
  membranes.visible = false;
  return membranes;
}
