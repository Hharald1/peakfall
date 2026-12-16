import { describe, expect, it } from 'vitest';
import { createTerrain } from '../src/world/terrain';
import { generateTileProps, ColliderHash } from '../src/world/props';
import { createRng } from '../src/core/rng';

describe('terrain', () => {
  it('is deterministic: same seed gives the same mountain', () => {
    const a = createTerrain(42);
    const b = createTerrain(42);
    for (let i = 0; i < 50; i++) {
      const x = ((i * 37) % 200) - 100;
      const z = -i * 53;
      expect(a.height(x, z)).toBe(b.height(x, z));
      expect(a.spineX(z)).toBe(b.spineX(z));
    }
  });

  it('differs between seeds', () => {
    const a = createTerrain(1);
    const b = createTerrain(2);
    expect(a.height(10, -800)).not.toBe(b.height(10, -800));
  });

  it('runs downhill along the course line', () => {
    const t = createTerrain(7);
    for (let z = 0; z > -3000; z -= 100) {
      const here = t.height(t.spineX(z), z);
      const ahead = t.height(t.spineX(z - 100), z - 100);
      expect(ahead).toBeLessThan(here);
    }
  });

  it('has a valley: the sides are higher than the line', () => {
    const t = createTerrain(7);
    for (let z = -200; z > -2000; z -= 150) {
      const x = t.spineX(z);
      expect(t.height(x + 110, z)).toBeGreaterThan(t.height(x, z) + 5);
      expect(t.height(x - 110, z)).toBeGreaterThan(t.height(x, z) + 5);
    }
  });

  it('returns unit normals pointing up', () => {
    const t = createTerrain(3);
    const n = t.normal(5, -300);
    expect(Math.hypot(n.x, n.y, n.z)).toBeCloseTo(1, 6);
    expect(n.y).toBeGreaterThan(0.5);
  });
});

describe('props', () => {
  it('are deterministic and keep the line clear', () => {
    const t = createTerrain(9);
    const a = generateTileProps(0, -10, t, 9);
    const b = generateTileProps(0, -10, t, 9);
    expect(a).toEqual(b);
    for (const p of a) expect(Math.abs(p.x - t.spineX(p.z))).toBeGreaterThanOrEqual(16);
  });

  it('collider hash finds a nearby prop', () => {
    const h = new ColliderHash();
    const prop = { kind: 'tree' as const, x: 10, y: 0, z: -10, scale: 1, rot: 0, radius: 1 };
    h.add(prop);
    expect(h.hit(10.5, 1, -10, 0.3)).toBe(prop);
    expect(h.hit(20, 1, -10, 0.3)).toBeNull();
    h.remove(prop);
    expect(h.hit(10.5, 1, -10, 0.3)).toBeNull();
  });
});

describe('rng', () => {
  it('is seeded', () => {
    const a = createRng(5);
    const b = createRng(5);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});
