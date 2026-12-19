import { describe, expect, it } from 'vitest';
import { Color, Mesh, Vector3, type BufferAttribute, type DataTexture, type MeshLambertMaterial } from 'three';
import { PrimitiveRider, type RiderPose } from '../src/rider/primitiveRider';
import { RIG } from '../src/rider/riderBody';
import { SWATCH } from '../src/rider/riderParts';
import { BOARD, boardHalfWidth } from '../src/rider/boardDeck';

const DT = 1 / 60;

function pose(over: Partial<RiderPose> = {}): RiderPose {
  return {
    dt: DT, time: 0, crouch: 0, squash: 0, tuck: 0, carve: 0, brake: 0, bank: 0, steer: 0, air: 0, grab: null, grabAmount: 0,
    tweak: 0, press: 0, rail: 0, balance: 0, wingsuit: 0, flare: 0, tumble: 0, switchStance: false, facing: 1, spinRate: 0, ...over,
  };
}

function meshes(rider: PrimitiveRider): Mesh[] {
  const list: Mesh[] = [];
  rider.object.traverse((o) => {
    if (o instanceof Mesh) list.push(o);
  });
  return list;
}

const named = (rider: PrimitiveRider, name: string) => meshes(rider).find((m) => m.name === name)!;

/** Ride straight toward the nose (−Z) at `speed` for `frames`, calling `each` after every pose. */
function ride(rider: PrimitiveRider, speed: number, frames: number, each?: (i: number) => void, from = 0): void {
  const p = pose();
  for (let i = 0; i < frames; i++) {
    rider.object.position.z -= speed * DT;
    p.time = (from + i) * DT;
    rider.setPose(p);
    each?.(i);
  }
}

/** Scarf corner `k` in world space (the scarf mesh keeps the world's axes at the rider's position). */
function scarfPoint(rider: PrimitiveRider, k: number, out = new Vector3()): Vector3 {
  const pos = named(rider, 'scarf').geometry.attributes.position as BufferAttribute;
  return out.fromBufferAttribute(pos, k).add(rider.object.position);
}

describe('the rider from the model sheet', () => {
  it('keeps the skeleton it had (only the look changed)', () => {
    expect(RIG).toEqual({
      thigh: 0.41, shin: 0.41, upperArm: 0.27, foreArm: 0.25, hand: 0.07, hipHeight: 0.86, hipHalf: 0.12,
      footHalf: 0.26, ankle: 0.13, shoulderY: 0.5, shoulderHalf: 0.29, neckY: 0.58, openYaw: 0.3,
    });
  });

  it('is light enough for a phone: few meshes, few triangles', () => {
    const list = meshes(new PrimitiveRider());
    let triangles = 0;
    for (const m of list) triangles += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
    expect(list.length).toBeLessThanOrEqual(16);
    expect(triangles).toBeLessThan(5000);
  });

  it('wears the colours from the swatches', () => {
    const rider = new PrimitiveRider();
    const has = (mesh: string, hex: number) => {
      const c = new Color(hex);
      const col = named(rider, mesh).geometry.attributes.color as BufferAttribute;
      for (let i = 0; i < col.count; i++) {
        if (Math.abs(col.getX(i) - c.r) + Math.abs(col.getY(i) - c.g) + Math.abs(col.getZ(i) - c.b) < 1e-4) return true;
      }
      return false;
    };
    expect(has('torso', SWATCH.tealDark)).toBe(true); // jacket
    expect(has('torso', SWATCH.orange)).toBe(true); // zip
    expect(has('upperArm', SWATCH.cream)).toBe(true); // sleeve stripe
    expect(has('foreArm', SWATCH.yellow)).toBe(true); // mittens
    expect(has('thigh', SWATCH.navy)).toBe(true); // pants
    expect(has('thigh', SWATCH.orange)).toBe(true); // pocket flap
    expect(has('head', SWATCH.coral)).toBe(true); // beanie
    expect(has('head', SWATCH.cream)).toBe(true); // goggle frame, beanie stripe
    expect(has('head', SWATCH.skin)).toBe(true);
    expect(has('pom', SWATCH.yellow)).toBe(true);
    expect(has('board', SWATCH.navy)).toBe(true); // boots
  });

  it('rides a twin-tip board with painted graphics on both sides', () => {
    expect(boardHalfWidth(0)).toBeCloseTo(BOARD.halfW - BOARD.waist, 6); // sidecut
    expect(boardHalfWidth(0.5)).toBeGreaterThan(boardHalfWidth(0));
    expect(boardHalfWidth(BOARD.halfL)).toBe(0);
    expect(boardHalfWidth(-0.3)).toBe(boardHalfWidth(0.3));
    const tex = (named(new PrimitiveRider(), 'deck').material as MeshLambertMaterial).map as DataTexture;
    const { data, width, height } = tex.image as { data: Uint8Array; width: number; height: number };
    const colours = (side: number) => {
      const seen = new Set<number>();
      for (let j = 0; j < height; j += 3) {
        for (let i = 0; i < width / 2; i += 3) {
          const k = (j * width + side * (width / 2) + i) * 4;
          seen.add((data[k] << 16) | (data[k + 1] << 8) | data[k + 2]);
        }
      }
      return seen;
    };
    for (const side of [0, 1]) {
      const seen = colours(side);
      for (const hex of [SWATCH.tealDark, SWATCH.yellow, SWATCH.orange, SWATCH.coral]) expect(seen.has(hex), `side ${side}`).toBe(true);
    }
    expect(colours(0).has(SWATCH.cream)).toBe(true); // snow on the mountains
  });
});

describe('scarf and pompom', () => {
  it('the scarf hangs down when he stands still and streams behind him at speed', () => {
    const rider = new PrimitiveRider();
    const last = named(rider, 'scarf').geometry.attributes.position.count - 1;
    ride(rider, 0, 240);
    const root = scarfPoint(rider, 0);
    const still = scarfPoint(rider, last);
    expect(still.y).toBeLessThan(root.y - 0.2);
    ride(rider, 16, 180, undefined, 240);
    const tip = scarfPoint(rider, last);
    const rootNow = scarfPoint(rider, 0);
    expect(tip.z - rootNow.z).toBeGreaterThan(0.2); // behind: he rides toward −Z
    expect(tip.y).toBeGreaterThan(rootNow.y - 0.2); // carried by the wind
    expect(tip.distanceTo(rootNow)).toBeLessThan(0.75); // never stretched
  });

  it('the scarf flutters at speed without ever jumping', () => {
    const rider = new PrimitiveRider();
    const count = named(rider, 'scarf').geometry.attributes.position.count;
    ride(rider, 16, 120);
    const prev = Array.from({ length: count }, (_, k) => scarfPoint(rider, k).sub(rider.object.position));
    const p = new Vector3();
    let most = 0;
    let moved = 0;
    ride(
      rider,
      16,
      240,
      () => {
        for (let k = 0; k < count; k++) {
          scarfPoint(rider, k, p).sub(rider.object.position);
          const d = p.distanceTo(prev[k]);
          most = Math.max(most, d);
          moved += d;
          prev[k].copy(p);
          expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
        }
      },
      120,
    );
    expect(moved).toBeGreaterThan(1); // alive
    expect(most).toBeLessThan(0.05); // m per frame, relative to the rider
  });

  it('a respawn far away does not drag the scarf across the mountain', () => {
    const rider = new PrimitiveRider();
    ride(rider, 16, 60);
    rider.object.position.set(300, -120, -900);
    rider.setPose(pose({ time: 1 }));
    const count = named(rider, 'scarf').geometry.attributes.position.count;
    for (let k = 0; k < count; k++) expect(scarfPoint(rider, k).distanceTo(rider.object.position)).toBeLessThan(2.5);
  });

  it('the pompom wobbles a little and stays on the beanie', () => {
    const rider = new PrimitiveRider();
    const pom = named(rider, 'pom');
    let far = 0;
    let moved = 0;
    const last = new Vector3();
    // Straight, a sudden stop (as in a crash), then standing still.
    ride(rider, 20, 90, () => {
      far = Math.max(far, pom.position.length());
    });
    expect(pom.position.length()).toBeGreaterThan(0.005); // leaning back in the wind
    ride(
      rider,
      0,
      180,
      () => {
        far = Math.max(far, pom.position.length());
        moved += pom.position.distanceTo(last);
        last.copy(pom.position);
      },
      90,
    );
    expect(far).toBeLessThanOrEqual(0.05);
    expect(moved).toBeGreaterThan(0.02); // it bobbed when he stopped
    expect(pom.position.length()).toBeLessThan(0.002); // and came to rest in its place
  });
});
