// Snow spray and landing puffs: one pooled Points object (one draw call).

import * as THREE from 'three';

const MAX = 1400;

export class SnowParticles {
  readonly points: THREE.Points;
  private pos = new Float32Array(MAX * 3);
  private vel = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 3).fill(1);
  private tint = new THREE.Color(1, 1, 1);
  private life = new Float32Array(MAX);
  private maxLife = new Float32Array(MAX);
  private next = 0;
  private emitAcc = 0;
  private geo: THREE.BufferGeometry;
  private colorDirty = false;

  /** Colour for the particles spawned next (white snow by default; carve-boost sparks). */
  setTint(hex = 0xffffff): void {
    this.tint.setHex(hex);
  }

  /** Tint all snow by the light of the time of day (white at noon, blue at night). */
  setLight(c: THREE.Color): void {
    (this.points.material as THREE.PointsMaterial).color.copy(c);
  }

  constructor() {
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.PointsMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: softDot(),
      alphaTest: 0.02,
      size: 0.2,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    // Park dead particles far away.
    for (let i = 0; i < MAX; i++) this.pos[i * 3 + 1] = -1e5;
  }

  private spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number) {
    const i = this.next;
    this.next = (this.next + 1) % MAX;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.col.set([this.tint.r, this.tint.g, this.tint.b], i * 3);
    this.colorDirty = true;
    this.life[i] = life;
    this.maxLife[i] = life;
  }

  /** Continuous carve spray at the board: rate scales with speed × edge. */
  spray(at: THREE.Vector3, vel: THREE.Vector3, side: THREE.Vector3, amount: number, rate: number, dt: number) {
    this.emitAcc += rate * amount * dt;
    while (this.emitAcc >= 1) {
      this.emitAcc -= 1;
      const r = () => Math.random() - 0.5;
      const out = 2 + Math.random() * 4 * amount;
      this.spawn(
        at.x + r() * 0.6,
        at.y + 0.1,
        at.z + r() * 0.6,
        vel.x * 0.35 + side.x * out + r() * 1.5,
        1.5 + Math.random() * 3 * amount,
        vel.z * 0.35 + side.z * out + r() * 1.5,
        0.5 + Math.random() * 0.5,
      );
    }
  }

  burst(at: THREE.Vector3, vel: THREE.Vector3, count: number, power = 1) {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const s = (1.5 + Math.random() * 4) * power;
      this.spawn(
        at.x,
        at.y + 0.2,
        at.z,
        vel.x * 0.3 + Math.cos(a) * s,
        1 + Math.random() * 4 * power,
        vel.z * 0.3 + Math.sin(a) * s,
        0.6 + Math.random() * 0.6,
      );
    }
  }

  /** Wingtip contrail: short-lived puffs that hang in the air behind you. */
  trail(at: THREE.Vector3, count: number) {
    for (let k = 0; k < count; k++) {
      const r = () => (Math.random() - 0.5) * 0.3;
      this.spawn(at.x + r(), at.y + r(), at.z + r(), r(), r() + 0.4, r(), 0.35 + Math.random() * 0.25);
    }
  }

  update(dt: number) {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const j = i * 3;
      if (this.life[i] <= 0) {
        this.pos[j + 1] = -1e5;
        continue;
      }
      this.vel[j + 1] -= 6 * dt;
      const drag = Math.exp(-2.2 * dt);
      this.vel[j] *= drag;
      this.vel[j + 2] *= drag;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
    }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    if (this.colorDirty) {
      (this.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
      this.colorDirty = false;
    }
  }
}

/** Soft round sprite generated in code. */
function softDot(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.7)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
