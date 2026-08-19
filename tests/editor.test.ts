import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/world/generator';
import { calculatePlacementCost, placeTileTool, validatePlacement } from '../src/editor/tools';
import { appendOrthogonalRoute, dragModeForTool, lineBetweenTiles, rectangleBetweenTiles, summarizeRouteProjection } from '../src/editor/interaction';

describe('editor tools', () => {
  it('classifies roads and power as deferred route drags', () => {
    expect(dragModeForTool('residential')).toBe('marquee');
    expect(dragModeForTool('commercial')).toBe('marquee');
    for (const tool of ['road', 'power', 'water'] as const) expect(dragModeForTool(tool)).toBe('route');
    for (const tool of ['delete', 'bulldoze-up', 'school', 'solar', 'wind'] as const) expect(dragModeForTool(tool)).toBe('paint');
    expect(dragModeForTool('select')).toBe('none');
    expect(dragModeForTool('grid-monitor')).toBe('none');
    expect(dragModeForTool('water-pump')).toBe('none');
    expect(dragModeForTool('water-tower')).toBe('none');
  });

  it('accumulates straight segments, ninety-degree turns, and zigzags as one cardinal route', () => {
    let route: ReturnType<typeof appendOrthogonalRoute> = [];
    for (const sample of [{ x: 2, y: 2 }, { x: 6, y: 2 }, { x: 6, y: 5 }, { x: 3, y: 5 }, { x: 3, y: 7 }]) route = appendOrthogonalRoute(route, sample);
    expect(route[0]).toEqual({ x: 2, y: 2 });
    expect(route.at(-1)).toEqual({ x: 3, y: 7 });
    expect(route).toContainEqual({ x: 6, y: 2 });
    expect(route).toContainEqual({ x: 6, y: 5 });
    expect(route).toContainEqual({ x: 3, y: 5 });
    for (let index = 1; index < route.length; index++) {
      expect(Math.abs(route[index].x - route[index - 1].x) + Math.abs(route[index].y - route[index - 1].y)).toBe(1);
    }
  });

  it('removes projected route tiles when the pointer retraces its latest steps', () => {
    let route: ReturnType<typeof appendOrthogonalRoute> = [];
    for (const sample of [
      { x: 2, y: 2 }, { x: 7, y: 2 }, { x: 7, y: 4 },
      { x: 7, y: 2 }, { x: 4, y: 2 },
    ]) route = appendOrthogonalRoute(route, sample);

    expect(route).toEqual([{ x: 2, y: 2 }, { x: 3, y: 2 }, { x: 4, y: 2 }]);
  });

  it('reduces projected route tile count and cost as retraced tiles disappear', () => {
    const world = generateWorld(304, 12, 12);
    for (const tile of world.tiles) { tile.terrain = 'grass'; tile.entityId = null; tile.zone = null; tile.road = false; }
    let route: ReturnType<typeof appendOrthogonalRoute> = [];
    for (const sample of [{ x: 2, y: 2 }, { x: 7, y: 2 }, { x: 7, y: 4 }, { x: 7, y: 2 }, { x: 4, y: 2 }]) route = appendOrthogonalRoute(route, sample);

    expect(summarizeRouteProjection(world, route, 'road')).toEqual({ tileCount: 3, cost: 240 });
  });

  it('uses existing road and pole tiles as free route connection points', () => {
    const world = generateWorld(303, 12, 12);
    for (const tile of world.tiles) { tile.terrain = 'grass'; tile.entityId = null; tile.zone = null; }
    world.tiles[4 * world.width + 4].road = true;
    world.tiles[6 * world.width + 4].power = true;
    expect(placeTileTool(world, [{ x: 4, y: 4 }, { x: 5, y: 4 }, { x: 6, y: 4 }], 'road')).toMatchObject({ applied: true, cost: 160 });
    expect(placeTileTool(world, [{ x: 4, y: 6 }, { x: 5, y: 6 }, { x: 6, y: 6 }], 'power')).toMatchObject({ applied: true, cost: 90 });
  });

  it('interpolates every crossed tile during fast drag movement without duplicates', () => {
    const points = lineBetweenTiles({ x: 2, y: 3 }, { x: 8, y: 6 });
    expect(points[0]).toEqual({ x: 2, y: 3 });
    expect(points.at(-1)).toEqual({ x: 8, y: 6 });
    expect(new Set(points.map(point => `${point.x},${point.y}`)).size).toBe(points.length);
    for (let index = 1; index < points.length; index++) expect(Math.max(Math.abs(points[index].x - points[index - 1].x), Math.abs(points[index].y - points[index - 1].y))).toBe(1);
  });

  it('rejects roads on water and allows roads on buildable land', () => {
    const world = generateWorld(7, 12, 12);
    const water = world.tiles.findIndex((tile) => tile.terrain === 'river' || tile.terrain === 'lake' || tile.terrain === 'ocean');
    const land = world.tiles.findIndex((tile) => tile.terrain === 'grass');
    expect(validatePlacement(world, { x: water % world.width, y: Math.floor(water / world.width) }, 'road').valid).toBe(false);
    expect(validatePlacement(world, { x: land % world.width, y: Math.floor(land / world.width) }, 'road').valid).toBe(true);
  });

  it('allows underground water intake lines beneath natural water but rejects mountain rock', () => {
    const world = generateWorld(71, 12, 12);
    world.tiles[4 * world.width + 4].terrain = 'lake';
    world.tiles[4 * world.width + 5].terrain = 'mountain';
    expect(validatePlacement(world, { x: 4, y: 4 }, 'water').valid).toBe(true);
    expect(validatePlacement(world, { x: 5, y: 4 }, 'water').valid).toBe(false);
  });

  it('reports multi-tile drag costs and charges a successful operation', () => {
    const world = generateWorld(3, 12, 12);
    const a = { x: 4, y: 4 };
    const b = { x: 6, y: 4 };
    const cost = calculatePlacementCost(world, [a, { x: 5, y: 4 }, b], 'road');
    expect(cost).toBe(240);
    const result = placeTileTool(world, [a, { x: 5, y: 4 }, b], 'road');
    expect(result.applied).toBe(true);
    expect(result.cost).toBe(240);
    expect(world.money).toBe(12000 - 240);
    expect(world.tiles[(4 * world.width) + 4].road).toBe(true);
  });

  it('fills and charges an entire residential marquee exactly once', () => {
    const world = generateWorld(31, 12, 12);
    for (const tile of world.tiles) { tile.terrain = 'grass'; tile.zone = null; tile.entityId = null; }
    const points = rectangleBetweenTiles({ x: 3, y: 4 }, { x: 5, y: 6 });
    expect(points).toHaveLength(9);
    expect(points).toContainEqual({ x: 3, y: 4 });
    expect(points).toContainEqual({ x: 5, y: 6 });
    const result = placeTileTool(world, points, 'residential');
    expect(result).toMatchObject({ applied: true, cost: 1080 });
    expect(world.money).toBe(10920);
    expect(points.every(point => world.tiles[point.y * world.width + point.x].zone === 'residential')).toBe(true);
  });

  it('rejects a residential marquee atomically when any covered tile is invalid', () => {
    const world = generateWorld(32, 12, 12);
    for (const tile of world.tiles) { tile.terrain = 'grass'; tile.zone = null; tile.entityId = null; }
    world.tiles[5 * world.width + 5].terrain = 'lake';
    const points = rectangleBetweenTiles({ x: 4, y: 4 }, { x: 6, y: 6 });
    const result = placeTileTool(world, points, 'residential');
    expect(result.applied).toBe(false);
    expect(world.money).toBe(12000);
    expect(points.every(point => world.tiles[point.y * world.width + point.x].zone === null)).toBe(true);
  });
});
