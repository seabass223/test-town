import { describe, expect, it } from 'vitest';
import { detailVariant, motionPhase } from '../src/rendering/visual-variants';
import { terrainAtlasCell } from '../src/rendering/terrain-textures';

describe('deterministic visual variation', () => {
  it('is stable for the same world tile and salt while varying across the city', () => {
    expect(detailVariant(424242, { x: 8, y: 11 }, 7, 4)).toBe(detailVariant(424242, { x: 8, y: 11 }, 7, 4));
    const variants = new Set(Array.from({ length: 12 }, (_, x) => detailVariant(424242, { x, y: 11 }, 7, 4)));
    expect(variants.size).toBeGreaterThanOrEqual(3);
  });

  it('produces bounded deterministic animation phases that freeze with the simulation tick', () => {
    expect(motionPhase(10, 4)).toBe(2);
    expect(motionPhase(10, 4)).toBe(2);
    expect(motionPhase(11, 4)).toBe(3);
    expect(motionPhase(12, 4)).toBe(0);
  });
});

describe('terrain material atlas contract', () => {
  it('assigns every terrain semantic a unique stable cell', () => {
    const terrains = ['grass', 'hill', 'mountain', 'beach', 'forest', 'river', 'lake', 'ocean'] as const;
    const cells = terrains.map(terrainAtlasCell);
    expect(cells).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(new Set(cells).size).toBe(8);
  });
});
