// Autopilot bot: rides the course line, avoids the walls, and pops ollies now and then.
// Used by the smoke test (?autopilot) and the title screen background.

import { tuning } from '../config/tuning';
import { wrapAngle, type Rider, type RiderInput } from '../player/rider';
import type { TerrainSampler } from '../world/terrain';

export class Autopilot {
  private holdTimer = 0;
  private cooldown = 2;
  private weave = 0;

  constructor(private readonly terrain: TerrainSampler) {}

  input(rider: Rider, dt: number): RiderInput {
    this.weave += dt;
    const speed = Math.max(rider.speed, 5);
    const lookAhead = 12 + speed * 1.1;
    const z = rider.pos.z - lookAhead;
    // Gentle S-carves around the line so it looks like riding, not a rail.
    const targetX = this.terrain.spineX(z) + Math.sin(this.weave * 0.7) * tuning.props.clearLineHalfWidth * 0.45;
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
      } else if (this.cooldown <= 0) {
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
}
