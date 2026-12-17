// Terrain tile streaming: builds meshes ahead of the rider, disposes behind,
// and keeps the instanced trees/rocks and their colliders in sync.

import * as THREE from 'three';
import { tuning, type Surface } from '../config/tuning';
import { valueNoise } from '../core/rng';
import type { TerrainSampler } from './terrain';
import { ColliderHash, generateTileProps, type Prop } from './props';
import { createRockGeometry, createTreeGeometry } from './propMeshes';

interface Tile {
  key: string;
  mesh: THREE.Mesh;
  props: Prop[];
}

const SURFACE_COLORS: Record<Surface, THREE.Color> = {
  groomed: new THREE.Color(0xeef3fb),
  powder: new THREE.Color(0xffffff),
  ice: new THREE.Color(0xb6daf0),
  rock: new THREE.Color(0x6b6f7a),
};

const MAX_TREES = 4000;
const MAX_ROCKS = 1200;

export class TerrainStreamer {
  readonly colliders = new ColliderHash();
  readonly group = new THREE.Group();
  private tiles = new Map<string, Tile>();
  private material: THREE.MeshLambertMaterial;
  private trees: THREE.InstancedMesh;
  private rocks: THREE.InstancedMesh;
  private propsDirty = false;
  private tmpColor = new THREE.Color();

  constructor(
    private readonly terrain: TerrainSampler,
    private readonly seed: number,
  ) {
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const propMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.trees = new THREE.InstancedMesh(createTreeGeometry(), propMat, MAX_TREES);
    this.rocks = new THREE.InstancedMesh(createRockGeometry(), propMat, MAX_ROCKS);
    for (const m of [this.trees, this.rocks]) {
      m.count = 0;
      m.castShadow = true;
      m.frustumCulled = false; // instances span the whole course
      this.group.add(m);
    }
  }

  get tileCount(): number {
    return this.tiles.size;
  }

  /** Wanted tile keys around a point: wide around the course line, far ahead downhill. */
  private wanted(px: number, pz: number): Map<string, [number, number]> {
    const size = tuning.world.chunkSize;
    const out = new Map<string, [number, number]>();
    const behind = size * 1.5;
    const ahead = tuning.world.viewDistance;
    const sideReach = 150;
    for (let z = pz + behind; z > pz - ahead; z -= size) {
      const iz = Math.floor(z / size);
      const zc = (iz + 0.5) * size;
      const s0 = this.terrain.spineX(iz * size);
      const s1 = this.terrain.spineX((iz + 1) * size);
      const minX = Math.min(s0, s1, px) - sideReach;
      const maxX = Math.max(s0, s1, px) + sideReach;
      for (let ix = Math.floor(minX / size); ix <= Math.floor(maxX / size); ix++) {
        // Cheap distance culling: skip far side tiles that are behind.
        if (zc > pz + behind) continue;
        out.set(`${ix},${iz}`, [ix, iz]);
      }
    }
    return out;
  }

  /** Stream tiles. maxBuilds limits work per frame (pass Infinity at start). */
  update(px: number, pz: number, maxBuilds = 2): void {
    const wanted = this.wanted(px, pz);
    for (const [key, tile] of this.tiles) {
      if (!wanted.has(key)) {
        this.group.remove(tile.mesh);
        tile.mesh.geometry.dispose();
        for (const p of tile.props) this.colliders.remove(p);
        this.tiles.delete(key);
        this.propsDirty = true;
      }
    }
    // Build nearest tiles first.
    const missing = [...wanted].filter(([key]) => !this.tiles.has(key));
    const size = tuning.world.chunkSize;
    missing.sort((a, b) => {
      const da = Math.hypot((a[1][0] + 0.5) * size - px, (a[1][1] + 0.5) * size - pz);
      const db = Math.hypot((b[1][0] + 0.5) * size - px, (b[1][1] + 0.5) * size - pz);
      return da - db;
    });
    let built = 0;
    for (const [key, [ix, iz]] of missing) {
      if (built >= maxBuilds) break;
      this.buildTile(key, ix, iz);
      built++;
    }
    if (this.propsDirty) this.rebuildInstances();
  }

  private buildTile(key: string, ix: number, iz: number): void {
    const size = tuning.world.chunkSize;
    const seg = tuning.world.chunkSegments;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const x0 = (ix + 0.5) * size;
    const z0 = (iz + 0.5) * size;
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + x0;
      const z = pos.getZ(i) + z0;
      pos.setXYZ(i, x, this.terrain.height(x, z), z);
      const c = this.tmpColor.copy(SURFACE_COLORS[this.terrain.surface(x, z)]);
      const shade = 1 + 0.035 * valueNoise(x / 7, z / 7, this.seed + 1);
      c.multiplyScalar(shade);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    const props = generateTileProps(ix, iz, this.terrain, this.seed);
    for (const p of props) if (p.radius > 0) this.colliders.add(p);
    this.tiles.set(key, { key, mesh, props });
    this.propsDirty = true;
  }

  private rebuildInstances(): void {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    let nt = 0;
    let nr = 0;
    for (const tile of this.tiles.values()) {
      for (const prop of tile.props) {
        q.setFromAxisAngle(up, prop.rot);
        p.set(prop.x, prop.y - 0.2, prop.z);
        if (prop.kind === 'tree' && nt < MAX_TREES) {
          s.setScalar(prop.scale);
          this.trees.setMatrixAt(nt++, m.compose(p, q, s));
        } else if (prop.kind === 'rock' && nr < MAX_ROCKS) {
          s.set(prop.scale * 1.3, prop.scale * 0.9, prop.scale * 1.1);
          this.rocks.setMatrixAt(nr++, m.compose(p, q, s));
        }
      }
    }
    this.trees.count = nt;
    this.rocks.count = nr;
    this.trees.instanceMatrix.needsUpdate = true;
    this.rocks.instanceMatrix.needsUpdate = true;
    this.propsDirty = false;
  }
}
