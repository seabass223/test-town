import { describe, expect, it } from 'vitest';
import { generateWorld, gradeTerrain, isSlopeValid, roadNeighborMask, utilityNeighborMask, isUtilityConnected } from '../src/world/generator';
import type { GridPoint } from '../src/core/contracts';

const point = (x: number, y: number): GridPoint => ({ x, y });

describe('terrain editing helpers', () => {
  it('grades a small area without creating an invalid neighbor slope', () => {
    const world = generateWorld(7, 16, 16);
    const graded = gradeTerrain(world, point(8, 8), 1, 3);
    expect(graded).not.toBe(world);
    expect(graded.tiles[8 * 16 + 8].elevation).toBe(3);
    expect(graded.tiles.every((_, index) => isSlopeValid(graded, { x: index % 16, y: Math.floor(index / 16) }))).toBe(true);
  });
});

describe('road and utility topology helpers', () => {
  it('returns cardinal road neighbor bit masks', () => {
    const world = generateWorld(1, 5, 5);
    const tiles = world.tiles.slice();
    for (const [x, y] of [[2, 2], [2, 1], [3, 2], [2, 3], [1, 2]]) tiles[y * 5 + x] = { ...tiles[y * 5 + x], road: true };
    const roads = { ...world, tiles };
    expect(roadNeighborMask(roads, point(2, 2))).toBe(1 | 2 | 4 | 8);
    expect(roadNeighborMask(roads, point(0, 0))).toBe(0);
  });

  it('finds connectivity through matching utility tiles only', () => {
    const world = generateWorld(2, 5, 1);
    const tiles = world.tiles.map((tile, x) => ({ ...tile, pipe: x < 4 }));
    const utilities = { ...world, tiles };
    expect(utilityNeighborMask(utilities, point(1, 0), 'pipe')).toBe(2 | 8);
    expect(isUtilityConnected(utilities, point(0, 0), point(3, 0), 'pipe')).toBe(true);
    expect(isUtilityConnected(utilities, point(0, 0), point(4, 0), 'pipe')).toBe(false);
  });
});
