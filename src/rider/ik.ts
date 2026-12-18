// Two-bone inverse kinematics for knees and elbows, plus a helper that points a
// box-shaped bone from one joint to the next.

import { Matrix4, Vector3, type Object3D } from 'three';

const tmpD = new Vector3();
const tmpP = new Vector3();
const tmpX = new Vector3();
const tmpY = new Vector3();
const tmpZ = new Vector3();
const tmpM = new Matrix4();
/** Fraction of full limb length where the soft reach starts. */
export const SOFT_START = 0.94;

/** Any unit vector perpendicular to `v` (unit). */
function perpendicular(v: Vector3, out: Vector3): Vector3 {
  return Math.abs(v.x) < 0.9 ? out.set(1, 0, 0).addScaledVector(v, -v.x).normalize() : out.set(0, 1, 0).addScaledVector(v, -v.y).normalize();
}

/**
 * Bend a two-bone limb (thigh + shin, upper arm + forearm) from `root` toward `target`.
 * `pole` is the direction the middle joint (knee / elbow) bends toward.
 * Writes the joint and the end point; the end stops short if the target is out of reach.
 * `outHinge` (optional) gets the joint's hinge axis: perpendicular to both bones.
 * Returns true if the target was reached.
 */
export function solveTwoBone(
  root: Vector3,
  target: Vector3,
  upper: number,
  lower: number,
  pole: Vector3,
  outJoint: Vector3,
  outEnd: Vector3,
  outHinge?: Vector3,
): boolean {
  const d = tmpD.subVectors(target, root);
  let dist = d.length();
  const full = upper + lower;
  const minReach = Math.abs(upper - lower) + 1e-3;
  if (dist < 1e-6) {
    d.set(0, -1, 0);
  } else {
    d.divideScalar(dist);
  }
  // Soft reach: near full stretch the limb straightens gently instead of snapping
  // straight (a plain IK elbow/knee whips fast in the last few centimetres).
  const softStart = full * SOFT_START;
  const reached = dist <= softStart;
  if (dist > softStart) {
    const soft = full - softStart;
    dist = softStart + soft * (1 - Math.exp(-(dist - softStart) / soft));
  }
  dist = Math.max(minReach, Math.min(full * 0.9995, dist));
  outEnd.copy(root).addScaledVector(d, dist);
  // Law of cosines: how far along root→end the joint sits, and how far it sticks out.
  const along = (upper * upper - lower * lower + dist * dist) / (2 * dist);
  const out = Math.sqrt(Math.max(0, upper * upper - along * along));
  const p = tmpP.copy(pole).addScaledVector(d, -pole.dot(d));
  if (p.lengthSq() < 1e-10) perpendicular(d, p);
  else p.normalize();
  outJoint.copy(root).addScaledVector(d, along).addScaledVector(p, out);
  outHinge?.crossVectors(d, p);
  return reached;
}

/**
 * Place a bone (geometry hanging down from its origin along −Y) so it runs from `from`
 * to `to`, rolled so its local Z is the joint's `hinge` axis (from solveTwoBone) and
 * its front (+X) faces the way the joint bends. The hinge is always perpendicular to the
 * bone, so the bone never flips around its own axis. All in the parent's space.
 */
export function placeBone(bone: Object3D, from: Vector3, to: Vector3, hinge: Vector3): void {
  const y = tmpY.subVectors(from, to);
  if (y.lengthSq() < 1e-10) y.set(0, 1, 0);
  else y.normalize();
  const x = tmpX.crossVectors(y, hinge);
  if (x.lengthSq() < 1e-10) perpendicular(y, x);
  else x.normalize();
  const z = tmpZ.crossVectors(x, y);
  tmpM.makeBasis(x, y, z);
  bone.quaternion.setFromRotationMatrix(tmpM);
  bone.position.copy(from);
}
