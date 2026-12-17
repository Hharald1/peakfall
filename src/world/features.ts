// Course features near the rider. M2: orange exit flags and a wind sock at every cliff edge.

import * as THREE from 'three';
import type { Cliff, TerrainSampler } from './terrain';
import { railTop, type Kicker, type Rail } from './course';

const MAT = {
  post: new THREE.MeshLambertMaterial({ color: 0x333840 }),
  orange: new THREE.MeshLambertMaterial({ color: 0xff6a00 }),
  rail: new THREE.MeshLambertMaterial({ color: 0xc9d2dc }),
  box: new THREE.MeshLambertMaterial({ color: 0x2a6fdb }),
  boxTop: new THREE.MeshLambertMaterial({ color: 0xe8eef6 }),
};

/** A box stretched between two points (for rails, boxes and lips). */
function beam(a: THREE.Vector3, b: THREE.Vector3, w: number, h: number, mat: THREE.Material): THREE.Mesh {
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, len), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.lookAt(b);
  return m;
}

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
  private built = new Map<string, THREE.Group>();

  constructor(private readonly terrain: TerrainSampler) {}

  update(z: number, viewDistance: number, time: number): void {
    const t = this.terrain;
    const wanted = new Set<string>();
    for (const c of t.cliffsBetween(z - viewDistance, z + 80)) {
      if (c.z0 > z + 80 || c.z0 < z - viewDistance) continue;
      const key = `c${c.index}`;
      wanted.add(key);
      if (!this.built.has(key)) this.add(key, this.buildCliff(c));
    }
    for (const k of t.kickersBetween(z - viewDistance, z + 60)) {
      const key = `k${k.index}`;
      wanted.add(key);
      if (!this.built.has(key)) this.add(key, this.buildKicker(k));
    }
    for (const r of t.railsBetween(z - viewDistance, z + 60)) {
      const key = `r${r.index}`;
      wanted.add(key);
      if (!this.built.has(key)) this.add(key, this.buildRail(r));
    }
    for (const [i, g] of this.built) {
      if (!wanted.has(i)) {
        this.group.remove(g);
        g.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
        this.built.delete(i);
      } else {
        const sock = g.getObjectByName('sock');
        if (sock) sock.rotation.y = Math.sin(time * 1.7 + i.length) * 0.35;
      }
    }
  }

  private add(key: string, g: THREE.Group): void {
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
    this.group.add(g);
    this.built.set(key, g);
  }

  /** Orange lip strip and two marker posts so kickers read from far away. */
  private buildKicker(k: Kicker): THREE.Group {
    const g = new THREE.Group();
    const t = this.terrain;
    const d = k.length - 0.25;
    const z = k.z - d;
    const cx = k.x + k.dxdz * d;
    const a = new THREE.Vector3(cx - k.halfWidth, t.height(cx - k.halfWidth, z) + 0.06, z);
    const b = new THREE.Vector3(cx + k.halfWidth, t.height(cx + k.halfWidth, z) + 0.06, z);
    g.add(beam(a, b, 0.5, 0.1, MAT.orange));
    for (const side of [-1, 1]) {
      const px = cx + side * (k.halfWidth + 1.2);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.6, 5), MAT.orange);
      post.position.set(px, t.height(px, z) + 0.8, z);
      g.add(post);
    }
    return g;
  }

  private buildRail(r: Rail): THREE.Group {
    const g = new THREE.Group();
    const t = this.terrain;
    const at = (u: number) =>
      new THREE.Vector3(r.x0 + (r.x1 - r.x0) * u, railTop(r, u), r.z0 + (r.z1 - r.z0) * u);
    const knee = 2 / r.length;
    const box = r.kind === 'box';
    const w = box ? 0.6 : 0.09;
    const h = box ? 0.12 : 0.09;
    for (const [u0, u1] of [
      [0, knee],
      [knee, 1],
    ]) {
      const a = at(u0).setY(at(u0).y - h / 2);
      const b = at(u1).setY(at(u1).y - h / 2);
      g.add(beam(a, b, w, h, box ? MAT.boxTop : MAT.rail));
      if (box) {
        const side = beam(a.clone().setY(a.y - 0.2), b.clone().setY(b.y - 0.2), w + 0.02, 0.3, MAT.box);
        g.add(side);
      }
    }
    for (const u of [knee, 0.5, 0.97]) {
      const p = at(u);
      const ground = t.height(p.x, p.z);
      const hgt = Math.max(0.1, p.y - ground);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, hgt, 0.08), MAT.post);
      post.position.set(p.x, ground + hgt / 2, p.z);
      g.add(post);
    }
    return g;
  }

  private buildCliff(c: Cliff): THREE.Group {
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
    return g;
  }
}
