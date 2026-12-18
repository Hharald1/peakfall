// Meshes for the placeholder rider: low-poly boxes in Alfred's colors, merged per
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

/** Build every body part and add it to `rig`. */
export function buildRiderBody(rig: THREE.Object3D): RiderBody {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const mesh = (parts: THREE.BufferGeometry[], parent: THREE.Object3D, name = ''): THREE.Mesh => {
    const m = new THREE.Mesh(mergeGeometries(parts), mat);
    m.name = name;
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  // Board along Z with a little mountain graphic and two boots (feet point to +X).
  const board = new THREE.Group();
  const art = (s: number, x: number, z: number) => {
    const g = new THREE.ConeGeometry(0.11 * s, 0.2 * s, 3);
    g.rotateX(-Math.PI / 2);
    g.scale(1, 0.15, 1);
    return part(g, COLORS.boardArt, x, 0.045, z);
  };
  mesh(
    [
      part(box(0.3, 0.04, 1.55), COLORS.board, 0, 0.02, 0),
      art(1, 0, 0.36),
      art(0.7, 0.06, 0.48),
      part(box(0.27, 0.12, 0.13), COLORS.boots, -0.01, 0.1, -RIG.footHalf, 0.26),
      part(box(0.27, 0.12, 0.13), COLORS.boots, -0.01, 0.1, RIG.footHalf, -0.1),
    ],
    board,
    'board',
  );
  rig.add(board);

  // Legs: thigh and shin hang down from their joint; IK points them every frame.
  const thighs = [0, 1].map(() => mesh([part(box(0.17, RIG.thigh, 0.19), COLORS.pants, 0, -RIG.thigh / 2, 0)], rig, 'thigh'));
  const shins = [0, 1].map(() => mesh([part(box(0.15, RIG.shin, 0.17), COLORS.pants, 0, -RIG.shin / 2, 0)], rig, 'shin'));

  const pelvis = new THREE.Group();
  mesh([part(box(0.25, 0.2, 0.38), COLORS.pants, 0, -0.03, 0)], pelvis, 'pelvis');
  rig.add(pelvis);

  // Upper body bends at the waist (torso origin = pelvis).
  const torso = new THREE.Group();
  mesh(
    [part(box(0.3, 0.5, 0.44), COLORS.jacket, 0, 0.29, 0), part(box(0.32, 0.11, 0.56), COLORS.grey, 0, RIG.shoulderY + 0.02, 0)],
    torso,
    'torso',
  );
  const head = new THREE.Group();
  head.position.y = RIG.neckY;
  mesh(
    [
      part(box(0.25, 0.25, 0.25), COLORS.skin, 0.01, 0.15, 0),
      part(box(0.27, 0.13, 0.27), COLORS.beanie, 0, 0.29, 0),
      part(box(0.06, 0.08, 0.23), COLORS.goggles, 0.135, 0.17, 0),
    ],
    head,
    'head',
  );
  torso.add(head);
  rig.add(torso);

  const upperArms = [0, 1].map(() => mesh([part(box(0.12, RIG.upperArm, 0.12), COLORS.jacket, 0, -RIG.upperArm / 2, 0)], rig, 'upperArm'));
  const foreArms = [0, 1].map(() =>
    mesh(
      [
        part(box(0.11, RIG.foreArm, 0.11), COLORS.grey, 0, -RIG.foreArm / 2, 0),
        part(box(0.12, 0.1, 0.12), COLORS.boots, 0, -RIG.foreArm - 0.035, 0),
      ],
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
