import { describe, expect, it } from 'vitest';
import { Color, Mesh, type BufferAttribute, type DataTexture, type MeshLambertMaterial } from 'three';
import { BOARDS, MAX_LEVEL, SUITS, levelFor, unlockedBetween, xpForLevel, xpForRun } from '../src/core/profile';
import { PrimitiveRider } from '../src/rider/primitiveRider';
import { SWATCH } from '../src/rider/riderParts';

describe('rider level', () => {
  it('starts at level 1 and each level takes more XP than the last', () => {
    expect(levelFor(0)).toEqual({ level: 1, into: 0, need: 300 });
    expect(levelFor(299).level).toBe(1);
    expect(levelFor(300)).toEqual({ level: 2, into: 0, need: 500 });
    for (let l = 2; l < MAX_LEVEL; l++) expect(xpForLevel(l + 1) - xpForLevel(l)).toBeGreaterThan(xpForLevel(l) - xpForLevel(l - 1));
    expect(levelFor(1e9)).toEqual({ level: MAX_LEVEL, into: 0, need: 0 });
  });

  it('a first finished run is worth about a level', () => {
    const xp = xpForRun(4000, 900, 2);
    expect(xp).toBeGreaterThan(300);
    expect(xp).toBeLessThan(800);
    expect(xpForRun(0, 0, 0)).toBe(0);
  });

  it('every level up to the top opens something, and the first gear is free', () => {
    expect(BOARDS[0].level).toBe(1);
    expect(SUITS[0].level).toBe(1);
    expect(unlockedBetween(1, 2).map((g) => g.id)).toEqual(['sunburst']);
    expect(unlockedBetween(1, MAX_LEVEL)).toHaveLength(BOARDS.length + SUITS.length - 2);
    for (const g of [...BOARDS, ...SUITS]) expect(g.level).toBeLessThanOrEqual(MAX_LEVEL);
  });
});

describe('gear on the rider', () => {
  const colorsOf = (rider: PrimitiveRider, name: string) => {
    let mesh: Mesh | undefined;
    rider.object.traverse((o) => {
      if (o instanceof Mesh && o.name === name) mesh = o;
    });
    const attr = mesh!.geometry.attributes.color as BufferAttribute;
    const set = new Set<number>();
    for (let i = 0; i < attr.count; i++) set.add(new Color().fromBufferAttribute(attr, i).getHex());
    return set;
  };
  const near = (set: Set<number>, hex: number) => [...set].some((h) => Math.abs((h >> 16) - (hex >> 16)) + Math.abs(((h >> 8) & 255) - ((hex >> 8) & 255)) + Math.abs((h & 255) - (hex & 255)) < 4);

  it('a suit swaps the jacket colour and the default suit puts the sheet colours back', () => {
    const rider = new PrimitiveRider();
    const sunburst = SUITS.find((s) => s.id === 'sunburst')!;
    rider.setGear(sunburst.palette, {});
    expect(near(colorsOf(rider, 'torso'), sunburst.palette.tealDark!)).toBe(true);
    expect(near(colorsOf(rider, 'torso'), SWATCH.tealDark)).toBe(false);
    rider.setGear({}, {});
    expect(near(colorsOf(rider, 'torso'), SWATCH.tealDark)).toBe(true);
  });

  it('a board design repaints the deck', () => {
    const rider = new PrimitiveRider();
    const deck = rider.object.getObjectByName('deck') as Mesh;
    const pixels = () => Array.from(((deck.material as MeshLambertMaterial).map as DataTexture).image.data as Uint8Array);
    const before = pixels();
    rider.setGear({}, BOARDS.find((b) => b.id === 'aurora')!.palette);
    expect(pixels()).not.toEqual(before);
    rider.setGear({}, {});
    expect(pixels()).toEqual(before);
  });
});
