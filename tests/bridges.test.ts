import { beforeEach, describe, expect, it } from 'vitest';
import { generateWorld } from '../src/world/generator';
import { indexOf } from '../src/core/contracts';
import {
  CONCRETE_BRIDGE_SURCHARGE,
  SUSPENSION_BRIDGE_UPGRADE_COST,
  prepareRoadRoute,
  resolveRoadRoute,
  upgradeContiguousBridge,
} from '../src/editor/bridges';
import { bridgeVisualSpec } from '../src/rendering/bridge-visuals';
import { summarizeRouteProjection } from '../src/editor/interaction';
import { SaveRepository } from '../src/simulation/persistence';

const values = new Map<string, string>();
beforeEach(() => {
  values.clear();
  Object.assign(globalThis, { localStorage: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  } });
});

const bridgeFixture = () => {
  const world = generateWorld(440, 9, 7);
  for (const tile of world.tiles) {
    tile.terrain = 'grass'; tile.elevation = 1; tile.slope = 'none';
    tile.road = false; tile.zone = null; tile.entityId = null; tile.bridge = null;
  }
  for (const x of [3, 4, 5]) {
    const tile = world.tiles[indexOf({ x, y: 3 }, world.width)];
    tile.terrain = x === 4 ? 'lake' : 'river'; tile.elevation = 0;
  }
  return world;
};

const route = Array.from({ length: 7 }, (_, x) => ({ x: x + 1, y: 3 }));

describe('road bridge route transaction', () => {
  it('detects natural-water spans and requests confirmation without mutating roads or treasury', () => {
    const world = bridgeFixture();
    const before = world.money;

    const request = prepareRoadRoute(world, route);

    expect(request).toMatchObject({ requiresConfirmation: true, roadCost: route.length * 80, bridgeCost: 3 * CONCRETE_BRIDGE_SURCHARGE });
    expect(request.bridgeTiles).toEqual([{ x: 3, y: 3 }, { x: 4, y: 3 }, { x: 5, y: 3 }]);
    expect(summarizeRouteProjection(world, route, 'road')).toEqual({ tileCount: route.length, cost: request.totalCost });
    expect(world.money).toBe(before);
    expect(route.every(point => !world.tiles[indexOf(point, world.width)].road)).toBe(true);
  });

  it('cancels a pending bridge atomically', () => {
    const world = bridgeFixture(); const before = JSON.stringify(world);
    const result = resolveRoadRoute(world, prepareRoadRoute(world, route), 'cancel');
    expect(result).toMatchObject({ applied: false, cancelled: true, cost: 0 });
    expect(JSON.stringify(world)).toBe(before);
  });

  it('commits an ordinary concrete/pillar bridge only after explicit confirmation', () => {
    const world = bridgeFixture(); const request = prepareRoadRoute(world, route);
    const result = resolveRoadRoute(world, request, 'confirm');
    expect(result).toMatchObject({ applied: true, cost: request.totalCost });
    expect(world.money).toBe(12000 - request.totalCost);
    expect(route.every(point => world.tiles[indexOf(point, world.width)].road)).toBe(true);
    expect(request.bridgeTiles.map(point => world.tiles[indexOf(point, world.width)].bridge)).toEqual(['concrete', 'concrete', 'concrete']);
    expect(world.tiles[indexOf({ x: 2, y: 3 }, world.width)].bridge).toBeNull();
  });

  it('rejects an unaffordable confirmed bridge without partial mutation', () => {
    const world = bridgeFixture(); world.money = 1;
    const result = resolveRoadRoute(world, prepareRoadRoute(world, route), 'confirm');
    expect(result).toMatchObject({ applied: false, cost: 0 });
    expect(route.every(point => !world.tiles[indexOf(point, world.width)].road)).toBe(true);
    expect(world.money).toBe(1);
  });
});

describe('bridge upgrade and persistence', () => {
  it('upgrades the whole contiguous concrete span to a suspension bridge in one transaction', () => {
    const world = bridgeFixture();
    resolveRoadRoute(world, prepareRoadRoute(world, route), 'confirm');
    const money = world.money;

    const result = upgradeContiguousBridge(world, { x: 4, y: 3 });

    expect(result).toMatchObject({ applied: true, cost: 3 * SUSPENSION_BRIDGE_UPGRADE_COST });
    expect(world.money).toBe(money - 3 * SUSPENSION_BRIDGE_UPGRADE_COST);
    expect([3, 4, 5].map(x => world.tiles[indexOf({ x, y: 3 }, world.width)].bridge)).toEqual(['suspension', 'suspension', 'suspension']);
  });

  it('defaults legacy tiles to no bridge and round-trips suspension state', () => {
    const legacy = bridgeFixture();
    for (const tile of legacy.tiles as unknown as Array<Record<string, unknown>>) delete tile.bridge;
    values.set('sim-city-95-save-v1', JSON.stringify({ version: 1, world: legacy }));
    expect(new SaveRepository().load()!.tiles.every(tile => tile.bridge === null)).toBe(true);

    const world = bridgeFixture();
    resolveRoadRoute(world, prepareRoadRoute(world, route), 'confirm');
    upgradeContiguousBridge(world, { x: 4, y: 3 });
    const saves = new SaveRepository(); saves.save(world);
    expect(saves.load()!.tiles[indexOf({ x: 4, y: 3 }, world.width)].bridge).toBe('suspension');
  });

  it('uses deterministic, unmistakably different concrete and Golden-Gate-style visual specs', () => {
    expect(bridgeVisualSpec('concrete')).toMatchObject({ deck: '#7f8d91', tower: null, cables: false, pillars: true });
    expect(bridgeVisualSpec('suspension')).toMatchObject({ deck: '#b84b3f', tower: '#e05b48', cables: true, pillars: false });
    expect(bridgeVisualSpec('suspension')).toEqual(bridgeVisualSpec('suspension'));
  });
});
