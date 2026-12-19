// Low-poly prop geometry built in code (merged, vertex-colored, one draw call per kind).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function colored(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

const lerpColor = (arr: Float32Array, i: number, a: THREE.Color, b: THREE.Color, k: number) => {
  arr[i] = a.r + (b.r - a.r) * k;
  arr[i + 1] = a.g + (b.g - a.g) * k;
  arr[i + 2] = a.b + (b.b - a.b) * k;
};

/** Snow-laden pine: trunk + three drooping tiers, green underneath and white on top. Origin at the base. */
export function createTreeGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const trunk = new THREE.CylinderGeometry(0.2, 0.32, 1.6, 5, 1, true);
  trunk.translate(0, 0.8, 0);
  parts.push(colored(trunk, 0x4f3524));
  const dark = new THREE.Color(0x163f35);
  const green = new THREE.Color(0x2a6b4f);
  const snow = new THREE.Color(0xf6f9ff);
  const tiers = [
    { r: 2.1, h: 2.9, y: 1.2 },
    { r: 1.6, h: 2.6, y: 2.9 },
    { r: 1.05, h: 2.4, y: 4.6 },
  ];
  tiers.forEach((t, i) => {
    // Two stacked rings: the lower skirt is green, the upper part carries the snow.
    const cone = new THREE.ConeGeometry(t.r, t.h, 6, 2, true).toNonIndexed();
    cone.deleteAttribute('uv');
    cone.rotateY(i * 0.9);
    const pos = cone.attributes.position;
    const col = new Float32Array(pos.count * 3);
    for (let v = 0; v < pos.count; v++) {
      const up = pos.getY(v) / t.h + 0.5; // 0 at the skirt, 1 at the tip
      if (up < 0.1) {
        // Skirt droops and flares a little, uneven like real branches.
        const wob = 0.86 + 0.28 * Math.abs(Math.sin(Math.atan2(pos.getZ(v), pos.getX(v)) * 3 + i * 1.7));
        pos.setXYZ(v, pos.getX(v) * wob, pos.getY(v) - 0.18, pos.getZ(v) * wob);
        lerpColor(col, v * 3, dark, green, 0.35);
      } else if (up < 0.9) {
        lerpColor(col, v * 3, green, snow, 0.78);
      } else {
        lerpColor(col, v * 3, green, snow, 1);
      }
    }
    cone.setAttribute('color', new THREE.BufferAttribute(col, 3));
    cone.translate(0, t.y + t.h / 2, 0);
    parts.push(cone);
  });
  const merged = mergeGeometries(parts);
  merged.computeVertexNormals();
  return merged;
}

/** A chunky boulder: uneven, darker underneath, snow resting on top. */
export function createRockGeometry(): THREE.BufferGeometry {
  const rock = new THREE.IcosahedronGeometry(1, 0);
  rock.deleteAttribute('uv');
  const pos = rock.attributes.position;
  const dark = new THREE.Color(0x4c4f5e);
  const light = new THREE.Color(0x868290);
  const snow = new THREE.Color(0xf4f8ff);
  const col = new Float32Array(pos.count * 3);
  const bump = (x: number, y: number, z: number) => Math.sin(x * 5.1 + y * 3.3) * Math.cos(z * 4.7 - y * 2.1);
  for (let v = 0; v < pos.count; v++) {
    const x = pos.getX(v);
    const y = pos.getY(v);
    const z = pos.getZ(v);
    const k = 1 + 0.3 * bump(x, y, z);
    pos.setXYZ(v, x * k, y * k * 0.85, z * k);
    if (y > 0.45) lerpColor(col, v * 3, light, snow, Math.min(1, (y - 0.45) * 4));
    else lerpColor(col, v * 3, dark, light, Math.max(0, y + 0.5));
  }
  rock.setAttribute('color', new THREE.BufferAttribute(col, 3));
  rock.translate(0, 0.35, 0);
  rock.computeVertexNormals();
  return rock;
}
