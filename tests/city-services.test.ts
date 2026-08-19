import { describe, expect, it } from 'vitest';
import type { GridPoint, WorldState } from '../src/core/contracts';
import {
  analyzeCityServices,
  DEFAULT_SERVICE_POLICY,
  type ServiceBudgets,
  type ServiceFacility,
  type ServiceKind,
} from '../src/simulation/city-services';
import { generateWorld } from '../src/world/generator';

const flatWorld = (width = 8, height = 3): WorldState => {
  const world = generateWorld(17, width, height);
  for (const tile of world.tiles) {
    tile.terrain = 'grass';
    tile.elevation = 1;
    tile.slope = 'none';
    tile.road = false;
    tile.zone = null;
    tile.entityId = null;
  }
  world.entities = [];
  world.population = 100;
  return world;
};

const tile = (world: WorldState, point: GridPoint) => world.tiles[point.y * world.width + point.x];
const zone = (world: WorldState, point: GridPoint) => { tile(world, point).zone = 'residential'; };
const road = (world: WorldState, ...points: GridPoint[]) => { for (const point of points) tile(world, point).road = true; };
const facility = (
  service: ServiceKind,
  tilePoint: GridPoint = { x: 0, y: 1 },
  overrides: Partial<ServiceFacility> = {},
): ServiceFacility => ({ id: `${service}-1`, service, tile: tilePoint, reach: 5, capacity: 100, monthlyCost: 100, ...overrides });
const budgets = (value: number): ServiceBudgets => ({ police: value, fire: value, health: value, education: value });

describe('municipal service coverage', () => {
  it('uses only cardinally connected roads and cannot jump disconnected road segments', () => {
    const world = flatWorld();
    zone(world, { x: 3, y: 0 });
    zone(world, { x: 6, y: 0 });
    road(world, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 });
    road(world, { x: 5, y: 1 }, { x: 6, y: 1 });

    const result = analyzeCityServices(world, [facility('police')]);

    expect(result.services.police.coveredTileIndices).toEqual([3]);
    expect(result.services.police.coveragePercent).toBe(50);
  });

  it('scales road reach, operational capacity, monthly cost, and outcomes with a 0-100 budget', () => {
    const world = flatWorld();
    zone(world, { x: 2, y: 0 });
    zone(world, { x: 6, y: 0 });
    road(world, ...[1, 2, 3, 4, 5, 6].map(x => ({ x, y: 1 })));
    const descriptor = facility('police');

    const full = analyzeCityServices(world, [descriptor], { ...DEFAULT_SERVICE_POLICY, budgets: budgets(100) });
    const reduced = analyzeCityServices(world, [descriptor], { ...DEFAULT_SERVICE_POLICY, budgets: budgets(40) });
    const closed = analyzeCityServices(world, [descriptor], { ...DEFAULT_SERVICE_POLICY, budgets: budgets(0) });

    expect(full.services.police.coveredTileIndices).toEqual([2, 6]);
    expect(reduced.services.police.coveredTileIndices).toEqual([2]);
    expect(reduced.services.police.operationalCapacity).toBe(40);
    expect(reduced.services.police.monthlyCost).toBe(40);
    expect(reduced.outcomes.crimeReduction).toBe(2);
    expect(closed.services.police.coveredTileIndices).toEqual([]);
    expect(closed.services.police.operationalCapacity).toBe(0);
    expect(closed.totalMonthlyCost).toBe(0);
  });

  it('deduplicates overlapping coverage while combining facility capacity and cost', () => {
    const world = flatWorld(5, 3);
    zone(world, { x: 2, y: 0 });
    road(world, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 });

    const result = analyzeCityServices(world, [
      facility('police', { x: 0, y: 1 }),
      facility('police', { x: 4, y: 1 }, { id: 'police-2' }),
    ]);

    expect(result.services.police.coveredTileIndices).toEqual([2]);
    expect(result.services.police.coveragePercent).toBe(100);
    expect(result.services.police.operationalCapacity).toBe(200);
    expect(result.services.police.monthlyCost).toBe(200);
  });

  it('caps outcomes when resident demand exceeds operational capacity', () => {
    const world = flatWorld(5, 3);
    world.population = 200;
    zone(world, { x: 2, y: 0 });
    road(world, { x: 1, y: 1 }, { x: 2, y: 1 });

    const result = analyzeCityServices(world, [facility('police')]);

    expect(result.services.police.demand).toBe(200);
    expect(result.services.police.capacityRatio).toBe(0.5);
    expect(result.services.police.effectiveness).toBe(0.5);
    expect(result.outcomes.crimeReduction).toBe(12.5);
  });

  it('calculates exact costs and distinct police, fire, health, and education outcomes', () => {
    const world = flatWorld(5, 3);
    zone(world, { x: 2, y: 0 });
    road(world, { x: 1, y: 1 }, { x: 2, y: 1 });
    const services: ServiceKind[] = ['police', 'fire', 'health', 'education'];
    const facilities = services.map((service, index) => facility(service, { x: 0, y: 1 }, {
      id: `${service}-1`, capacity: 100, monthlyCost: (index + 1) * 100,
    }));

    const result = analyzeCityServices(world, facilities);

    expect(result.totalMonthlyCost).toBe(1000);
    expect(result.outcomes).toEqual({
      crimeReduction: 25,
      fireRiskReduction: 30,
      healthImprovement: 20,
      educationImprovement: 15,
      happinessBonus: 10,
    });
  });

  it('is deterministic and does not mutate the world, policy, or facility descriptors', () => {
    const world = flatWorld(5, 3);
    zone(world, { x: 2, y: 0 });
    road(world, { x: 1, y: 1 }, { x: 2, y: 1 });
    const descriptors = [facility('health')];
    const policy = { budgets: { police: -5, fire: 150, health: 75, education: Number.NaN } };
    const worldBefore = structuredClone(world);
    const descriptorsBefore = structuredClone(descriptors);

    const first = analyzeCityServices(world, descriptors, policy);
    const second = analyzeCityServices(world, descriptors, policy);

    expect(first).toEqual(second);
    expect(first.policy.budgets).toEqual({ police: 0, fire: 100, health: 75, education: 100 });
    expect(world).toEqual(worldBefore);
    expect(descriptors).toEqual(descriptorsBefore);
    expect(Number.isNaN(policy.budgets.education)).toBe(true);
  });
});
