// Energy-based arcade glider (see GAME_DESIGN appendix E).
// State: speed s, flight-path angle γ, heading ψ, bank φ.

import { tuning } from '../config/tuning';

const DEG = Math.PI / 180;

export interface FlightInput {
  steer: number; // -1..1 → bank
  pitch: number; // -1 (dive) .. +1 (pull up)
  tuck: boolean; // arms in: dive faster
}

export class Flight {
  s = 40;
  gamma = -18 * DEG;
  psi = 0; // same convention as Rider.heading: forward = (sin ψ, 0, −cos ψ)
  phi = 0;
  stallTimer = 0;
  stalled = false;

  /** Start from a velocity vector (deploy, or after a flare changed the velocity). */
  fromVelocity(v: { x: number; y: number; z: number }, keepHeading = false): void {
    this.s = Math.max(1, Math.hypot(v.x, v.y, v.z));
    this.gamma = Math.asin(Math.max(-1, Math.min(1, v.y / this.s)));
    if (!keepHeading && Math.hypot(v.x, v.z) > 0.5) this.psi = Math.atan2(v.x, -v.z);
  }

  velocity(out: { x: number; y: number; z: number }): void {
    const c = Math.cos(this.gamma);
    out.x = this.s * c * Math.sin(this.psi);
    out.y = this.s * Math.sin(this.gamma);
    out.z = -this.s * c * Math.cos(this.psi);
  }

  /** One fixed step. Returns true when a stall turned into a tumble. */
  step(dt: number, input: FlightInput): boolean {
    const w = tuning.wingsuit;
    const g = tuning.riding.gravity;

    // Bank toward the stick; heading turns with bank (coordinated turn).
    const bankTarget = input.steer * w.maxBankDeg * DEG;
    this.phi += (bankTarget - this.phi) * (1 - Math.exp(-w.bankResponse * dt));
    this.psi += (g * Math.tan(this.phi) * dt) / Math.max(this.s, 5);

    // Pitch: the stick picks a glide path between steep dive and gentle climb.
    let target =
      input.pitch >= 0
        ? w.gammaGlideDeg + (w.gammaMaxDeg - w.gammaGlideDeg) * input.pitch
        : w.gammaGlideDeg + (w.gammaMinDeg - w.gammaGlideDeg) * -input.pitch;
    if (input.tuck) target += w.tuckGammaBiasDeg;
    target = Math.max(w.gammaMinDeg, Math.min(w.gammaMaxDeg, target)) * DEG;

    // Authority fades with speed; below stall the suit drops its nose.
    this.stalled = this.s < w.stallSpeed;
    const stallT = Math.min(1, Math.max(0, (this.s - w.minSpeed) / (w.stallSpeed - w.minSpeed)));
    const authority = Math.min(1.5, this.s / w.refSpeed) * (this.stalled ? stallT : 1);
    const k = 1 - Math.exp(-w.pitchResponse * authority * dt);
    this.gamma += (target - this.gamma) * k;
    if (this.stalled) {
      this.gamma += (w.gammaMinDeg * DEG - this.gamma) * (1 - stallT) * 1.5 * dt;
      this.stallTimer = input.pitch > 0.5 ? this.stallTimer + dt : Math.max(0, this.stallTimer - dt);
    } else {
      this.stallTimer = 0;
    }

    // Energy: diving converts height to speed, drag bleeds it.
    const drag = input.tuck ? w.tuckDrag : w.drag;
    this.s += (-g * Math.sin(this.gamma) - drag * this.s * this.s) * dt;
    this.s = Math.max(w.minSpeed * 0.7, Math.min(w.maxSpeed, this.s));
    return this.stallTimer > w.stallTumbleTime;
  }
}
