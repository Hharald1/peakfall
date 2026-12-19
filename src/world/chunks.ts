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

const SNOW_COLORS: Record<Exclude<Surface, 'rock'>, THREE.Color> = {
  groomed: new THREE.Color(0xf1f5fc),
  powder: new THREE.Color(0xffffff),
  ice: new THREE.Color(0xb4dcf4),
};
const HOLLOW = new THREE.Color(0xb9cdf0); // blue shade in dips
const ROCK_DARK = new THREE.Color(0x4f5263);
const ROCK_LIGHT = new THREE.Color(0x8d8794);
const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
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
  private tmpRock = new THREE.Color();

  constructor(
    private readonly terrain: TerrainSampler,
    private readonly seed: number,
  ) {
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true });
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
    const cell = size / seg;
    const t = this.terrain;
    // Heights on the tile grid plus one ring around it, so slopes and hollows are
    // measured the same way on both sides of a tile edge (no seams in the shading).
    const n = seg + 3;
    const hs = new Float32Array(n * n);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) hs[j * n + i] = t.height((ix * seg + i - 1) * cell, (iz * seg + j - 1) * cell);
    }
    const count = (seg + 1) * (seg + 1);
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const c = this.tmpColor;
    for (let j = 0; j <= seg; j++) {
      for (let i = 0; i <= seg; i++) {
        const g = (j + 1) * n + i + 1;
        const x = (ix * seg + i) * cell;
        const z = (iz * seg + j) * cell;
        const h = hs[g];
        const k = (j * (seg + 1) + i) * 3;
        positions[k] = x;
        positions[k + 1] = h;
        positions[k + 2] = z;
        const nx = -(hs[g + 1] - hs[g - 1]) / (2 * cell);
        const nz = -(hs[g + n] - hs[g - n]) / (2 * cell);
        const len = Math.hypot(nx, 1, nz);
        normals[k] = nx / len;
        normals[k + 1] = 1 / len;
        normals[k + 2] = nz / len;
        // Snow by kind, with soft blue hollows and bright crests (cheap ambient shading).
        const kind = t.snowType ? t.snowType(x, z) : 'groomed';
        c.copy(SNOW_COLORS[kind]);
        const hollow = (hs[g + 1] + hs[g - 1] + hs[g + n] + hs[g - n]) / 4 - h; // > 0 in a dip
        const shade = Math.max(-1, Math.min(1, hollow * 2.2));
        if (shade > 0) c.lerp(HOLLOW, shade * 0.45);
        else c.multiplyScalar(1 - shade * 0.04);
        c.multiplyScalar(1 + 0.03 * valueNoise(x / 9, z / 9, this.seed + 1));
        // Steep ground is bare rock: layered bands, a little snow caught on the ledges.
        const rock = smooth(0.76, 0.62, 1 / len);
        if (rock > 0) {
          const band = 0.5 + 0.5 * Math.sin(h * 0.55 + 2.5 * valueNoise(x / 23, z / 23, this.seed + 2));
          const r = this.tmpRock.copy(ROCK_DARK).lerp(ROCK_LIGHT, band * 0.75 + 0.25 * valueNoise(x / 5, z / 5, this.seed + 4));
          const dusting = Math.max(0, valueNoise(x / 6, h / 3, this.seed + 6)) * 0.35;
          r.lerp(SNOW_COLORS.groomed, dusting);
          c.lerp(r, rock);
        }
        colors[k] = c.r;
        colors[k + 1] = c.g;
        colors[k + 2] = c.b;
      }
    }
    // Same triangle split as meshHeight() in terrain.ts.
    const index = new Uint16Array(seg * seg * 6);
    let q = 0;
    for (let j = 0; j < seg; j++) {
      for (let i = 0; i < seg; i++) {
        const a = j * (seg + 1) + i;
        const b = a + seg + 1;
        index[q++] = a;
        index[q++] = b;
        index[q++] = a + 1;
        index[q++] = b;
        index[q++] = b + 1;
        index[q++] = a + 1;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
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
          // Every tree a little different: slim or stout, deep green or frosted.
          const v = (prop.rot * 7.3) % 1;
          s.set(prop.scale * (0.85 + 0.3 * v), prop.scale * (1.15 - 0.3 * v), prop.scale * (0.85 + 0.3 * v));
          this.trees.setColorAt(nt, this.tmpColor.setRGB(0.82 + 0.18 * v, 0.9 + 0.1 * ((v * 3) % 1), 0.86 + 0.14 * v));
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
    if (this.trees.instanceColor) this.trees.instanceColor.needsUpdate = true;
    this.rocks.instanceMatrix.needsUpdate = true;
    this.propsDirty = false;
  }
}
