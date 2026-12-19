// The finish line: two posts, a checkered banner and a line across the snow.

import * as THREE from 'three';
import type { TerrainSampler } from './terrain';

const HALF_WIDTH = 16;

function banner(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f26a1b';
  g.fillRect(0, 0, 512, 64);
  for (let i = 0; i < 32; i++) {
    for (let j = 0; j < 2; j++) {
      g.fillStyle = (i + j) % 2 ? '#14161a' : '#ffffff';
      if (i < 9 || i > 22) g.fillRect(i * 16, j * 32, 16, 32);
    }
  }
  g.fillStyle = '#ffffff';
  g.font = '900 italic 46px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('FINISH', 256, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class FinishGate {
  readonly group = new THREE.Group();

  constructor(terrain: TerrainSampler, z: number) {
    const x = terrain.spineX(z);
    const post = new THREE.MeshLambertMaterial({ color: 0x23262c });
    const tops: THREE.Vector3[] = [];
    for (const side of [-1, 1]) {
      const px = x + side * HALF_WIDTH;
      const y = terrain.height(px, z);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 9, 6), post);
      m.position.set(px, y + 4.5, z);
      m.castShadow = true;
      this.group.add(m);
      tops.push(new THREE.Vector3(px, y + 8, z));
    }
    const cloth = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 2.2),
      new THREE.MeshBasicMaterial({ map: banner(), side: THREE.DoubleSide, fog: true }),
    );
    cloth.position.copy(tops[0]).add(tops[1]).multiplyScalar(0.5);
    cloth.scale.x = tops[0].distanceTo(tops[1]);
    cloth.rotation.z = Math.atan2(tops[1].y - tops[0].y, tops[1].x - tops[0].x);
    this.group.add(cloth);
    // The line on the snow: short strips that follow the ground.
    const paint = new THREE.MeshLambertMaterial({ color: 0xf26a1b });
    const strips = 8;
    for (let i = 0; i < strips; i++) {
      const sx = x - HALF_WIDTH + ((i + 0.5) * 2 * HALF_WIDTH) / strips;
      const strip = new THREE.Mesh(new THREE.BoxGeometry((2 * HALF_WIDTH) / strips, 0.12, 0.7), i % 2 ? paint : post);
      strip.position.set(sx, terrain.height(sx, z) + 0.05, z);
      this.group.add(strip);
    }
  }

  dispose(): void {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  }
}
