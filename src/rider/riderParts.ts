// Building blocks for the code-built rider: Alfred's colour swatches and a few
// helpers that turn simple shapes into faceted, vertex-coloured pieces to merge.

import * as THREE from 'three';

/** The colour swatches from Alfred's model sheet (plus hair, read off the drawing). */
export const SWATCH = {
  tealDark: 0x1e4851,
  teal: 0x38747d,
  cream: 0xf0d9b8,
  yellow: 0xef9932,
  orange: 0xec6b36,
  coral: 0xd15844,
  red: 0x9f3e30,
  navy: 0x33323b,
  grey: 0x575758,
  greige: 0xb5aba4,
  skin: 0xf2a574,
  hair: 0x4a2e24,
};

export type Geo = THREE.BufferGeometry;

/**
 * Colour a shape and move it into place, ready to merge. Faces get their own flat
 * normals, so every piece has the faceted low-poly look of the model sheet.
 */
export function part(geo: Geo, color: number, x = 0, y = 0, z = 0, ry = 0): Geo {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  g.computeVertexNormals();
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

export const box = (w: number, h: number, d: number): Geo => new THREE.BoxGeometry(w, h, d);

/** A faceted ball (80 faces), optionally squashed. */
export const ball = (r: number, sx = 1, sy = 1, sz = 1): Geo => new THREE.IcosahedronGeometry(r, 1).scale(sx, sy, sz);

/**
 * Surface of revolution around Y from a [radius, y] profile (bottom to top), squashed to an
 * oval: `sx` deep (front–back), `sz` wide. `half` < π keeps only the part facing +X,
 * that far to each side – for zips, lenses and other patches that sit on such a surface.
 */
export function lathe(profile: [number, number][], segments = 9, sx = 1, sz = 1, half = Math.PI, lift = 0): Geo {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r > 0 ? r + lift : 0, y));
  const g = new THREE.LatheGeometry(pts, segments, Math.PI / 2 - half, half * 2);
  return g.scale(sx, 1, sz);
}

/** A rounded limb hanging down from its joint, `len` long. */
export function limb(rTop: number, rBottom: number, len: number, color: number, sides = 8): Geo[] {
  return [
    part(new THREE.CylinderGeometry(rTop, rBottom, len, sides, 1, true), color, 0, -len / 2, 0),
    part(ball(rTop), color, 0, 0, 0),
    part(ball(rBottom), color, 0, -len, 0),
  ];
}

/** A band around a limb (stripe, cuff), `h` tall with its middle at `y`. */
export function band(r: number, h: number, y: number, color: number, sides = 8): Geo {
  return part(new THREE.CylinderGeometry(r, r, h, sides, 1, true), color, 0, y, 0);
}

export function mixHex(a: number, b: number, t: number): number {
  return new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();
}

/**
 * Give a material a little light of its own – a fraction of each surface colour – so the
 * dark jacket and pants still read in shade and under the moon without looking washed out.
 */
export function selfLit<T extends THREE.Material>(mat: T, amount = 0.14): T {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += diffuseColor.rgb * ${amount.toFixed(3)};`,
    );
  };
  return mat;
}

const SWATCH_KEYS = Object.keys(SWATCH) as (keyof typeof SWATCH)[];

/**
 * Dress the rider in other colours: every vertex painted in one of the sheet's swatches
 * gets `palette`'s colour for that swatch (or the sheet's own back, when it has none).
 * Works on any vertex-coloured mesh under `root`; textured meshes (the deck) are skipped.
 */
export function recolor(root: THREE.Object3D, palette: Partial<Record<keyof typeof SWATCH, number>>): void {
  const c = new THREE.Color();
  const table = SWATCH_KEYS.map((k) => {
    const from = new THREE.Color(SWATCH[k]);
    const to = new THREE.Color(palette[k] ?? SWATCH[k]);
    return { from, to };
  });
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    const attr = mesh.geometry?.attributes.color as THREE.BufferAttribute | undefined;
    if (!mesh.isMesh || !attr) return;
    // Remember which swatch each vertex was painted with, the first time.
    let slots = mesh.userData.swatchSlots as Int8Array | undefined;
    if (!slots) {
      slots = new Int8Array(attr.count).fill(-1);
      for (let i = 0; i < attr.count; i++) {
        c.fromBufferAttribute(attr, i);
        slots[i] = table.findIndex((t) => Math.abs(t.from.r - c.r) + Math.abs(t.from.g - c.g) + Math.abs(t.from.b - c.b) < 0.004);
      }
      mesh.userData.swatchSlots = slots;
    }
    for (let i = 0; i < attr.count; i++) {
      if (slots[i] >= 0) attr.setXYZ(i, table[slots[i]].to.r, table[slots[i]].to.g, table[slots[i]].to.b);
    }
    attr.needsUpdate = true;
  });
}
