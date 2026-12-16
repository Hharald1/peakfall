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
    const speedT = Math.min(1, speed / c.fovSpeedMax);
    const dist = c.distance * (1 + (c.closeAtSpeed - 1) * speedT);
    const height = c.height * (1 - 0.2 * speedT);
    this.desired.copy(target).addScaledVector(this.dir, -dist);
    this.desired.y = Math.max(this.desired.y, target.y) + height;

    const k = instant ? 1 : 1 - Math.exp(-c.stiffness * dt);
    this.camera.position.lerp(this.desired, k);
    // Terrain avoidance.
    const ground = this.terrain.height(this.camera.position.x, this.camera.position.z) + c.minClearance;
    if (this.camera.position.y < ground) this.camera.position.y = ground;

    this.lookTarget.copy(target).addScaledVector(velocity, c.lookAhead);
    this.lookTarget.y += 0.9;
    this.look.lerp(this.lookTarget, instant ? 1 : 1 - Math.exp(-12 * dt));
    this.camera.lookAt(this.look);

    if (this.shake > 0.001) {
      const s = this.shake * 0.05;
      this.camera.rotation.x += (Math.random() - 0.5) * s;
      this.camera.rotation.y += (Math.random() - 0.5) * s;
      this.shake *= Math.exp(-8 * dt);
    }

    const fov = c.fovMin + (c.fovMax - c.fovMin) * speedT * speedT;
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
