// Small things that give the rider life: two scarf tails that stream behind him in the
// wind, and a pompom that wobbles. Driven only by how his neck and head actually move
// through the world – the skeleton and the pose logic are untouched.

import * as THREE from 'three';
import { selfLit, SWATCH } from './riderParts';
import { POM_REST, SCARF_ROOT, type RiderBody } from './riderBody';

const SEGMENTS = 6; // per scarf tail
const GRAVITY = 5; // m/s² – cloth is light
const DRAG = 8; // 1/s: how hard still air holds the cloth back
const FLUTTER = 3.2; // sideways flapping per m/s of speed
const TELEPORT = 2.5; // m in one frame: a respawn, not a movement…
const TOO_FAST = 120; // …unless the frame was long: then anything under this speed (m/s) is movement
const POM = {
  frequency: 30, // rad/s spring
  damping: 0.35,
  weight: 0.35, // how much of a sudden change in the head's speed it feels
  maxKick: 1.5, // m/s
  wind: 1.6, // lean back per m/s of speed (× 1/frequency²)
  reach: 0.05, // m it may move from its place
};

interface Tail {
  root: THREE.Vector3; // torso space
  seg: number; // segment length (m)
  phase: number;
  p: THREE.Vector3[]; // world space
  prev: THREE.Vector3[];
  side: THREE.Vector3[]; // world space: the way the cloth's width points
  last: THREE.Vector3; // root position last frame
}

// Bands along a tail, root to tip.
const BANDS = [SWATCH.orange, SWATCH.orange, SWATCH.orange, SWATCH.orange, SWATCH.cream, SWATCH.coral];

export class RiderExtras {
  private readonly tails: Tail[];
  private readonly scarf: THREE.Mesh;
  private readonly positions: THREE.BufferAttribute;
  private readonly normals: THREE.BufferAttribute;
  private readonly pomOff = new THREE.Vector3(); // world axes
  private readonly headVel = new THREE.Vector3();
  private readonly pomVel = new THREE.Vector3();
  private readonly pomLast = new THREE.Vector3();
  private primed = false;
  private pomFresh = true;
  // scratch
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly c = new THREE.Vector3();
  private readonly rest = new THREE.Vector3();
  private readonly wind = new THREE.Vector3();
  private readonly n1 = new THREE.Vector3();
  private readonly n2 = new THREE.Vector3();
  private readonly chest = new THREE.Vector3();
  private readonly skull = new THREE.Vector3();
  private readonly hood = new THREE.Vector3();
  private readonly lateral = new THREE.Vector3();
  private readonly inv = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();

  constructor(
    private readonly object: THREE.Object3D, // the rider's root (placed in the world by the animator)
    private readonly body: RiderBody,
  ) {
    const tail = (z: number, length: number, phase: number): Tail => ({
      root: SCARF_ROOT.clone().setZ(z),
      seg: length / SEGMENTS,
      phase,
      p: Array.from({ length: SEGMENTS + 1 }, () => new THREE.Vector3()),
      prev: Array.from({ length: SEGMENTS + 1 }, () => new THREE.Vector3()),
      side: Array.from({ length: SEGMENTS + 1 }, () => new THREE.Vector3(0, 1, 0)),
      last: new THREE.Vector3(),
    });
    this.tails = [tail(-0.03, 0.56, 0), tail(0.035, 0.42, 2.1)];

    // One mesh for both tails: a quad per segment, coloured in bands.
    const quads = this.tails.length * SEGMENTS;
    const geo = new THREE.BufferGeometry();
    this.positions = new THREE.BufferAttribute(new Float32Array(quads * 4 * 3), 3);
    this.normals = new THREE.BufferAttribute(new Float32Array(quads * 4 * 3), 3);
    this.positions.setUsage(THREE.DynamicDrawUsage);
    this.normals.setUsage(THREE.DynamicDrawUsage);
    const colors = new Float32Array(quads * 4 * 3);
    const index: number[] = [];
    const col = new THREE.Color();
    for (let k = 0; k < quads; k++) {
      col.setHex(BANDS[k % SEGMENTS]);
      for (let v = 0; v < 4; v++) colors.set([col.r, col.g, col.b], (k * 4 + v) * 3);
      index.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4 + 2, k * 4 + 1, k * 4 + 3);
    }
    geo.setAttribute('position', this.positions);
    geo.setAttribute('normal', this.normals);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(index);
    this.scarf = new THREE.Mesh(geo, selfLit(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    this.scarf.name = 'scarf';
    this.scarf.castShadow = true;
    this.scarf.frustumCulled = false; // its vertices move every frame
    object.add(this.scarf);
  }

  /** Call after the body is posed. `dt` is the time since the last pose. */
  update(dt: number, time: number): void {
    const { torso, head, pom } = this.body;
    this.object.updateMatrixWorld(true);
    const h = Math.min(Math.max(dt, 0), 1 / 30);
    this.chest.set(0, 0.26, 0).applyMatrix4(torso.matrixWorld);
    this.skull.set(0.012, 0.17, 0).applyMatrix4(head.matrixWorld);
    this.hood.set(-0.13, 0.5, 0).applyMatrix4(torso.matrixWorld);
    this.lateral.set(0, 0, 1).transformDirection(torso.matrixWorld);
    this.rest.set(-1, -0.35, 0).transformDirection(torso.matrixWorld);

    let reset = !this.primed;
    for (const t of this.tails) {
      const root = this.a.copy(t.root).applyMatrix4(torso.matrixWorld);
      if (root.distanceTo(t.last) > Math.max(TELEPORT, TOO_FAST * dt)) reset = true;
    }
    if (reset) this.pomVel.set(0, 0, 0);

    for (const t of this.tails) {
      const root = this.a.copy(t.root).applyMatrix4(torso.matrixWorld);
      if (reset) {
        for (let i = 0; i <= SEGMENTS; i++) {
          t.p[i].copy(root).addScaledVector(this.rest, t.seg * i);
          t.prev[i].copy(t.p[i]);
        }
      } else if (h > 0) {
        this.simulate(t, root, h, time);
      }
      t.last.copy(root);
    }
    this.buildScarf();

    // Pompom: a ball on a soft spring, simulated as an offset from its place on the beanie
    // (world axes). It leans back in the wind and bobs after pops and landings.
    const restW = this.a.copy(POM_REST).applyMatrix4(head.matrixWorld);
    const off = this.pomOff;
    if (reset) {
      off.set(0, 0, 0);
      this.pomFresh = true;
    } else if (h > 0) {
      const headVel = this.b.subVectors(restW, this.pomLast).divideScalar(Math.max(dt, h));
      if (!this.pomFresh) {
        // When the head changes speed the pompom is left behind a little (it has weight).
        const kick = this.c.subVectors(this.headVel, headVel).multiplyScalar(POM.weight);
        this.pomVel.add(kick.clampLength(0, POM.maxKick));
      }
      this.pomFresh = false;
      this.headVel.copy(headVel);
      const steps = Math.max(1, Math.ceil(h * 240));
      const hs = h / steps;
      const W = POM.frequency;
      for (let s = 0; s < steps; s++) {
        this.pomVel.addScaledVector(off, -W * W * hs).addScaledVector(this.pomVel, -2 * POM.damping * W * hs);
        this.pomVel.addScaledVector(headVel, -POM.wind * hs);
        off.addScaledVector(this.pomVel, hs);
      }
    }
    this.pomLast.copy(restW);
    // Softly limited so the pompom never leaves the beanie; into head space.
    const len = off.length();
    if (len > POM.reach * 3) off.multiplyScalar((POM.reach * 3) / len); // after a long hitch
    const shown = this.b.copy(off);
    if (len > 1e-6) shown.multiplyScalar((POM.reach * Math.tanh(len / POM.reach)) / len);
    head.getWorldQuaternion(this.q).invert();
    pom.position.copy(shown.applyQuaternion(this.q));
    this.primed = true;
  }

  private simulate(t: Tail, root: THREE.Vector3, h: number, time: number): void {
    const steps = Math.max(1, Math.ceil(h * 120));
    const hs = h / steps;
    // The air stands still, so the wind he feels is his own speed.
    this.wind.subVectors(t.last, root).divideScalar(h);
    const speed = Math.min(this.wind.length(), 45);
    // Two directions across the wind for the flapping.
    if (speed > 0.5) {
      this.n1.set(0, 1, 0).cross(this.wind);
      if (this.n1.lengthSq() < 1e-4) this.n1.set(1, 0, 0);
      this.n1.normalize();
      this.n2.crossVectors(this.wind, this.n1).normalize();
    }
    for (let s = 1; s <= steps; s++) {
      t.p[0].lerpVectors(t.last, root, s / steps);
      for (let i = 1; i <= SEGMENTS; i++) {
        const p = t.p[i];
        const v = this.b.subVectors(p, t.prev[i]);
        t.prev[i].copy(p);
        p.addScaledVector(v, 1 - DRAG * hs);
        p.y -= GRAVITY * hs * hs;
        if (speed > 0.5) {
          const along = i / SEGMENTS;
          const amp = FLUTTER * Math.min(speed, 18) * along * hs * hs;
          const ph = time * 34 - i * 1.15 + t.phase;
          p.addScaledVector(this.n1, amp * Math.sin(ph)).addScaledVector(this.n2, amp * 0.6 * Math.sin(ph * 1.31 + 1.7));
        }
      }
      // The first segment leaves the neck pointing back, so the scarf never folds into the collar.
      this.c.copy(t.p[0]).addScaledVector(this.rest, t.seg);
      t.p[1].lerp(this.c, 0.4);
      for (let i = 1; i <= SEGMENTS; i++) {
        // Keep clear of the back and the head.
        this.pushOut(t.p[i], this.chest, 0.27);
        this.pushOut(t.p[i], this.hood, 0.2);
        this.pushOut(t.p[i], this.skull, 0.19);
        // A little stiffness: no sharp folds.
        if (i < SEGMENTS) t.p[i].lerp(this.b.addVectors(t.p[i - 1], t.p[i + 1]).multiplyScalar(0.5), 0.2);
        // Segments keep their length (each follows the one before it).
        const d = this.b.subVectors(t.p[i], t.p[i - 1]);
        const len = d.length();
        if (len > 1e-6) t.p[i].copy(t.p[i - 1]).addScaledVector(d, t.seg / len);
      }
    }
  }

  private pushOut(p: THREE.Vector3, centre: THREE.Vector3, r: number): void {
    const d = this.c.subVectors(p, centre);
    const len = d.length();
    if (len < r && len > 1e-6) p.copy(centre).addScaledVector(d, r / len);
  }

  /**
   * Rebuild the ribbon from the tails. The scarf mesh keeps the world's axes and only
   * follows the rider's position, so its vertices are world positions minus that.
   */
  private buildScarf(): void {
    const origin = this.object.getWorldPosition(this.inv);
    this.scarf.quaternion.copy(this.object.quaternion).invert();
    const pos = this.positions;
    const nor = this.normals;
    let k = 0;
    for (const t of this.tails) {
      // Width direction per point: upright while the cloth streams, across his back while it
      // hangs straight down – blended, and eased so it never flips.
      for (let i = 0; i <= SEGMENTS; i++) {
        const tan = this.a.subVectors(t.p[Math.min(SEGMENTS, i + 1)], t.p[Math.max(0, i - 1)]).normalize();
        const up = this.b.set(0, 1, 0).addScaledVector(tan, -tan.y);
        const across = this.c.copy(this.lateral).addScaledVector(tan, -this.lateral.dot(tan));
        const w = Math.min(1, Math.max(0, (up.length() - 0.25) / 0.4));
        up.multiplyScalar(w).addScaledVector(across, 1 - w);
        const s = t.side[i];
        s.addScaledVector(tan, -s.dot(tan));
        if (up.lengthSq() > 1e-4) s.lerp(up.normalize(), 0.25);
        if (s.lengthSq() < 1e-6) s.set(tan.z, 0, -tan.x);
        s.normalize();
      }
      for (let i = 0; i < SEGMENTS; i++) {
        const n = this.c.subVectors(t.p[i + 1], t.p[i]).cross(t.side[i]).normalize();
        for (const j of [i, i + 1]) {
          const half = 0.045 + 0.02 * (j / SEGMENTS);
          for (const sign of [1, -1]) {
            this.a.copy(t.p[j]).addScaledVector(t.side[j], sign * half).sub(origin);
            pos.setXYZ(k, this.a.x, this.a.y, this.a.z);
            nor.setXYZ(k, n.x, n.y, n.z);
            k++;
          }
        }
      }
    }
    pos.needsUpdate = true;
    nor.needsUpdate = true;
  }
}
