// Edge physics while riding: carve, skid, the brake skid ("kasa") and rebound.
//
// Built on how carving really works (research notes in docs/CHANGELOG.md, round 5):
// - A carving board runs along its own edge like a rail, so the turn itself costs no
//   speed. Carving never makes you faster – gravity does.
// - The edge only holds so much: the arc can't be tighter than the board's sidecut
//   (minRadius) and can't pull harder than the rider can stand (grip, in g). Twist the
//   board round faster than that and it slides sideways: a skid. The slide scrapes snow,
//   and the more the board is across the motion, the more of that scrape brakes.
// - Speed is controlled by the shape of the turn: across the hill gravity pulls less.
// - A deep, clean carve bends the board; at the edge change it springs back and kicks
//   you into the next turn (rebound) – a small push, not a boost.

import type { Vector3 } from 'three';
import { tuning, type Surface } from '../config/tuning';
import { smoothstep } from '../core/spring';

const DEG = Math.PI / 180;

export class Edge {
  load = 0; // m/s² the edge pushes sideways this step (how hard he turns or brakes)
  skid = 0; // m/s the board slides sideways while scraping (0 = a clean carve)
  flex = 0; // 0..1 bend in the board from a deep, clean carve
  slip = 0; // rad between the board and where it's going
  private side = 0; // −1 / +1 which way the current turn goes (stick side)
  private pushLeft = 0; // s of rebound push left
  private pushAccel = 0; // m/s²

  reset(): void {
    this.load = this.skid = this.flex = this.slip = 0;
    this.side = 0;
    this.pushLeft = 0;
  }

  /**
   * One step on the snow: turn the motion along the board where the edge holds, scrape
   * where it slides. `f` (board forward) and `across` span the snow under the board, both
   * unit length; `n` is the snow normal. `pressure` scales the scrape of a board that's
   * sliding across (the brake), 1 = normal.
   */
  grip(vel: Vector3, f: Vector3, across: Vector3, n: Vector3, surface: Exclude<Surface, 'rock'>, pressure: number, dt: number): void {
    const C = tuning.carving;
    const g = tuning.riding.gravity;
    const along = vel.dot(f);
    const side = vel.dot(across);
    const normal = vel.dot(n);
    const planar = Math.hypot(along, side);
    // Sideways push the edge can give. Carving: as tight as the sidecut allows and as hard
    // as the rider can hold. A board sliding right across only scrapes (and brakes).
    const slip = Math.atan2(Math.abs(side), Math.abs(along));
    const slide = smoothstep((C.slipDeg + 7) * DEG, C.skidAngleDeg * DEG, slip);
    const carveHold = Math.min((planar * planar) / C.minRadius, C.grip[surface] * g);
    const hold = carveHold + (C.scrape[surface] * g * pressure - carveHold) * slide;
    const removed = Math.min(Math.abs(side), hold * dt);
    // While the edge keeps up (no more sideways motion than it can turn this step) the
    // board runs on its edge: the motion turns and keeps its speed. Beyond that the board
    // slides, and the sideways speed it scrapes away is lost.
    const clean = Math.abs(side) <= hold * dt ? 1 - slide : 0;
    const scraped = removed * (1 - clean);
    let left = Math.abs(side) - (removed - scraped);
    const kept = Math.sign(along || 1) * Math.sqrt(Math.max(0, planar * planar - left * left));
    left -= scraped;
    this.load = removed / dt;
    this.skid = Math.max(0, Math.abs(side) - hold * dt) + Math.abs(side) * slide;
    this.slip = slip;
    vel.copy(f).multiplyScalar(kept).addScaledVector(across, Math.sign(side) * left).addScaledVector(n, normal);
  }

  /**
   * Board flex and rebound. `steer` is the stick (−1..1), `deep` = carving far over (the
   * carve zone). Returns the rebound strength (0..1) on the step the edge changes, else 0.
   */
  flexStep(steer: number, deep: boolean, speed: number, braking: boolean, dt: number): number {
    const C = tuning.carving;
    if (braking) {
      this.flex = 0;
      this.side = 0;
      return 0;
    }
    if (deep && this.carving && speed >= C.reboundMinSpeed) {
      // Bends faster the harder the edge works (a traverse bends it only a little).
      const load = Math.min(1, this.load / (C.flexLoad * tuning.riding.gravity));
      this.flex = Math.min(1, this.flex + (dt / C.flexTime) * (0.25 + 0.75 * load));
    } else {
      this.flex *= Math.exp(-dt / C.flexRelax);
    }
    if (Math.abs(steer) < 0.3) return 0;
    const s = Math.sign(steer);
    let rebound = 0;
    if (this.side !== 0 && s !== this.side && this.flex >= C.minFlex) {
      rebound = this.flex;
      this.pushLeft = C.reboundTime;
      this.pushAccel = (C.reboundSpeed * rebound) / C.reboundTime;
      this.flex = 0;
    }
    this.side = s;
    return rebound;
  }

  /** True while the board runs on its edge (at most the small slip of a hard carve, no sliding). */
  get carving(): boolean {
    return this.slip <= (tuning.carving.slipDeg + 2) * DEG;
  }

  /** m/s of rebound push to add along the board this step. */
  push(dt: number): number {
    if (this.pushLeft <= 0) return 0;
    const t = Math.min(dt, this.pushLeft);
    this.pushLeft -= dt;
    return this.pushAccel * t;
  }
}
