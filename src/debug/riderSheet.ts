// Model sheet (open the game with `?sheet`): the rider and his board from the front,
// side and back on a plain backdrop, close-ups, and a few poses from the game – for
// comparing the code-built model with Alfred's reference pictures. `?sheet&night`
// lights it like the game's moonlit night. Not loaded in the normal game.

import * as THREE from 'three';
import { placeBone, solveTwoBone } from '../rider/ik';
import { PrimitiveRider, type RiderPose } from '../rider/primitiveRider';
import { buildRiderBody, RIG } from '../rider/riderBody';
import { RiderExtras } from '../rider/riderExtras';
import { sampleAtmosphere, createAtmosphere } from '../world/atmosphere';

const DEG = Math.PI / 180;
const SPACING = 12; // m between figures, so they never show up in each other's view

interface View {
  x: number; // viewport, fractions of the canvas
  y: number;
  w: number;
  h: number;
  target: THREE.Vector3;
  dir: THREE.Vector3; // from the target toward the camera
  size: number; // m shown vertically
  up?: THREE.Vector3;
}

/** The body in a neutral A-pose on its board, looking straight ahead. */
function standing(): THREE.Group {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);
  const body = buildRiderBody(rig);
  body.pelvis.position.set(0, RIG.hipHeight + 0.07, 0);
  body.torso.position.copy(body.pelvis.position);
  const hinge = new THREE.Vector3();
  const joint = new THREE.Vector3();
  const end = new THREE.Vector3();
  for (const i of [0, 1]) {
    const out = i === 0 ? -1 : 1;
    const hip = new THREE.Vector3(0, -0.03, out * RIG.hipHalf).add(body.pelvis.position);
    const ankle = new THREE.Vector3(-0.02, RIG.ankle, out * RIG.footHalf);
    solveTwoBone(hip, ankle, RIG.thigh, RIG.shin, new THREE.Vector3(1, 0.1, out * 0.25).normalize(), joint, end, hinge);
    placeBone(body.thighs[i], hip, joint, hinge);
    placeBone(body.shins[i], joint, end, hinge);
    const shoulder = new THREE.Vector3(0, RIG.shoulderY, out * RIG.shoulderHalf).add(body.torso.position);
    const reach = (RIG.upperArm + RIG.foreArm + RIG.hand) * 0.93;
    const hand = shoulder.clone().add(new THREE.Vector3(0.03, -Math.cos(27 * DEG) * reach, out * Math.sin(27 * DEG) * reach));
    solveTwoBone(shoulder, hand, RIG.upperArm, RIG.foreArm + RIG.hand, new THREE.Vector3(-0.7, -0.2, out * 0.6).normalize(), joint, end, hinge);
    placeBone(body.upperArms[i], shoulder, joint, hinge);
    placeBone(body.foreArms[i], joint, end, hinge);
  }
  // Let the scarf settle (no wind: it hangs down his back).
  const extras = new RiderExtras(root, body);
  for (let i = 0; i < 120; i++) extras.update(1 / 60, i / 60);
  return root;
}

function pose(over: Partial<RiderPose>): RiderPose {
  return {
    dt: 1 / 60, time: 0, crouch: 0, squash: 0, tuck: 0, carve: 0, brake: 0, bank: 0, steer: 0, air: 0, grab: null, grabAmount: 0,
    tweak: 0, press: 0, rail: 0, balance: 0, wingsuit: 0, flare: 0, tumble: 0, switchStance: false, facing: 1, spinRate: 0, ...over,
  };
}

/** A posed rider that has been moving at `speed` (m/s, toward the nose) so the scarf streams. */
function posed(at: THREE.Vector3, q: THREE.Quaternion, speed: number, over: Partial<RiderPose>): THREE.Object3D {
  const rider = new PrimitiveRider();
  const p = pose(over);
  const travel = new THREE.Vector3(0, 0, -1);
  const FRAMES = 150;
  rider.object.quaternion.copy(q);
  // Turned about the middle of the body, like flips in the game.
  const pivot = new THREE.Vector3(0, 0.62, 0);
  const home = at.clone().add(pivot).sub(pivot.clone().applyQuaternion(q));
  for (let i = FRAMES; i >= 0; i--) {
    rider.object.position.copy(home).addScaledVector(travel, -speed * p.dt * i);
    p.time = (FRAMES - i) * p.dt;
    rider.setPose(p);
  }
  return rider.object;
}

export function showRiderSheet(container: HTMLElement, night: boolean): void {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setScissorTest(true);
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const backdrop = new THREE.Color(night ? 0x1b2a52 : 0xcccccc);

  // Day: neutral studio light. Night: the game's moon and sky light.
  const at = sampleAtmosphere(night ? 0.84 : 0.22, createAtmosphere());
  const hemi = night ? new THREE.HemisphereLight(at.hemiSky, at.hemiGround, at.hemiPower) : new THREE.HemisphereLight(0xffffff, 0x9a9a9a, 1.5);
  const sun = night ? new THREE.DirectionalLight(at.sun, at.sunPower) : new THREE.DirectionalLight(0xffffff, 2.1);
  scene.add(hemi, sun);

  const views: View[] = [];
  const slot = (n: number) => new THREE.Vector3(n * SPACING, 0, 0);
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  // Row 1: turnaround (front, side, back, three-quarter).
  const mid = V(0, 0.98, 0);
  const turn: THREE.Vector3[] = [V(1, 0, 0), V(0, 0, 1), V(-1, 0, 0), V(1, 0.25, 0.9)];
  turn.forEach((dir, i) => {
    const fig = standing();
    fig.position.copy(slot(i));
    scene.add(fig);
    views.push({ x: i / 4, y: 0.5, w: 1 / 4, h: 0.5, target: slot(i).add(mid), dir, size: 2.2 });
  });

  // Row 2 left: head close-ups (front, three-quarter) of two more copies.
  [V(1, 0, 0), V(0.75, 0.1, 1)].forEach((dir, i) => {
    const fig = standing();
    fig.position.copy(slot(4 + i));
    scene.add(fig);
    views.push({ x: i * 0.14, y: 0.25, w: 0.14, h: 0.25, target: slot(4 + i).add(V(0, 1.58, 0)), dir, size: 0.82 });
  });
  // Row 2 right: the board from above, below and the side.
  const boardAt = slot(6);
  const fig = standing();
  fig.position.copy(boardAt);
  scene.add(fig);
  const deckOnly = standing();
  deckOnly.position.copy(slot(7));
  deckOnly.traverse((o) => {
    if (o instanceof THREE.Mesh && o.name !== 'deck' && o.name !== 'board') o.visible = false;
  });
  scene.add(deckOnly);
  views.push({ x: 0.29, y: 0.25, w: 0.4, h: 0.085, target: slot(7).add(V(0, 0, 0)), dir: V(0, 1, 0), size: 0.36, up: V(-1, 0, 0) });
  views.push({ x: 0.29, y: 0.335, w: 0.4, h: 0.085, target: slot(7).add(V(0, 0, 0)), dir: V(0, -1, 0), size: 0.36, up: V(-1, 0, 0) });
  views.push({ x: 0.29, y: 0.42, w: 0.4, h: 0.08, target: slot(7).add(V(0, 0.12, 0)), dir: V(1, 0, 0), size: 0.36 });
  // Seen as the game camera sees him: from behind and above.
  views.push({ x: 0.7, y: 0.25, w: 0.3, h: 0.25, target: boardAt.clone().add(V(0, 0.9, 0)), dir: V(-0.3, 0.45, 1), size: 2.3 });

  // Row 3: poses from the game, at speed.
  const bank = (deg: number) => new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -deg * DEG);
  const flip = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 2).premultiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -2.7));
  const poses: [THREE.Quaternion, number, Partial<RiderPose>, THREE.Vector3][] = [
    [bank(0), 14, { crouch: 0.15 }, V(-0.5, 0.35, 1)],
    [bank(50), 16, { carve: 1, crouch: 0.5, bank: 50 * DEG, steer: 1 }, V(1, 0.25, -0.8)],
    [bank(-50), 16, { carve: 1, crouch: 0.5, bank: -50 * DEG, steer: -1 }, V(-1, 0.25, -0.8)],
    [flip, 9, { tuck: 1, air: 1, crouch: 0.2 }, V(0.2, 0.1, 1)],
    [bank(0), 12, { grab: 'INDY', grabAmount: 1, tweak: 1, air: 1, crouch: 0.65 }, V(1, 0.2, -0.7)],
    [bank(0), 30, { wingsuit: 1 }, V(-0.4, 0.8, 1)],
  ];
  poses.forEach(([q, speed, over, dir], i) => {
    const p = slot(8 + i);
    const rider = posed(p, q, speed, over);
    scene.add(rider);
    rider.updateMatrixWorld(true);
    const centre = new THREE.Box3().setFromObject(rider).getCenter(V(0, 0, 0));
    views.push({ x: i / poses.length, y: 0, w: 1 / poses.length, h: 0.25, target: centre, dir, size: 2.3 });
  });

  const camera = new THREE.OrthographicCamera();
  const draw = () => {
    const W = container.clientWidth || window.innerWidth;
    const H = container.clientHeight || window.innerHeight;
    renderer.setSize(W, H, false);
    for (const v of views) {
      renderer.setViewport(v.x * W, v.y * H, v.w * W, v.h * H);
      renderer.setScissor(v.x * W, v.y * H, v.w * W, v.h * H);
      renderer.setClearColor(backdrop);
      const halfH = v.size / 2;
      const halfW = (halfH * v.w * W) / (v.h * H);
      camera.left = -halfW;
      camera.right = halfW;
      camera.top = halfH;
      camera.bottom = -halfH;
      camera.near = 0.1;
      camera.far = 40;
      camera.up.copy(v.up ?? V(0, 1, 0));
      camera.position.copy(v.target).addScaledVector(v.dir.clone().normalize(), 10);
      camera.lookAt(v.target);
      camera.updateProjectionMatrix();
      // Key light from over the camera's left shoulder, as on the reference sheet.
      const side = V(0, 1, 0).cross(v.dir).normalize();
      sun.position.copy(v.target).addScaledVector(v.dir.clone().normalize(), 6).addScaledVector(side, -4).add(V(0, 7, 0));
      sun.target.position.copy(v.target);
      sun.target.updateMatrixWorld();
      renderer.render(scene, camera);
    }
    (window as unknown as { sheetReady: boolean }).sheetReady = true;
  };
  draw();
  window.addEventListener('resize', draw);
}
