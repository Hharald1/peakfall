// The snowboard: a twin-tip deck with raised nose and tail, and its graphics –
// mountains and diagonal stripes on top, a zigzag on the base – painted in code
// into one small texture (no image files).
//
// Board space: x across (heel edge −, toe edge +), z along (nose at −z), base at y = 0.

import * as THREE from 'three';
import { selfLit, SWATCH } from './riderParts';

export const BOARD = {
  halfW: 0.15,
  halfL: 0.775,
  waist: 0.02, // sidecut: narrower in the middle
  tipLen: 0.21, // length of the rounded nose / tail
  thick: 0.035,
  riseFrom: 0.52, // nose and tail bend up from here
  rise: 0.075,
};

/** Half the board's width at `z` (0 beyond the ends). */
export function boardHalfWidth(z: number): number {
  const { halfW, halfL, waist, tipLen } = BOARD;
  const a = Math.abs(z);
  if (a >= halfL) return 0;
  const flat = halfL - tipLen;
  if (a <= flat) return halfW - waist * (1 - (a / flat) ** 2);
  // Blunt, rounded end (a superellipse), like a twin-tip freestyle board.
  const n = 2.5;
  return halfW * (1 - ((a - flat) / tipLen) ** n) ** (1 / n);
}

/** How far the deck is bent up at `z`. */
function rise(z: number): number {
  const t = Math.max(0, (Math.abs(z) - BOARD.riseFrom) / (BOARD.halfL - BOARD.riseFrom));
  return BOARD.rise * t * t;
}

const rgb = (hex: number): [number, number, number] => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
type RGB = [number, number, number];
const DECK_KEYS = ['teal', 'tealDark', 'cream', 'yellow', 'orange', 'coral'] as const;
type DeckKey = (typeof DECK_KEYS)[number];
/** Colours to paint the deck with instead of the sheet's swatches. */
export type DeckPalette = Partial<Record<DeckKey, number>>;
// The colours being painted with (set by paintTexture for the board design in use).
const C = {} as Record<DeckKey, RGB>;
function usePalette(palette: DeckPalette): void {
  for (const k of DECK_KEYS) C[k] = rgb(palette[k] ?? SWATCH[k]);
}
usePalette({});

/** Triangle wave, 0..1..0 with period 1. */
const tri = (v: number) => 1 - Math.abs(2 * (v - Math.floor(v)) - 1);
/** Height of a row of pointed peaks standing on the heel edge: [z, height] each. */
function peaks(z: number, list: [number, number][], slope: number): number {
  let h = 0;
  for (const [pz, ph] of list) h = Math.max(h, ph - Math.abs(z - pz) * slope);
  return h;
}
const NOSE_BACK: [number, number][] = [[-0.66, 0.17], [-0.42, 0.15]];
const NOSE_MAIN: [number, number][] = [[-0.54, 0.25]];
const TAIL_PEAK: [number, number][] = [[0.6, 0.22]];

/** Top sheet: a mountain range at the nose, diagonal stripes, a snowy peak at the tail. */
function topColor(x: number, z: number): RGB {
  const up = x + BOARD.halfW; // distance in from the heel edge
  // Nose: orange range with a cream snow cap on the tallest peak.
  const back = peaks(z, NOSE_BACK, 1.5);
  const main = peaks(z, NOSE_MAIN, 1.75);
  if (up < main) return up > 0.13 + 0.03 * tri(z * 14) ? C.cream : C.orange;
  if (up < back) return C.coral;
  // Tail: a lone peak, snow on top.
  const lone = peaks(z, TAIL_PEAK, 1.6);
  if (up < lone) return up > 0.11 + 0.028 * tri(z * 15) ? C.cream : C.teal;
  // Diagonal stripes behind the middle: light teal toward the nose, dark teal to the tail.
  const d = z - x * 0.9;
  if (d < 0.0) return C.teal;
  if (d < 0.085) return C.yellow;
  if (d < 0.17) return C.orange;
  if (d < 0.255) return C.coral;
  return C.tealDark;
}

/** Base: dark teal with a zigzag of three stripes running the length of the board. */
function baseColor(x: number, z: number): RGB {
  if (Math.abs(z) > 0.6) return C.tealDark;
  const o = x - (tri(z / 0.3 + 0.25) - 0.5) * 0.15;
  if (o < -0.066 || o >= 0.066) return C.tealDark;
  return o < -0.022 ? C.yellow : o < 0.022 ? C.orange : C.coral;
}

const TEX_W = 128; // per sheet, across the board
const TEX_H = 512; // along the board
const RIM = 0.009; // orange edge line (m)

/** One texture: the top sheet in the left half, the base in the right half. */
function paintTexture(palette: DeckPalette = {}): THREE.DataTexture {
  usePalette(palette);
  const data = new Uint8Array(TEX_W * 2 * TEX_H * 4);
  const S = 2; // samples per pixel side (smooth edges)
  for (let side = 0; side < 2; side++) {
    const color = side === 0 ? topColor : baseColor;
    for (let j = 0; j < TEX_H; j++) {
      for (let i = 0; i < TEX_W; i++) {
        let r = 0;
        let g = 0;
        let b = 0;
        for (let sj = 0; sj < S; sj++) {
          const z = (((j + (sj + 0.5) / S) / TEX_H) * 2 - 1) * BOARD.halfL;
          const w = boardHalfWidth(z);
          for (let si = 0; si < S; si++) {
            const x = (((i + (si + 0.5) / S) / TEX_W) * 2 - 1) * BOARD.halfW;
            // Outside the outline counts as rim, so the edge never bleeds another colour.
            const rim = Math.abs(x) > w - RIM || Math.abs(z) > BOARD.halfL - RIM * 1.5;
            const c = rim ? C.orange : color(x, z);
            r += c[0];
            g += c[1];
            b += c[2];
          }
        }
        const k = (j * TEX_W * 2 + side * TEX_W + i) * 4;
        data[k] = r / (S * S);
        data[k + 1] = g / (S * S);
        data[k + 2] = b / (S * S);
        data[k + 3] = 255;
      }
    }
  }
  const tex = new THREE.DataTexture(data, TEX_W * 2, TEX_H, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** The deck as one textured mesh: top sheet, base and the edge between them. */
export function buildDeck(): THREE.Mesh {
  const { halfW, halfL, thick } = BOARD;
  const ACROSS = 6;
  // Slices along the board, closer together where the ends curve.
  const zs: number[] = [];
  const flat = halfL - BOARD.tipLen;
  const END = 9;
  const MID = 8;
  for (let i = 0; i <= END; i++) zs.push(-halfL + BOARD.tipLen * (1 - Math.cos((Math.PI / 2) * (i / END))));
  for (let i = 1; i < MID; i++) zs.push(-flat + (2 * flat * i) / MID);
  for (let i = END; i >= 0; i--) zs.push(halfL - BOARD.tipLen * (1 - Math.cos((Math.PI / 2) * (i / END))));
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const rows = zs.length;
  const row = ACROSS + 1;
  // u: each sheet uses half the texture; keep a hair inside so the halves never mix.
  const u = (side: number, x: number) => (side + 0.5 + (x / halfW) * 0.49) / 2;
  const v = (z: number) => (z / halfL) * 0.498 + 0.5;
  for (let side = 0; side < 2; side++) {
    const y = side === 0 ? thick : 0;
    for (const z of zs) {
      const w = boardHalfWidth(z);
      for (let i = 0; i <= ACROSS; i++) {
        const x = -w + (2 * w * i) / ACROSS;
        pos.push(x, y + rise(z), z);
        uv.push(u(side, x), v(z));
      }
    }
    const o = side * rows * row;
    for (let j = 0; j < rows - 1; j++) {
      for (let i = 0; i < ACROSS; i++) {
        const a = o + j * row + i;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        if (side === 0) idx.push(a, c, b, b, c, d);
        else idx.push(a, b, c, b, d, c);
      }
    }
  }
  // Edge: a strip all the way round, coloured like the rim line (it samples a corner of the
  // top sheet, which lies outside the outline and is painted solid rim colour).
  const EDGE_UV = 0.012;
  const edgeStart = pos.length / 3;
  const ring: [number, number][] = [];
  for (const z of zs) ring.push([boardHalfWidth(z), z]);
  for (let j = rows - 2; j > 0; j--) ring.push([-boardHalfWidth(zs[j]), zs[j]]);
  for (const [x, z] of ring) {
    for (const y of [0, thick]) {
      pos.push(x, y + rise(z), z);
      uv.push(EDGE_UV, EDGE_UV);
    }
  }
  const n = ring.length;
  for (let k = 0; k < n; k++) {
    const a = edgeStart + k * 2;
    const b = edgeStart + ((k + 1) % n) * 2;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, selfLit(new THREE.MeshLambertMaterial({ map: paintTexture() })));
  mesh.name = 'deck';
  mesh.castShadow = true;
  return mesh;
}

/** Repaint a deck built by buildDeck() in another board design. */
export function repaintDeck(deck: THREE.Mesh, palette: DeckPalette): void {
  const mat = deck.material as THREE.MeshLambertMaterial;
  mat.map?.dispose();
  mat.map = paintTexture(palette);
  mat.needsUpdate = true;
}
