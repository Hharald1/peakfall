// Everything the wingsuit shows and sounds like: flight camera blend, contrails,
// proximity whoosh, ground warning, landing marker and the flight HUD.

import * as THREE from 'three';
import { tuning } from '../config/tuning';
import type { Rider } from '../player/rider';
import { approach, gradeLanding, type LandingGrade } from '../player/landing';
import type { ProximityTier } from '../player/proximity';
import type { TerrainSampler } from '../world/terrain';
import type { SnowParticles } from './particles';
import type { AudioEngine } from '../audio/audio';
import type { Hud } from '../ui/hud';
import type { CameraRig } from '../camera/cameraRig';
import { LandingMarker } from './landingMarker';

const TIER_RANK: Record<ProximityTier, number> = { NONE: 0, CLOSE: 1, TIGHT: 2, INSANE: 3 };

export class FlightFx {
  readonly marker = new LandingMarker();
  private lastTier: ProximityTier = 'NONE';
  private beepTimer = 0;
  private readonly p = new THREE.Vector3();
  private readonly n = new THREE.Vector3();
  private readonly right = new THREE.Vector3();

  constructor(
    private readonly terrain: TerrainSampler,
    private readonly particles: SnowParticles,
    private readonly audio: AudioEngine,
    private readonly hud: Hud,
    private readonly camRig: CameraRig,
  ) {}

  update(r: Rider, at: THREE.Vector3, dt: number, time: number, showUi: boolean): void {
    const flying = r.mode === 'wingsuit';
    const cam = this.camRig;
    cam.flight += ((flying ? 1 : 0) - cam.flight) * (1 - Math.exp(-(flying ? 2.5 : 4) * dt));
    cam.bank = flying ? r.flight.phi : 0;

    // Proximity: contrails from the wingtips from TIGHT, whoosh when you get closer.
    const tier = flying ? r.prox.tier : 'NONE';
    if (TIER_RANK[tier] > TIER_RANK[this.lastTier]) {
      this.audio.whoosh(TIER_RANK[tier] / 3);
      if (tier === 'INSANE') cam.kick(0.25);
    }
    this.lastTier = tier;
    if (TIER_RANK[tier] >= 2) {
      this.right.set(Math.cos(r.flight.psi), 0, Math.sin(r.flight.psi)).multiplyScalar(1.05);
      this.particles.trail(this.p.copy(at).add(this.right), tier === 'INSANE' ? 2 : 1);
      this.particles.trail(this.p.copy(at).sub(this.right), tier === 'INSANE' ? 2 : 1);
      cam.kick(0.02 * TIER_RANK[tier]);
    }

    // Ground warning: under ~1.2 s to impact and not already flaring.
    const warning = flying && r.prox.timeToImpact < tuning.proximity.warnTime && r.flareTimer <= 0;
    this.beepTimer -= dt;
    if (warning && this.beepTimer <= 0) {
      this.audio.beep();
      this.beepTimer = 0.22;
    }

    // Landing marker + flare hint.
    let flareHint = false;
    if (flying && r.clearance < tuning.flare.showMarkerBelow) {
      const hit = this.predictTouchdown(r);
      if (hit) {
        this.marker.show(this.p, this.n, hit.grade, time);
        flareHint = r.flareTimer <= 0 && hit.tti < 1.6;
      } else this.marker.hide();
    } else this.marker.hide();

    const proxNear = flying ? 1 - r.prox.distance / tuning.proximity.range : 0;
    this.hud.setFlight({
      flying: flying && showUi,
      altitude: r.clearance,
      tier,
      proximity: Math.max(0, proxNear),
      warning: warning && showUi,
      stalled: flying && r.flight.stalled,
      flareHint: flareHint && showUi,
    });
    this.hud.showWings(showUi && r.mode === 'air' && r.canDeploy);
  }

  /** March along the velocity to the snow; grade what a flare *now* would give. */
  private predictTouchdown(r: Rider): { grade: LandingGrade; tti: number } | null {
    const speed = r.vel.length();
    if (speed < 1) return null;
    const step = 1.5;
    const f = tuning.flare;
    for (let s = step; s < speed * 4; s += step) {
      this.p.copy(r.pos).addScaledVector(r.vel, s / speed);
      const ground = this.terrain.height(this.p.x, this.p.z);
      if (this.p.y > ground) continue;
      this.p.y = ground;
      const nn = this.terrain.normal(this.p.x, this.p.z);
      this.n.set(nn.x, nn.y, nn.z);
      const tti = s / speed;
      const a = approach(r.vel, this.n);
      const flareLeft = r.flareTimer > 0 ? r.flareTimer : f.duration;
      const k = Math.exp(-f.normalDamping * Math.min(tti, flareLeft));
      const after = f.settleSpeed + (a.normalSpeed - f.settleSpeed) * k;
      let grade = gradeLanding(after, a.angleDeg, this.terrain.surface(this.p.x, this.p.z));
      if (r.flareTimer <= 0 && tti > f.duration && grade !== 'BAIL') grade = 'SKETCHY'; // too early to flare
      return { grade, tti };
    }
    return null;
  }
}
