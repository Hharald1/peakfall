// Sky dome with a sun, stars and layered mountain silhouettes, matching fog, and a
// sun + hemisphere light whose shadow follows the player. Colours follow the time of
// day (see atmosphere.ts), which slowly moves on during a run.

import * as THREE from 'three';
import { tuning } from '../config/tuning';
import { createAtmosphere, sampleAtmosphere } from './atmosphere';

export class Sky {
  readonly dome: THREE.Mesh;
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly atmosphere = createAtmosphere();
  private readonly fog: THREE.Fog;
  private readonly background: THREE.Color;
  private readonly sunDir = new THREE.Vector3();
  private readonly uniforms: Record<string, THREE.IUniform>;
  private lastT = -1;

  constructor(scene: THREE.Scene, viewDistance: number) {
    this.background = new THREE.Color();
    scene.background = this.background;
    this.fog = new THREE.Fog(0xffffff, 70, viewDistance * 0.95);
    scene.fog = this.fog;

    const at = this.atmosphere;
    this.uniforms = {
      top: { value: at.top },
      horizon: { value: at.horizon },
      haze: { value: at.haze },
      sunColor: { value: at.sun },
      sunDir: { value: this.sunDir },
      stars: { value: 0 },
      glow: { value: 1 },
      night: { value: 0 },
    };
    const geo = new THREE.SphereGeometry(900, 32, 20);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform vec3 top; uniform vec3 horizon; uniform vec3 haze; uniform vec3 sunColor;
        uniform vec3 sunDir; uniform float stars; uniform float glow; uniform float night;
        varying vec3 vDir;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        // Ridge line height for a direction around the horizon (seamless all the way round).
        float ridge(vec2 around, float freq, float seed) {
          vec2 p = around * freq + seed;
          float n = 1.0 - abs(noise(p) * 2.0 - 1.0);          // sharp peaks
          n = n * 0.6 + noise(p * 2.7 + 9.1) * 0.28 + noise(p * 7.3 + 3.3) * 0.12;
          return n;
        }

        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          // Sky gradient.
          vec3 c = mix(horizon, top, pow(clamp(h * 1.5 + 0.12, 0.0, 1.0), 0.65));
          // Sun or moon: a disc and a wide glow.
          float s = max(dot(d, sunDir), 0.0);
          c += sunColor * glow * (0.22 * pow(s, 8.0) + 0.45 * pow(s, 48.0));
          float disc = smoothstep(0.9988, 0.9993, s);
          c = mix(c, mix(vec3(1.0, 0.97, 0.9), vec3(0.93, 0.96, 1.0), night), disc);
          // Stars.
          if (stars > 0.01 && h > -0.05) {
            vec2 sp = d.xz / (abs(d.y) + 0.6) * 90.0;
            vec2 cell = floor(sp);
            float r = hash(cell);
            vec2 o = fract(sp) - 0.5 - (vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5) * 0.7;
            float star = step(0.93, r) * smoothstep(0.09, 0.0, length(o)) * (0.5 + 0.5 * hash(cell + 1.3));
            c += vec3(star) * stars * smoothstep(-0.05, 0.25, h) * (1.0 - disc);
          }
          // Mountain ranges, far to near: each one a little darker and lower.
          vec2 around = normalize(d.xz + vec2(1e-5));
          float e = h / max(length(d.xz), 1e-3);
          vec3 shade = mix(top, vec3(0.08, 0.1, 0.22), 0.45);
          for (int i = 0; i < 3; i++) {
            float fi = float(i);
            float line = 0.11 - 0.1 * fi + (0.11 + 0.03 * fi) * (ridge(around, 2.3 + 1.9 * fi, 11.0 * fi + 2.0) - 0.45);
            float m = smoothstep(line + 0.004, line - 0.004, e);
            vec3 col = mix(horizon, shade, 0.2 + 0.24 * fi);
            // Lit snow on the upper faces, mist at the foot.
            col = mix(col, mix(horizon, vec3(1.0), 0.6), (0.3 - 0.07 * fi) * smoothstep(line - 0.07, line, e) * (1.0 - 0.75 * night));
            col = mix(col, haze, smoothstep(line - 0.03, line - 0.2, e) * 0.75);
            col += sunColor * glow * 0.1 * pow(s, 8.0);
            c = mix(c, col, m);
          }
          // Valley mist: everything well below the horizon is the fog colour.
          c = mix(c, haze, smoothstep(-0.12, -0.34, e));
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.dome = new THREE.Mesh(geo, mat);
    this.dome.renderOrder = -1;
    this.dome.frustumCulled = false;
    scene.add(this.dome);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xffffff, 2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const cam = this.sun.shadow.camera;
    cam.left = -34;
    cam.right = 34;
    cam.top = 34;
    cam.bottom = -34;
    cam.near = 1;
    cam.far = 220;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.05;
    scene.add(this.sun);
    scene.add(this.sun.target);
    this.setTime(tuning.sky.startTime);
  }

  /** Time of day for a run that has lasted `seconds`. */
  static timeOfDay(seconds: number): number {
    const s = tuning.sky;
    return s.startTime + (s.dayLength > 0 ? seconds / s.dayLength : 0);
  }

  setTime(t: number): void {
    if (Math.abs(t - this.lastT) < 1e-4) return;
    this.lastT = t;
    const at = sampleAtmosphere(t, this.atmosphere);
    this.sunDir.set(at.sunDir.x, at.sunDir.y, at.sunDir.z);
    this.uniforms.stars.value = at.stars;
    this.uniforms.glow.value = at.glow;
    this.uniforms.night.value = at.night;
    this.fog.color.copy(at.haze);
    this.background.copy(at.haze);
    this.sun.color.copy(at.sun);
    this.sun.intensity = at.sunPower;
    this.hemi.color.copy(at.hemiSky);
    this.hemi.groundColor.copy(at.hemiGround);
    this.hemi.intensity = at.hemiPower;
  }

  /** Keep the dome on the camera and the tight shadow frustum on the player. */
  update(camera: THREE.Camera, focus: THREE.Vector3, timeOfDay = this.lastT): void {
    this.setTime(timeOfDay);
    this.dome.position.copy(camera.position);
    this.sun.target.position.copy(focus);
    this.sun.position.copy(focus).addScaledVector(this.sunDir, 95);
  }
}
