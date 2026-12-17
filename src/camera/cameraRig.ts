// Chase camera: spring follow behind the direction of travel, speed-based FOV, never under the snow.

import * as THREE from 'three';
import { tuning } from '../config/tuning';
import type { TerrainSampler } from '../world/terrain';

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  private readonly look = new THREE.Vector3();
  private readonly dir = new THREE.Vector3(0, 0, -1);
  private readonly desired = new THREE.Vector3();
  private readonly lookTarget = new THREE.Vector3();
  private shake = 0;
  /** 0 = riding camera, 1 = flight camera (blend). */
  flight = 0;
  /** Bank angle (rad) in flight: the camera rolls a little with it. */
  bank = 0;
  /** Dip: pushes the camera down briefly (landing). */
  private dip = 0;

  dipDown(amount: number): void {
    this.dip = Math.min(1.5, this.dip + amount);
  }

  constructor(private readonly terrain: TerrainSampler) {
    this.camera = new THREE.PerspectiveCamera(tuning.camera.fovMin, 16 / 9, 0.1, 1200);
  }

  kick(amount: number): void {
    this.shake = Math.min(1, this.shake + amount);
  }

  /** Jump straight to the rider (start / respawn). */
  snap(target: THREE.Vector3, velocity: THREE.Vector3): void {
    this.update(target, velocity, 1, true);
  }

  update(target: THREE.Vector3, velocity: THREE.Vector3, dt: number, instant = false): void {
    const c = tuning.camera;
    const speed = velocity.length();
    // Follow the horizontal direction of travel (smoothed).
    const hv = new THREE.Vector3(velocity.x, 0, velocity.z);
    if (hv.lengthSq() > 1) {
      hv.normalize();
      this.dir.lerp(hv, instant ? 1 : 1 - Math.exp(-3 * dt)).normalize();
    }
    const fc = tuning.flightCamera;
    const speedT = Math.min(1, speed / c.fovSpeedMax);
    const fl = this.flight;
    const dist = c.distance * (1 + (c.closeAtSpeed - 1) * speedT) * (1 - fl) + fc.distance * fl;
    const height = (c.height * (1 - 0.2 * speedT)) * (1 - fl) + fc.height * fl - this.dip;
    this.dip *= Math.exp(-4 * dt);
    this.desired.copy(target).addScaledVector(this.dir, -dist);
    // In flight the camera follows the flight path (behind and slightly above), not the slope.
    this.desired.y = (Math.max(this.desired.y, target.y) * (1 - fl) + target.y * fl) + height;

    const k = instant ? 1 : 1 - Math.exp(-c.stiffness * dt);
    this.camera.position.lerp(this.desired, k);
    // Terrain avoidance.
    const ground = this.terrain.height(this.camera.position.x, this.camera.position.z) + c.minClearance;
    if (this.camera.position.y < ground) this.camera.position.y = ground;

    this.lookTarget.copy(target).addScaledVector(velocity, c.lookAhead);
    this.lookTarget.y += 0.9;
    this.look.lerp(this.lookTarget, instant ? 1 : 1 - Math.exp(-12 * dt));
    this.camera.lookAt(this.look);
    if (fl > 0.01) this.camera.rotateZ(-this.bank * fl * (tuning.flightCamera.maxRollDeg / tuning.wingsuit.maxBankDeg));

    if (this.shake > 0.001) {
      const s = this.shake * 0.05;
      this.camera.rotation.x += (Math.random() - 0.5) * s;
      this.camera.rotation.y += (Math.random() - 0.5) * s;
      this.shake *= Math.exp(-8 * dt);
    }

    const fovMax = c.fovMax + (tuning.flightCamera.fovMax - c.fovMax) * fl;
    const flightT = Math.min(1, speed / (tuning.wingsuit.maxSpeed * 0.9));
    const t2 = fl > 0 ? speedT * speedT * (1 - fl) + flightT * fl : speedT * speedT;
    const fov = c.fovMin + (fovMax - c.fovMin) * t2;
    if (Math.abs(fov - this.camera.fov) > 0.01) {
      this.camera.fov += (fov - this.camera.fov) * (instant ? 1 : 1 - Math.exp(-4 * dt));
      this.camera.updateProjectionMatrix();
    }
  }

  resize(w: number, h: number): void {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
}
