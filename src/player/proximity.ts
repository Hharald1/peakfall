// Proximity: short rays against the heightfield and nearby obstacles,
// plus time-to-impact along the velocity for the ground warning.

import { tuning } from '../config/tuning';
import type { TerrainSampler } from '../world/terrain';
import type { ColliderHash } from '../world/props';

export type ProximityTier = 'NONE' | 'CLOSE' | 'TIGHT' | 'INSANE';

export interface ProximityResult {
  distance: number; // nearest surface (m), = range when nothing is near
  tier: ProximityTier;
  multiplier: number; // 0, 1, 2 or 4
  timeToImpact: number; // s along the current velocity (Infinity if clear)
}

interface V3 {
  x: number;
  y: number;
  z: number;
}

/** March a ray until it goes under the terrain. Returns the hit distance or `range`. */
function march(t: TerrainSampler, p: V3, d: V3, range: number, step: number): number {
  for (let s = step; s <= range; s += step) {
    const x = p.x + d.x * s;
    const y = p.y + d.y * s;
    const z = p.z + d.z * s;
    if (y <= t.height(x, z)) return s;
  }
  return range;
}

export function tierFor(distance: number): { tier: ProximityTier; multiplier: number } {
  const p = tuning.proximity;
  if (distance < p.insane) return { tier: 'INSANE', multiplier: 4 };
  if (distance < p.tight) return { tier: 'TIGHT', multiplier: 2 };
  if (distance < p.close) return { tier: 'CLOSE', multiplier: 1 };
  return { tier: 'NONE', multiplier: 0 };
}

export function scanProximity(t: TerrainSampler, colliders: ColliderHash | null, pos: V3, vel: V3): ProximityResult {
  const p = tuning.proximity;
  const speed = Math.hypot(vel.x, vel.y, vel.z);
  // Flight frame: forward (horizontal), right, down.
  const hl = Math.hypot(vel.x, vel.z) || 1;
  const f = { x: vel.x / hl, y: 0, z: vel.z / hl };
  const r = { x: -f.z, y: 0, z: f.x };
  const s2 = Math.SQRT1_2;
  const dirs: V3[] = [
    { x: 0, y: -1, z: 0 },
    { x: -r.x * s2, y: -s2, z: -r.z * s2 },
    { x: r.x * s2, y: -s2, z: r.z * s2 },
    { x: -r.x, y: 0, z: -r.z },
    r,
    f,
    { x: f.x * s2, y: -s2, z: f.z * s2 },
  ];
  let distance = p.range;
  for (const d of dirs) distance = Math.min(distance, march(t, pos, d, distance, 1));
  if (colliders && pos.y - t.height(pos.x, pos.z) < 10) {
    distance = Math.min(distance, Math.max(0, colliders.nearest(pos.x, pos.z, p.range)));
  }

  let timeToImpact = Infinity;
  if (speed > 1) {
    const look = speed * p.warnTime * 1.5;
    const d = { x: vel.x / speed, y: vel.y / speed, z: vel.z / speed };
    const hit = march(t, pos, d, look, 1.5);
    if (hit < look) timeToImpact = hit / speed;
  }
  return { distance, ...tierFor(distance), timeToImpact };
}
