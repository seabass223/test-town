import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/world/generator';
import { buildingVolume, commercialTypeFor } from '../src/rendering/building-geometry';
import { surfaceCorners } from '../src/rendering/primitives';
import { BUILDINGS } from '../src/entities/definitions';

const camera = { x: 500, y: -110, zoom: 0.82, tileW: 25, tileH: 13 };

describe('world-locked full-block buildings', () => {
  it('uses the complete canonical tile plane as its footprint and extrudes vertically', () => {
    const world = generateWorld(42, 12, 12);
    const point = { x: 6, y: 6 };
    const expectedBase = surfaceCorners(point, camera, world, camera.tileW * camera.zoom * 2, camera.tileH * camera.zoom * 2);
    const volume = buildingVolume(world, point, camera, 28);
    expect(volume.base).toEqual(expectedBase);
    for (const direction of ['top', 'right', 'bottom', 'left'] as const) {
      expect(volume.roof[direction].x).toBe(volume.base[direction].x);
      expect(volume.roof[direction].y).toBe(volume.base[direction].y - 28);
    }
  });

  it('supports an inset vertical mass inside the canonical full-block foundation', () => {
    const world = generateWorld(42, 12, 12);
    const point = { x: 6, y: 6 };
    const foundation = buildingVolume(world, point, camera, 3);
    const mass = buildingVolume(world, point, camera, 20, 0.78);
    expect(mass.base.right.x).toBeLessThan(foundation.base.right.x);
    expect(mass.base.left.x).toBeGreaterThan(foundation.base.left.x);
    expect(mass.base.bottom.y).toBeLessThan(foundation.base.bottom.y);
    expect(mass.base.top.y).toBeGreaterThan(foundation.base.top.y);
  });

  it('exposes fixed world southeast and southwest facades rather than a camera billboard', () => {
    const world = generateWorld(42, 12, 12);
    const volume = buildingVolume(world, { x: 6, y: 6 }, camera, 20);
    expect(volume.southeast).toEqual([volume.base.right, volume.base.bottom, volume.roof.bottom, volume.roof.right]);
    expect(volume.southwest).toEqual([volume.base.bottom, volume.base.left, volume.roof.left, volume.roof.bottom]);
  });

  it('deterministically develops both two-storey and four-storey commercial masses', () => {
    const types = new Set(Array.from({ length: 8 }, (_, x) => commercialTypeFor({ x, y: 3 })));
    expect(types).toEqual(new Set(['commercial-lowrise', 'commercial-tower']));
    expect(BUILDINGS['commercial-lowrise'].visual.stories).toBe(2);
    expect(BUILDINGS['commercial-tower'].visual.stories).toBe(4);
    expect(BUILDINGS['commercial-lowrise'].footprint).toEqual({ width: 1, height: 1 });
    expect(BUILDINGS['commercial-tower'].footprint).toEqual({ width: 1, height: 1 });
  });
});
