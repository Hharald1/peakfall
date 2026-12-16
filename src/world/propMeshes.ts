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

/** Pine: trunk + three cone tiers with snowy tips. Origin at the base. */
export function createTreeGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const trunk = new THREE.CylinderGeometry(0.22, 0.3, 1.4, 5, 1, true);
  trunk.translate(0, 0.7, 0);
  parts.push(colored(trunk, 0x5a3b26));
  const tiers = [
    { r: 2.0, h: 2.8, y: 2.4 },
    { r: 1.55, h: 2.4, y: 3.9 },
    { r: 1.05, h: 2.0, y: 5.3 },
  ];
  tiers.forEach((t, i) => {
    const cone = new THREE.ConeGeometry(t.r, t.h, 6, 1, true);
    cone.translate(0, t.y, 0);
    parts.push(colored(cone, 0x1f5a45));
    if (i === 0) return; // snow only on the upper tiers (fewer triangles)
    const cap = new THREE.ConeGeometry(t.r * 0.42, t.h * 0.32, 6, 1, true);
    cap.translate(0, t.y + t.h * 0.36, 0);
    parts.push(colored(cap, 0xf4f8ff));
  });
  const merged = mergeGeometries(parts);
  merged.computeVertexNormals();
  return merged;
}

export function createRockGeometry(): THREE.BufferGeometry {
  const rock = colored(new THREE.IcosahedronGeometry(1, 0), 0x6e7280);
  rock.translate(0, 0.35, 0);
  rock.computeVertexNormals();
  return rock;
}
