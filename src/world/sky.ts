// Gradient sky dome, matching fog, sun + hemisphere light with a shadow that follows the player.

import * as THREE from 'three';

export const SKY = {
  top: new THREE.Color(0x3d7fd6),
  horizon: new THREE.Color(0xf3d9c4), // morning peach
  ground: new THREE.Color(0xdfe8f5),
};

export class Sky {
  readonly dome: THREE.Mesh;
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  private readonly sunOffset = new THREE.Vector3(-40, 70, 30);

  constructor(scene: THREE.Scene, viewDistance: number) {
    scene.background = SKY.horizon.clone();
    scene.fog = new THREE.Fog(SKY.horizon.clone(), 90, viewDistance * 0.95);

    const geo = new THREE.SphereGeometry(900, 24, 12);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: SKY.top },
        horizon: { value: SKY.horizon },
        ground: { value: SKY.ground },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 top; uniform vec3 horizon; uniform vec3 ground;
        varying vec3 vDir;
        void main() {
          float h = vDir.y;
          vec3 c = h > 0.0 ? mix(horizon, top, pow(min(h * 1.6, 1.0), 0.7)) : mix(horizon, ground, min(-h * 4.0, 1.0));
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.dome = new THREE.Mesh(geo, mat);
    this.dome.renderOrder = -1;
    this.dome.frustumCulled = false;
    scene.add(this.dome);

    this.hemi = new THREE.HemisphereLight(0xcfe3ff, 0x8a9bb8, 1.25);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff0dc, 2.1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const cam = this.sun.shadow.camera;
    cam.left = -32;
    cam.right = 32;
    cam.top = 32;
    cam.bottom = -32;
    cam.near = 1;
    cam.far = 200;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun);
    scene.add(this.sun.target);
  }

  /** Keep the dome on the camera and the tight shadow frustum on the player. */
  update(camera: THREE.Camera, focus: THREE.Vector3): void {
    this.dome.position.copy(camera.position);
    this.sun.target.position.copy(focus);
    this.sun.position.copy(focus).add(this.sunOffset);
  }
}
