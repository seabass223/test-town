import { describe, expect, it } from 'vitest';
import { EntityFactory } from '../src/entities/factory';
import { placeWaterFacility } from '../src/editor/water-facilities';
import { placeTileTool } from '../src/editor/tools';
import { analyzeWaterNetwork, orientWaterFlowEdge } from '../src/simulation/water-network';
import { generateWorld } from '../src/world/generator';

const flatWorld = () => {
  const world = generateWorld(808, 12, 12);
  for (const tile of world.tiles) {
    tile.terrain = 'grass'; tile.elevation = 1; tile.slope = 'none'; tile.road = false;
    tile.rail = false; tile.zone = null; tile.entityId = null; tile.power = false; tile.pipe = false;
  }
  for (let y = 0; y < world.height; y++) world.tiles[y * world.width].terrain = 'lake';
  return world;
};

const occupy = (world: ReturnType<typeof flatWorld>, id: string, points: readonly { x: number; y: number }[]) => {
  for (const point of points) world.tiles[point.y * world.width + point.x].entityId = id;
};

describe('municipal water network', () => {
  it('flows from a natural-water intake to a completed inland pump before any tower is connected', () => {
    const world = flatWorld();
    const pump = EntityFactory.create(world, 'water-pump', { x: 3, y: 2 }, { progress: 1 }); occupy(world, pump.id, [{ x: 3, y: 2 }]);
    const house = EntityFactory.create(world, 'residential-starter', { x: 5, y: 2 }, { progress: 1 }); occupy(world, house.id, [{ x: 5, y: 2 }]);
    for (let x = 0; x <= 3; x++) world.tiles[2 * world.width + x].pipe = true;

    const analysis = analyzeWaterNetwork(world);
    expect(analysis.connectedPumps.has(pump.id)).toBe(true);
    expect(analysis.flowingPipeIndices.size).toBe(4);
    expect([...analysis.flowDistanceByPipeIndex.entries()].sort((a, b) => a[0] - b[0])).toEqual([
      [2 * world.width, 3], [2 * world.width + 1, 2], [2 * world.width + 2, 1], [2 * world.width + 3, 0],
    ]);
    expect(orientWaterFlowEdge(analysis, 2 * world.width + 2, 2 * world.width + 3)).toEqual([2 * world.width + 3, 2 * world.width + 2]);
    expect(orientWaterFlowEdge(analysis, 2 * world.width, 2 * world.width + 1)).toEqual([2 * world.width + 1, 2 * world.width]);
    expect(analysis.chargedTowers.size).toBe(0);
    expect(analysis.suppliedEntities.has(house.id)).toBe(false);
  });

  it('requires intake and pump for flow, then a completed tower for building supply', () => {
    const world = flatWorld();
    const pump = EntityFactory.create(world, 'water-pump', { x: 3, y: 2 }, { progress: 1 }); occupy(world, pump.id, [{ x: 3, y: 2 }]);
    const tower = EntityFactory.create(world, 'water-tower', { x: 5, y: 2 }, { progress: 1 }); occupy(world, tower.id, [{ x: 5, y: 2 }]);
    const house = EntityFactory.create(world, 'residential-starter', { x: 8, y: 2 }, { progress: 1 }); occupy(world, house.id, [{ x: 8, y: 2 }]);
    for (let x = 0; x <= 8; x++) world.tiles[2 * world.width + x].pipe = true;

    const active = analyzeWaterNetwork(world);
    expect(active.connectedPumps.has(pump.id)).toBe(true);
    expect(active.chargedTowers.has(tower.id)).toBe(true);
    expect(active.suppliedEntities.has(house.id)).toBe(true);
    expect(active.flowingPipeIndices.size).toBe(9);

    world.tiles[2 * world.width].pipe = false;
    const withoutIntake = analyzeWaterNetwork(world);
    expect(withoutIntake.flowingPipeIndices.size).toBe(0);
    expect(withoutIntake.connectedPumps.has(pump.id)).toBe(false);

    world.tiles[2 * world.width].pipe = true;
    tower.progress = .5;
    const withoutCompletedTower = analyzeWaterNetwork(world);
    expect(withoutCompletedTower.flowingPipeIndices.size).toBe(9);
    expect(withoutCompletedTower.connectedPumps.has(pump.id)).toBe(true);
    expect(withoutCompletedTower.chargedTowers.has(tower.id)).toBe(false);
    expect(withoutCompletedTower.suppliedEntities.has(house.id)).toBe(false);
  });

  it('allocates finite pump capacity in stable tile order and reports sector demand', () => {
    const world = flatWorld();
    const pump = EntityFactory.create(world, 'water-pump', { x: 1, y: 2 }, { progress: 1 }); occupy(world, pump.id, [{ x: 1, y: 2 }]);
    const tower = EntityFactory.create(world, 'water-tower', { x: 11, y: 2 }, { progress: 1 }); occupy(world, tower.id, [{ x: 11, y: 2 }]);
    for (let x = 0; x < world.width; x++) world.tiles[2 * world.width + x].pipe = true;
    const consumers = Array.from({ length: 9 }, (_, index) => {
      const type = index < 7 ? 'residential-apartment' : 'residential-starter';
      const entity = EntityFactory.create(world, type, { x: index + 2, y: 3 }, { progress: 1 });
      occupy(world, entity.id, [entity.tile]);
      return entity;
    });

    const first = analyzeWaterNetwork(world);
    expect(first.totalGeneration).toBe(120);
    expect(first.totalDemand).toBe(128);
    expect(first.totalConsumption).toBe(120);
    expect(first.reserve).toBe(0);
    expect(first.residentialDemand).toBe(128);
    expect(first.commercialDemand).toBe(0);
    expect(first.industrialDemand).toBe(0);
    expect(first.otherDemand).toBe(0);
    expect(first.residentialConsumption).toBe(120);
    expect(first.commercialConsumption).toBe(0);
    expect(first.industrialConsumption).toBe(0);
    expect(first.otherConsumption).toBe(0);
    expect(first.suppliedBuildingCount).toBe(8);
    expect(first.coveragePercent).toBe(89);
    expect(first.suppliedEntities.has(consumers[7].id)).toBe(true);
    expect(first.suppliedEntities.has(consumers[8].id)).toBe(false);

    world.entities.reverse();
    const reordered = analyzeWaterNetwork(world);
    expect([...reordered.suppliedEntities].sort()).toEqual([...first.suppliedEntities].sort());
  });

  it('does not share spare capacity between separate wet components', () => {
    const world = flatWorld();
    for (const y of [2, 7]) {
      const pump = EntityFactory.create(world, 'water-pump', { x: 1, y }, { progress: 1 }); occupy(world, pump.id, [pump.tile]);
      const tower = EntityFactory.create(world, 'water-tower', { x: 6, y }, { progress: 1 }); occupy(world, tower.id, [tower.tile]);
      for (let x = 0; x <= 6; x++) world.tiles[y * world.width + x].pipe = true;
    }
    const consumers = Array.from({ length: 4 }, (_, index) => {
      const entity = EntityFactory.create(world, 'commercial-slate-tower', { x: index + 2, y: 3 }, { progress: 1 });
      occupy(world, entity.id, [entity.tile]);
      return entity;
    });

    const analysis = analyzeWaterNetwork(world);
    expect(analysis.totalGeneration).toBe(240);
    expect(analysis.totalDemand).toBe(128);
    expect(analysis.totalConsumption).toBe(96);
    expect(analysis.reserve).toBe(144);
    expect(analysis.commercialDemand).toBe(128);
    expect(analysis.commercialConsumption).toBe(96);
    expect(analysis.suppliedBuildingCount).toBe(3);
    expect(analysis.suppliedEntities.has(consumers[3].id)).toBe(false);
  });

  it('reports industrial and civic demand while excluding unfinished buildings', () => {
    const world = flatWorld();
    const pump = EntityFactory.create(world, 'water-pump', { x: 1, y: 5 }, { progress: 1 }); occupy(world, pump.id, [pump.tile]);
    const tower = EntityFactory.create(world, 'water-tower', { x: 7, y: 5 }, { progress: 1 }); occupy(world, tower.id, [tower.tile]);
    for (let x = 0; x <= 7; x++) world.tiles[5 * world.width + x].pipe = true;
    for (const [x, type, progress] of [[2, 'industrial-starter', 1], [3, 'clinic', 1], [4, 'residential-starter', .5]] as const) {
      const entity = EntityFactory.create(world, type, { x, y: 6 }, { progress }); occupy(world, entity.id, [entity.tile]);
    }

    const analysis = analyzeWaterNetwork(world);
    expect(analysis.industrialDemand).toBe(20);
    expect(analysis.otherDemand).toBe(18);
    expect(analysis.residentialDemand).toBe(0);
    expect(analysis.totalDemand).toBe(38);
    expect(analysis.totalConsumption).toBe(38);
  });

  it('leaves disconnected pipe branches gray and unsupplied', () => {
    const world = flatWorld();
    const pump = EntityFactory.create(world, 'water-pump', { x: 1, y: 4 }, { progress: 1 }); occupy(world, pump.id, [{ x: 1, y: 4 }]);
    const tower = EntityFactory.create(world, 'water-tower', { x: 3, y: 4 }, { progress: 1 }); occupy(world, tower.id, [{ x: 3, y: 4 }]);
    for (let x = 0; x <= 4; x++) world.tiles[4 * world.width + x].pipe = true;
    world.tiles[9 * world.width + 9].pipe = true;
    const analysis = analyzeWaterNetwork(world);
    expect(analysis.flowingPipeIndices.has(9 * world.width + 9)).toBe(false);
    expect(analysis.flowingPipeIndices.has(4 * world.width + 2)).toBe(true);
  });

  it('connects facilities when a pipe terminates cardinally beside their footprint', () => {
    const world = flatWorld();
    const pump = EntityFactory.create(world, 'water-pump', { x: 1, y: 8 }, { progress: 1 }); occupy(world, pump.id, [{ x: 1, y: 8 }]);
    const tower = EntityFactory.create(world, 'water-tower', { x: 5, y: 8 }, { progress: 1 }); occupy(world, tower.id, [{ x: 5, y: 8 }]);
    for (let x = 0; x <= 4; x++) world.tiles[8 * world.width + x].pipe = true;
    const analysis = analyzeWaterNetwork(world);
    expect(analysis.connectedPumps.has(pump.id)).toBe(true);
    expect(analysis.chargedTowers.has(tower.id)).toBe(true);
    expect(analysis.flowingPipeIndices.size).toBe(5);
  });

  it('places a pump on any clear land site and reserves one compact tower tile', () => {
    const world = flatWorld();
    const pump = placeWaterFacility(world, { x: 6, y: 6 }, 'water-pump');
    expect(pump.applied).toBe(true);
    world.tiles[6 * world.width + 4].entityId = 'neighboring-building';
    const tower = placeWaterFacility(world, { x: 3, y: 6 }, 'water-tower');
    expect(tower.applied).toBe(true);
    const towerId = world.tiles[6 * world.width + 3].entityId;
    expect(tower.tiles).toEqual([{ x: 3, y: 6 }]);
    expect(towerId).toBeTruthy();
    expect(world.tiles[6 * world.width + 4].entityId).toBe('neighboring-building');
  });

  it('demolishes a compact tower from its occupied tile', () => {
    const world = flatWorld();
    placeWaterFacility(world, { x: 4, y: 4 }, 'water-tower');
    const towerId = world.tiles[4 * world.width + 4].entityId;
    expect(placeTileTool(world, [{ x: 4, y: 4 }], 'delete').applied).toBe(true);
    expect(world.entities.some(entity => entity.id === towerId)).toBe(false);
    expect(world.tiles.every(tile => tile.entityId !== towerId)).toBe(true);
  });
});
