// Meshes for the rider: rounded low-poly shapes in Alfred's colors, merged per
// body part (one shared vertex-colored material). PrimitiveRider poses them.
//
// Rig space: the rider faces +X (toes), the board runs along Z (nose at −Z when
// riding regular), board bottom at y = 0. Limb bones hang down (−Y) from their joint.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const COLORS = {
  jacket: 0xf26a1b,
  grey: 0x8a8f99,
  pants: 0x3a3d44,
  beanie: 0x1e2026,
  goggles: 0xff8a2a,
  skin: 0xe8b894,
  board: 0x2a6fdb,
  boardArt: 0xffffff,
  boots: 0x23262c,
  binding: 0x14161a,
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

export interface RiderBody {
  board: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group; // origin at the waist; holds the head
  head: THREE.Group;
  thighs: THREE.Mesh[]; // [nose-side leg, tail-side leg] in regular stance
  shins: THREE.Mesh[];
  upperArms: THREE.Mesh[];
  foreArms: THREE.Mesh[]; // forearm + glove
  membranes: THREE.Mesh; // wingsuit wings (hidden while riding)
}

/** A colored shape for merging into one mesh. */
function part(geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, ry = 0): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const ball = (r: number, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 10, 8).scale(sx, sy, sz);
/** A rounded limb hanging down from its joint, `len` long. */
const limb = (rTop: number, rBottom: number, len: number, color: number): THREE.BufferGeometry[] => [
  part(new THREE.CylinderGeometry(rTop, rBottom, len, 9, 1, true), color, 0, -len / 2, 0),
  part(ball(rTop), color, 0, 0, 0),
  part(ball(rBottom), color, 0, -len, 0),
];

/** Snowboard outline with round, slightly raised nose and tail. */
function boardShape(): THREE.BufferGeometry {
  const halfW = 0.15;
  const halfL = 0.775;
  const waist = 0.02; // sidecut: narrower in the middle
  const shape = new THREE.Shape();
  const pts: [number, number][] = [];
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / steps; // nose arc (toward +y of the shape)
    pts.push([Math.sin(a) * halfW, halfL - halfW + Math.cos(a) * halfW]);
  }
  pts.push([halfW - waist, 0]);
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI / 2 + (Math.PI * i) / steps;
    pts.push([Math.sin(a) * halfW, -(halfL - halfW) + Math.cos(a) * halfW]);
  }
  pts.push([-(halfW - waist), 0]);
  shape.moveTo(pts[0][0], pts[0][1]);
  for (const [x, y] of pts.slice(1)) shape.lineTo(x, y);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2); // lie flat: thickness along +Y
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const tip = Math.max(0, (Math.abs(pos.getZ(i)) - 0.52) / 0.255);
    pos.setY(i, pos.getY(i) + 0.075 * tip * tip);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Build every body part and add it to `rig`. */
export function buildRiderBody(rig: THREE.Object3D): RiderBody {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const mesh = (parts: THREE.BufferGeometry[], parent: THREE.Object3D, name = ''): THREE.Mesh => {
    const m = new THREE.Mesh(mergeGeometries(parts), mat);
    m.name = name;
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  // Board along Z with a little mountain graphic, bindings and two boots (feet point to +X).
  const board = new THREE.Group();
  const art = (s: number, x: number, z: number) => {
    const g = new THREE.ConeGeometry(0.11 * s, 0.2 * s, 3);
    g.rotateX(-Math.PI / 2);
    g.scale(1, 0.15, 1);
    return part(g, COLORS.boardArt, x, 0.045, z);
  };
  const foot = (z: number, ry: number) => [
    part(box(0.26, 0.03, 0.2), COLORS.binding, -0.01, 0.05, z, ry), // base plate
    part(box(0.035, 0.2, 0.17), COLORS.binding, -0.135, 0.15, z, ry), // highback
    part(box(0.2, 0.035, 0.21), COLORS.binding, 0.02, 0.15, z, ry), // strap
    part(ball(0.075, 1.9, 0.85, 1), COLORS.boots, 0.0, 0.115, z, ry), // boot
    part(ball(0.075, 1, 1.25, 0.95), COLORS.boots, -0.06, 0.17, z, ry), // boot cuff
  ];
  mesh(
    [
      part(boardShape(), COLORS.board),
      part(box(0.2, 0.004, 0.05), COLORS.boardArt, 0, 0.038, -0.5),
      part(box(0.2, 0.004, 0.05), COLORS.boardArt, 0, 0.038, -0.42),
      art(1, 0, 0.42),
      art(0.7, 0.06, 0.52),
      ...foot(-RIG.footHalf, 0.26),
      ...foot(RIG.footHalf, -0.1),
    ],
    board,
    'board',
  );
  rig.add(board);

  // Legs: thigh and shin hang down from their joint; IK points them every frame.
  const thighs = [0, 1].map(() => mesh(limb(0.1, 0.088, RIG.thigh, COLORS.pants), rig, 'thigh'));
  const shins = [0, 1].map(() => mesh(limb(0.088, 0.08, RIG.shin, COLORS.pants), rig, 'shin'));

  const pelvis = new THREE.Group();
  mesh([part(ball(0.15, 0.95, 0.85, 1.35), COLORS.pants, 0, -0.02, 0)], pelvis, 'pelvis');
  rig.add(pelvis);

  // Upper body bends at the waist (torso origin = pelvis): a jacket with grey shoulders and a hood.
  const torso = new THREE.Group();
  mesh(
    [
      part(new THREE.CylinderGeometry(0.2, 0.185, 0.46, 12).scale(0.82, 1, 1.16), COLORS.jacket, 0, 0.26, 0),
      part(ball(0.2, 0.82, 0.5, 1.16), COLORS.jacket, 0, 0.03, 0), // hem
      part(ball(0.2, 0.86, 0.62, 1.42), COLORS.grey, 0, RIG.shoulderY - 0.01, 0), // shoulders
      part(ball(0.12, 1, 0.8, 1.15), COLORS.grey, -0.09, RIG.shoulderY + 0.07, 0), // hood on the back
      part(box(0.012, 0.42, 0.02), COLORS.boots, 0.166, 0.27, 0), // zip
    ],
    torso,
    'torso',
  );
  const head = new THREE.Group();
  head.position.y = RIG.neckY;
  const ring = (r: number, h: number, from: number, len: number) => new THREE.CylinderGeometry(r, r, h, 12, 1, true, from, len);
  mesh(
    [
      part(new THREE.CylinderGeometry(0.075, 0.09, 0.1, 9), COLORS.grey, 0, 0.02, 0), // neck warmer
      part(ball(0.125, 1, 1.05, 0.98), COLORS.skin, 0.01, 0.155, 0),
      part(new THREE.SphereGeometry(0.134, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), COLORS.beanie, 0, 0.175, 0),
      part(ring(0.139, 0.055, 0, Math.PI * 2), COLORS.grey, 0, 0.2, 0), // beanie cuff
      part(ball(0.045), COLORS.jacket, -0.01, 0.325, 0), // pompom
      part(ring(0.135, 0.028, 0, Math.PI * 2), COLORS.boots, 0.008, 0.16, 0), // goggle strap
      part(ring(0.14, 0.085, Math.PI / 2 - 0.95, 1.9), COLORS.goggles, 0.008, 0.16, 0), // lens (faces +X)
    ],
    head,
    'head',
  );
  torso.add(head);
  rig.add(torso);

  const upperArms = [0, 1].map(() => mesh(limb(0.075, 0.066, RIG.upperArm, COLORS.jacket), rig, 'upperArm'));
  const foreArms = [0, 1].map(() =>
    mesh(
      [...limb(0.066, 0.058, RIG.foreArm, COLORS.grey), part(ball(0.072, 1, 1.15, 1), COLORS.boots, 0, -RIG.foreArm - 0.04, 0)],
      rig,
      'foreArm',
    ),
  );

  // Wingsuit membranes (rig space, arms straight out): arm wings and a leg wing.
  const sh = RIG.hipHeight + RIG.shoulderY;
  const hy = RIG.hipHeight - 0.03;
  const reach = RIG.shoulderHalf + RIG.upperArm + RIG.foreArm + RIG.hand * 0.5;
  const { x: fx, y: fy } = FLY_FEET;
  const tris = [
    [0, sh, -RIG.shoulderHalf], [0, sh, -reach], [0, hy, -RIG.hipHalf],
    [0, sh, RIG.shoulderHalf], [0, sh, reach], [0, hy, RIG.hipHalf],
    [0, hy, -RIG.hipHalf], [fx, fy, -RIG.footHalf], [fx, fy, RIG.footHalf],
    [0, hy, -RIG.hipHalf], [fx, fy, RIG.footHalf], [0, hy, RIG.hipHalf],
  ].flat();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
  geo.computeVertexNormals();
  const membranes = new THREE.Mesh(
    geo,
    new THREE.MeshLambertMaterial({ color: COLORS.jacket, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }),
  );
  membranes.name = 'membranes';
  membranes.visible = false;
  rig.add(membranes);

  return { board, pelvis, torso, head, thighs, shins, upperArms, foreArms, membranes };
}
