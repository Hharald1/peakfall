// Light snow drifting through the air around the camera: one Points draw call, animated
// in the vertex shader (flakes wrap around a box that follows the camera).

import * as THREE from 'three';

const COUNT = 420;
const BOX = 36; // m

export class Snowfall {
  readonly points: THREE.Points;
  private readonly uniforms = {
    time: { value: 0 },
    cam: { value: new THREE.Vector3() },
    tint: { value: new THREE.Color(1, 1, 1) },
    amount: { value: 1 },
    scale: { value: 400 },
  };

  constructor() {
    const pos = new Float32Array(COUNT * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = Math.random() * BOX;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float time; uniform vec3 cam; uniform float scale; uniform float amount;
        varying float vFade;
        void main() {
          float id = position.x * 7.31 + position.z * 3.17;
          vec3 p = position + vec3(1.6 * time + sin(time * 0.9 + id) * 0.6, -2.2 * time, 0.5 * time + cos(time * 0.7 + id) * 0.6);
          p = mod(p - cam, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)};
          vec4 mv = viewMatrix * vec4(p + cam, 1.0);
          float d = -mv.z;
          vFade = smoothstep(${(BOX / 2).toFixed(1)}, ${(BOX / 4).toFixed(1)}, length(p)) * smoothstep(0.6, 2.5, d);
          // Fewer flakes when the amount is turned down.
          vFade *= step(fract(id * 0.618), amount);
          gl_PointSize = clamp(scale * 0.028 / max(d, 0.1), 1.0, scale * 0.012);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 tint;
        varying float vFade;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.2, r) * vFade * 0.8;
          if (a < 0.01) discard;
          gl_FragColor = vec4(tint, a);
        }`,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
  }

  /** `viewHeight` in pixels (drawing buffer) keeps flakes the same size on every screen. */
  update(time: number, camera: THREE.Vector3, tint: THREE.Color, amount: number, viewHeight: number): void {
    this.points.visible = amount > 0.01;
    this.uniforms.time.value = time % 3600;
    this.uniforms.cam.value.copy(camera);
    this.uniforms.tint.value.copy(tint);
    this.uniforms.amount.value = Math.min(1, amount);
    this.uniforms.scale.value = viewHeight;
  }
}
