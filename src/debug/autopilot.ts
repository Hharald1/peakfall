// Autopilot bot: rides the course line, aims for kickers and rails, spins and grabs
// off kickers, balances on rails, and pops ollies now and then.
// Used by the smoke test (?autopilot) and the title screen background.

import { tuning } from '../config/tuning';
import { wrapAngle, type Rider, type RiderInput } from '../player/rider';
import type { TerrainSampler } from '../world/terrain';

export class Autopilot {
  private holdTimer = 0;
  private cooldown = 2;
  private weave = 0;
  private airPlan: { swipes: number; dir: number; grab: boolean; swipeTimer: number } | null = null;

  constructor(private readonly terrain: TerrainSampler) {}

  input(rider: Rider, dt: number): RiderInput {
    this.weave += dt;
    if (rider.mode === 'wingsuit') return this.fly(rider);
    if (rider.mode === 'air' && rider.canDeploy) return { steer: 0, hold: false, released: false, deploy: true };
    if (rider.mode === 'grinding') {
      // Lean against the wobble.
      const b = rider.grind.balance;
      return { steer: Math.max(-1, Math.min(1, b * 1.6)), hold: false, released: false };
    }
    if (rider.mode === 'air') return this.trick(rider, dt);
    this.airPlan = null;
    const speed = Math.max(rider.speed, 5);
    // Gentle S-carves around the line so it looks like riding, not a rail,
    // unless a kicker or rail is coming up: then line up with it.
    const feature = this.nextFeature(rider);
    const lookAhead = feature ? 6 + speed * 0.4 : 12 + speed * 1.1;
    const z = rider.pos.z - lookAhead;
    const targetX = feature
      ? feature.x(z)
      : this.terrain.spineX(z) + Math.sin(this.weave * 0.7) * tuning.props.clearLineHalfWidth * 0.45;
    const desired = Math.atan2(targetX - rider.pos.x, lookAhead);
    const diff = wrapAngle(desired - rider.heading);
    // Steer sets a carve angle relative to the course (see Rider.courseHeading).
    const maxCarve = (tuning.riding.maxCarveDeg * Math.PI) / 180;
    const steer = Math.max(-1, Math.min(1, wrapAngle(desired - rider.courseHeading()) / maxCarve));

    let hold = false;
    let released = false;
    if (rider.mode === 'riding') {
      this.cooldown -= dt;
      if (this.holdTimer > 0) {
        this.holdTimer -= dt;
        hold = true;
        if (this.holdTimer <= 0) {
          hold = false;
          released = true;
          this.cooldown = 3 + Math.random() * 3;
        }
      } else if (this.cooldown <= 0 && !feature) {
        this.holdTimer = 0.25 + Math.random() * 0.4;
        hold = true;
      } else {
        // Tuck on straights.
        hold = Math.abs(diff) < 0.08 && speed < 22;
      }
    } else {
      this.holdTimer = 0;
    }
    return { steer, hold, released };
  }

  /** The next kicker or rail ahead (within 70 m), as a line x(z) to follow. */
  private nextFeature(rider: Rider): { x: (z: number) => number } | null {
    const z0 = rider.pos.z;
    const kick = this.terrain.kickersBetween(z0 - 70, z0 + 2).filter((k) => k.z - k.length < z0 - 1);
    const rail = this.terrain.railsBetween(z0 - 70, z0 + 2).filter((r) => r.z1 < z0 - 1);
    const k = kick.sort((a, b) => b.z - a.z)[0];
    const r = rail.sort((a, b) => b.z0 - a.z0)[0];
    if (k && (!r || k.z > r.z0)) {
      // Extend the line uphill so we approach lined up with the ramp.
      return { x: (z) => k.x + k.dxdz * Math.min(k.length, k.z - z) };
    }
    if (r) {
      const dxdz = (r.x1 - r.x0) / (r.z1 - r.z0);
      return { x: (z) => r.x0 + dxdz * (Math.max(r.z1, z) - r.z0) };
    }
    return null;
  }

  /** In the air: plan a spin (and maybe a grab) for the airtime we have, let go before touchdown. */
  private trick(rider: Rider, dt: number): RiderInput {
    const g = tuning.riding.gravity;
    // Vertical speed relative to the slope below (the ground falls away as we fly downhill).
    const p = rider.pos;
    const ahead = 0.2;
    const drop = (this.terrain.height(p.x, p.z) - this.terrain.height(p.x + rider.vel.x * ahead, p.z + rider.vel.z * ahead)) / ahead;
    const vy = rider.vel.y + drop;
    const h = Math.max(0, rider.clearance);
    const timeLeft = (vy + Math.sqrt(vy * vy + 2 * g * h)) / g;
    if (!this.airPlan) this.airPlan = { swipes: 0, dir: Math.random() < 0.5 ? -1 : 1, grab: Math.random() < 0.7, swipeTimer: 0 };
    const plan = this.airPlan;
    // Whenever the last spin has come round and there's time for another 360, swipe twice more.
    const spinDone = Math.abs(rider.air.spinTarget - rider.air.spin) < 1e-3;
    const fullTurn = 360 / tuning.tricks.spinRate;
    if (rider.airTime > 0.1 && spinDone && plan.swipes === 0 && timeLeft > fullTurn + 0.1) plan.swipes = 2;
    let spin = 0;
    plan.swipeTimer -= dt;
    if (plan.swipes > 0 && plan.swipeTimer <= 0) {
      spin = plan.dir;
      plan.swipes--;
      plan.swipeTimer = 0.1;
    }
    const hold = plan.grab && rider.airTime > 0.15 && timeLeft > 0.35;
    return { steer: 0, hold, released: false, spin, grabDir: 'none' };
  }

  /** Glide a few seconds along the line, dive toward the slope, flare just before touchdown. */
  private fly(rider: Rider): RiderInput {
    const ahead = 40 + rider.speed;
    const z = rider.pos.z - ahead;
    const desired = Math.atan2(this.terrain.spineX(z) - rider.pos.x, ahead);
    const steer = Math.max(-1, Math.min(1, wrapAngle(desired - rider.heading) * 1.8));
    let pitch = 0;
    const tti = rider.prox.timeToImpact;
    if (rider.flight.stalled) pitch = -1;
    else if (tti < 1 && rider.clearance > 8) pitch = 1; // ridge or wall ahead: pull up
    else if (rider.flightTime > 2.5 && rider.clearance > 10) pitch = -0.7;
    const flare = tti < 0.55 && rider.clearance < 8 && rider.flareTimer <= 0;
    return { steer, hold: false, released: false, pitch, flare };
  }
}
