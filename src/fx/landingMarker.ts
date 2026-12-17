// Landing marker: a glowing ring on the snow where you'll touch down,
// colored by how good the landing would be if you flare now.

import * as THREE from 'three';
import type { LandingGrade } from '../player/landing';

const COLORS: Record<LandingGrade, number> = {
  PERFECT: 0x46f08a,
  CLEAN: 0x46f08a,
  SKETCHY: 0xffd23a,
  BAIL: 0xff4a3a,
};

export class LandingMarker {
  readonly object: THREE.Group;
  private ring: THREE.Mesh;
  private dot: THREE.Mesh;
  private mat: THREE.MeshBasicMaterial;

  constructor() {
    this.mat = new THREE.MeshBasicMaterial({ color: COLORS.CLEAN, transparent: true, opacity: 0.85, depthWrite: false, fog: false });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(2.2, 3, 32), this.mat);
    this.dot = new THREE.Mesh(new THREE.CircleGeometry(0.6, 16), this.mat);
    this.ring.rotation.x = this.dot.rotation.x = -Math.PI / 2;
    this.object = new THREE.Group();
    this.object.add(this.ring, this.dot);
    this.object.visible = false;
    this.object.renderOrder = 2;
  }

  show(point: THREE.Vector3, normal: THREE.Vector3, grade: LandingGrade, time: number): void {
    this.object.visible = true;
    this.object.position.copy(point).addScaledVector(normal, 0.15);
    this.object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
    this.mat.color.setHex(COLORS[grade]);
    const pulse = 1 + 0.12 * Math.sin(time * 10);
    this.ring.scale.setScalar(pulse);
  }

  hide(): void {
    this.object.visible = false;
  }
}
