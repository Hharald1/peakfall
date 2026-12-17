// Course features near the rider. M2: orange exit flags and a wind sock at every cliff edge.

import * as THREE from 'three';
import type { Cliff, TerrainSampler } from './terrain';

function flag(color: number): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.2, 5), new THREE.MeshLambertMaterial({ color: 0x333840 }));
  pole.position.y = 1.6;
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.8), new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
  cloth.position.set(0.6, 2.75, 0);
  g.add(pole, cloth);
  return g;
}

function windSock(): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 4.5, 5), new THREE.MeshLambertMaterial({ color: 0x333840 }));
  pole.position.y = 2.25;
  const sock = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.15, 1.6, 8, 1, true),
    new THREE.MeshLambertMaterial({ color: 0xff7a1a, side: THREE.DoubleSide }),
  );
  sock.rotation.z = Math.PI / 2;
  sock.position.set(0.85, 4.3, 0);
  sock.name = 'sock';
  g.add(pole, sock);
  return g;
}

export class Features {
  readonly group = new THREE.Group();
  private built = new Map<number, THREE.Group>();

  constructor(private readonly terrain: TerrainSampler) {}

  update(z: number, viewDistance: number, time: number): void {
    const cliffs = this.terrain.cliffsBetween(z - viewDistance, z + 80);
    const wanted = new Set<number>();
    for (const c of cliffs) {
      if (c.z0 > z + 80 || c.z0 < z - viewDistance) continue;
      wanted.add(c.index);
      if (!this.built.has(c.index)) this.build(c);
    }
    for (const [i, g] of this.built) {
      if (!wanted.has(i)) {
        this.group.remove(g);
        g.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
        this.built.delete(i);
      } else {
        const sock = g.getObjectByName('sock');
        if (sock) sock.rotation.y = Math.sin(time * 1.7 + i) * 0.35;
      }
    }
  }

  private build(c: Cliff): void {
    const g = new THREE.Group();
    const t = this.terrain;
    const z = c.z0 + 2.5;
    const x = t.spineX(z);
    for (const side of [-1, 1]) {
      for (const k of [8, 20]) {
        const f = flag(0xff6a00);
        const fx = x + side * k;
        f.position.set(fx, t.height(fx, z), z);
        g.add(f);
      }
    }
    const sock = windSock();
    const sx = x + 30;
    sock.position.set(sx, t.height(sx, z + 4), z + 4);
    g.add(sock);
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
    this.group.add(g);
    this.built.set(c.index, g);
  }
}
