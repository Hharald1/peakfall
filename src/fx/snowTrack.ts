// The line the board leaves in the snow: a ribbon of quads laid on the terrain mesh
// behind the rider, fading out with age. One draw call.

import * as THREE from 'three';
import { tuning } from '../config/tuning';
import { meshHeight, type TerrainSampler } from '../world/terrain';

const QUADS = 220;
const LIFT = 0.04; // m above the snow so it never z-fights

export class SnowTrack {
  readonly mesh: THREE.Mesh;
  private readonly pos = new Float32Array(QUADS * 4 * 3);
  private readonly col = new Float32Array(QUADS * 4 * 4);
  private readonly strength = new Float32Array(QUADS); // 0 = unused quad
  private readonly geo = new THREE.BufferGeometry();
  private head = 0;
  private drawing = false;
  private readonly last = new THREE.Vector3();
  private readonly lastL = new THREE.Vector3();
  private readonly lastR = new THREE.Vector3();
  private readonly l = new THREE.Vector3();
  private readonly r = new THREE.Vector3();

  constructor(private terrain: TerrainSampler) {
    const index = new Uint16Array(QUADS * 6);
    const normal = new Float32Array(QUADS * 4 * 3);
    for (let q = 0; q < QUADS; q++) {
      index.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4 + 1, q * 4 + 3, q * 4 + 2], q * 6);
      for (let v = 0; v < 4; v++) normal[(q * 4 + v) * 3 + 1] = 1;
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    this.geo.setIndex(new THREE.BufferAttribute(index, 1));
    const mat = new THREE.MeshLambertMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  setTerrain(terrain: TerrainSampler): void {
    this.terrain = terrain;
    this.clear();
  }

  clear(): void {
    this.strength.fill(0);
    this.col.fill(0);
    this.drawing = false;
    (this.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }

  /** Lift the board off the snow: the line stops here. */
  stop(): void {
    this.drawing = false;
  }

  /**
   * The board is on the snow at `at`, moving along (dirX, dirZ) (any length).
   * `width` in metres, `depth` 0..1 how dark the groove is.
   */
  add(at: THREE.Vector3, dirX: number, dirZ: number, width: number, depth: number): void {
    const length = tuning.fx.trackLength;
    if (length <= 0) return;
    const step = length / QUADS;
    const len = Math.hypot(dirX, dirZ);
    if (len < 0.5) return;
    const sx = (-dirZ / len) * width * 0.5;
    const sz = (dirX / len) * width * 0.5;
    const place = (out: THREE.Vector3, x: number, z: number) => out.set(x, meshHeight(this.terrain, x, z) + LIFT, z);
    if (!this.drawing) {
      this.drawing = true;
      this.last.copy(at);
      place(this.lastL, at.x - sx, at.z - sz);
      place(this.lastR, at.x + sx, at.z + sz);
      return;
    }
    const moved = Math.hypot(at.x - this.last.x, at.z - this.last.z);
    if (moved < step) return;
    if (moved > step * 8) {
      // A jump in position (respawn): start a new line.
      this.drawing = false;
      return this.add(at, dirX, dirZ, width, depth);
    }
    place(this.l, at.x - sx, at.z - sz);
    place(this.r, at.x + sx, at.z + sz);
    const q = this.head;
    this.head = (this.head + 1) % QUADS;
    const p = this.pos;
    const k = q * 12;
    p.set([this.lastL.x, this.lastL.y, this.lastL.z, this.lastR.x, this.lastR.y, this.lastR.z, this.l.x, this.l.y, this.l.z, this.r.x, this.r.y, this.r.z], k);
    this.strength[q] = depth;
    this.last.copy(at);
    this.lastL.copy(this.l);
    this.lastR.copy(this.r);
    // Older = fainter. (Shadow-blue snow; the light does the rest.)
    for (let i = 0; i < QUADS; i++) {
      const age = (this.head - 1 - i + QUADS) % QUADS; // 0 = newest
      const s = this.strength[i];
      const fadeNew = 1 - age / QUADS;
      const fadeOld = 1 - (age + 1) / QUADS;
      for (let v = 0; v < 4; v++) {
        const c = (i * 4 + v) * 4;
        this.col[c] = 0.5;
        this.col[c + 1] = 0.6;
        this.col[c + 2] = 0.82;
        this.col[c + 3] = s * (v < 2 ? fadeOld : fadeNew);
      }
    }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }
}
