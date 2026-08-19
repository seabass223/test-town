import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/world/generator';
import { indexOf } from '../src/core/contracts';
import { prepareRoadRoute, resolveRoadRoute } from '../src/editor/bridges';
import { bridgeDeckElevation } from '../src/rendering/bridge-visuals';

const routeWorld = () => {
  const world = generateWorld(881, 9, 5);
  for (const tile of world.tiles) {
    tile.terrain = 'grass'; tile.elevation = 1; tile.slope = 'none'; tile.road = false; tile.bridge = null; tile.zone = null; tile.entityId = null;
  }
  for (const x of [3, 4, 5]) {
    const tile = world.tiles[indexOf({ x, y: 2 }, world.width)];
    tile.terrain = 'river'; tile.elevation = 0;
  }
  return world;
};

describe('bridge elevation contract', () => {
  it('rejects a water crossing when the road endpoints have different elevations', () => {
    const world = routeWorld();
    world.tiles[indexOf({ x: 1, y: 2 }, world.width)].elevation = 1;
    world.tiles[indexOf({ x: 7, y: 2 }, world.width)].elevation = 3;
    const request = prepareRoadRoute(world, Array.from({ length: 7 }, (_, x) => ({ x: x + 1, y: 2 })));
    expect(request.valid).toBe(false);
    expect(request.reason).toContain('same elevation');
  });

  it('uses the shared land endpoint elevation for every bridge deck tile', () => {
    const world = routeWorld();
    world.tiles[indexOf({ x: 1, y: 2 }, world.width)].elevation = 2;
    world.tiles[indexOf({ x: 7, y: 2 }, world.width)].elevation = 2;
    const route = Array.from({ length: 7 }, (_, x) => ({ x: x + 1, y: 2 }));
    const request = prepareRoadRoute(world, route);
    expect(request.valid).toBe(true);
    resolveRoadRoute(world, request, 'confirm');
    expect(bridgeDeckElevation(world, { x: 4, y: 2 })).toBe(2);
  });
});
