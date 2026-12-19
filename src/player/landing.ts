// Landing grade for wingsuit touchdowns: PERFECT / CLEAN / SKETCHY / BAIL.

import { tuning, type Surface } from '../config/tuning';

export type LandingGrade = 'PERFECT' | 'CLEAN' | 'SKETCHY' | 'BAIL';

/**
 * @param normalSpeed speed into the slope (m/s, ≥ 0)
 * @param angleDeg angle between the flight path and the slope surface
 */
export function gradeLanding(normalSpeed: number, angleDeg: number, surface: Surface): LandingGrade {
  const f = tuning.flare;
  const k = surface === 'powder' ? f.powderBonus : surface === 'groomed' ? 1 : f.hardPenalty;
  if (normalSpeed < f.perfectNormal * k && angleDeg < f.perfectAngleDeg * k) return 'PERFECT';
  if (normalSpeed < f.cleanNormal * k && angleDeg < f.cleanAngleDeg * k) return 'CLEAN';
  // A soft touch at a bad angle is still a landing (a sketchy one): only a hard hit is a bail.
  if (normalSpeed < f.sketchyNormal * k && (angleDeg < f.sketchyAngleDeg * k || normalSpeed < f.cleanNormal * k)) return 'SKETCHY';
  return 'BAIL';
}

/**
 * Speed into the slope, and the angle error: how far the flight direction points
 * away from straight down the slope (landing across or up a steep hill is hard).
 */
export function approach(vel: { x: number; y: number; z: number }, n: { x: number; y: number; z: number }) {
  const vn = vel.x * n.x + vel.y * n.y + vel.z * n.z;
  const normalSpeed = Math.max(0, -vn);
  const fall = Math.hypot(n.x, n.z);
  const hv = Math.hypot(vel.x, vel.z);
  let angleDeg = 0;
  if (fall > 0.05 && hv > 0.5) {
    const cos = (vel.x * n.x + vel.z * n.z) / (hv * fall);
    // On gentle slopes direction matters less; on steep ones it matters fully.
    const steep = Math.min(1, fall / 0.5);
    angleDeg = ((Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI) * steep;
  }
  return { normalSpeed, angleDeg };
}
