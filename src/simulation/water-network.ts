import type { EntityState, GridPoint, WorldState } from '../core/contracts';
import { indexOf, inBounds } from '../core/contracts';
import { WATER_BALANCE, waterDemandCategoryFor, waterDemandFor } from './water-balance';

const WATER_TERRAIN = new Set(['river', 'lake', 'ocean']);
const cardinal = (point: GridPoint): GridPoint[] => [
  { x: point.x, y: point.y - 1 }, { x: point.x + 1, y: point.y },
  { x: point.x, y: point.y + 1 }, { x: point.x - 1, y: point.y },
];

const pointForIndex = (world: WorldState, tileIndex: number): GridPoint => ({ x: tileIndex % world.width, y: Math.floor(tileIndex / world.width) });

export interface WaterNetworkAnalysis {
  connectedPumps: ReadonlySet<string>;
  chargedTowers: ReadonlySet<string>;
  flowingPipeIndices: ReadonlySet<number>;
  flowDistanceByPipeIndex: ReadonlyMap<number, number>;
  suppliedEntities: ReadonlySet<string>;
  buildingCount: number;
  suppliedBuildingCount: number;
  coveragePercent: number;
  totalGeneration: number;
  totalDemand: number;
  totalConsumption: number;
  reserve: number;
  residentialDemand: number;
  commercialDemand: number;
  industrialDemand: number;
  otherDemand: number;
  residentialConsumption: number;
  commercialConsumption: number;
  industrialConsumption: number;
  otherConsumption: number;
}

export const orientWaterFlowEdge = (analysis: WaterNetworkAnalysis, a: number, b: number): readonly [number, number] => {
  const distanceA = analysis.flowDistanceByPipeIndex.get(a) ?? Number.POSITIVE_INFINITY;
  const distanceB = analysis.flowDistanceByPipeIndex.get(b) ?? Number.POSITIVE_INFINITY;
  if (distanceA < distanceB) return [a, b];
  if (distanceB < distanceA) return [b, a];
  return a <= b ? [a, b] : [b, a];
};

const occupiedIndices = (world: WorldState): Map<string, number[]> => {
  const result = new Map<string, number[]>();
  world.tiles.forEach((tile, tileIndex) => {
    if (!tile.entityId) return;
    const list = result.get(tile.entityId) ?? [];
    list.push(tileIndex); result.set(tile.entityId, list);
  });
  return result;
};

const completed = (entity: EntityState | undefined) => !!entity && entity.progress >= 1;
const componentTouchesFootprint = (world: WorldState, component: ReadonlySet<number>, indices: readonly number[]) => indices.some(tileIndex => {
  if (component.has(tileIndex)) return true;
  const point = { x: tileIndex % world.width, y: Math.floor(tileIndex / world.width) };
  return cardinal(point).some(neighbor => inBounds(neighbor, world.width, world.height) && component.has(indexOf(neighbor, world.width)));
});

export const analyzeWaterNetwork = (world: WorldState): WaterNetworkAnalysis => {
  const entities = new Map(world.entities.map(entity => [entity.id, entity]));
  const occupied = occupiedIndices(world);
  const pipeIndices = new Set<number>();
  world.tiles.forEach((tile, tileIndex) => { if (tile.pipe) pipeIndices.add(tileIndex); });
  const visited = new Set<number>();
  const connectedPumps = new Set<string>();
  const chargedTowers = new Set<string>();
  const flowingPipeIndices = new Set<number>();
  const flowDistanceByPipeIndex = new Map<number, number>();
  const distributingComponents: { pipeIndices: ReadonlySet<number>; capacity: number }[] = [];

  for (const seed of pipeIndices) {
    if (visited.has(seed)) continue;
    const component = new Set<number>();
    const queue = [seed]; visited.add(seed);
    while (queue.length) {
      const current = queue.shift()!; component.add(current);
      const point = { x: current % world.width, y: Math.floor(current / world.width) };
      for (const neighbor of cardinal(point)) {
        if (!inBounds(neighbor, world.width, world.height)) continue;
        const neighborIndex = indexOf(neighbor, world.width);
        if (!pipeIndices.has(neighborIndex) || visited.has(neighborIndex)) continue;
        visited.add(neighborIndex); queue.push(neighborIndex);
      }
    }

    const pumps: string[] = [];
    const towers: string[] = [];
    const hasNaturalWaterIntake = [...component].some(tileIndex => WATER_TERRAIN.has(world.tiles[tileIndex].terrain));
    for (const [entityId, indices] of occupied) {
      if (!componentTouchesFootprint(world, component, indices)) continue;
      const entity = entities.get(entityId);
      if (!completed(entity)) continue;
      if (entity!.type === 'water-pump') pumps.push(entityId);
      else if (entity!.type === 'water-tower') towers.push(entityId);
    }
    if (!hasNaturalWaterIntake || !pumps.length) continue;
    pumps.forEach(id => connectedPumps.add(id));
    component.forEach(tileIndex => flowingPipeIndices.add(tileIndex));
    const roots = [...new Set(pumps.flatMap(id => {
      const footprintIndices = occupied.get(id) ?? [];
      const direct = footprintIndices.filter(tileIndex => component.has(tileIndex));
      if (direct.length) return direct;
      return footprintIndices.flatMap(tileIndex => cardinal(pointForIndex(world, tileIndex))
        .filter(neighbor => inBounds(neighbor, world.width, world.height))
        .map(neighbor => indexOf(neighbor, world.width)).filter(candidate => component.has(candidate)));
    }))].sort((a, b) => a - b);
    const distanceQueue = [...roots];
    roots.forEach(tileIndex => flowDistanceByPipeIndex.set(tileIndex, 0));
    while (distanceQueue.length) {
      const current = distanceQueue.shift()!;
      const distance = flowDistanceByPipeIndex.get(current)!;
      for (const neighbor of cardinal(pointForIndex(world, current))) {
        if (!inBounds(neighbor, world.width, world.height)) continue;
        const neighborIndex = indexOf(neighbor, world.width);
        if (!component.has(neighborIndex) || flowDistanceByPipeIndex.has(neighborIndex)) continue;
        flowDistanceByPipeIndex.set(neighborIndex, distance + 1); distanceQueue.push(neighborIndex);
      }
    }
    if (!towers.length) continue;
    towers.forEach(id => chargedTowers.add(id));
    distributingComponents.push({ pipeIndices: component, capacity: pumps.length * WATER_BALANCE.pumpCapacity });
  }

  const suppliedEntities = new Set<string>();
  const consumers = world.entities.filter(entity => completed(entity) && entity.kind === 'building');
  const anchorIndex = (entity: EntityState) => Math.min(...(occupied.get(entity.id) ?? [indexOf(entity.tile, world.width)]));
  const orderedConsumers = [...consumers].sort((a, b) => anchorIndex(a) - anchorIndex(b) || a.id.localeCompare(b.id));
  let totalConsumption = 0;
  const consumptionByCategory = { residential: 0, commercial: 0, industrial: 0, other: 0 };
  for (const distribution of distributingComponents) {
    let remaining = distribution.capacity;
    for (const entity of orderedConsumers) {
      if (suppliedEntities.has(entity.id)) continue;
      const indices = occupied.get(entity.id) ?? [indexOf(entity.tile, world.width)];
      if (!componentTouchesFootprint(world, distribution.pipeIndices, indices)) continue;
      const demand = waterDemandFor(entity.type);
      if (demand > remaining) continue;
      remaining -= demand;
      totalConsumption += demand;
      consumptionByCategory[waterDemandCategoryFor(entity)] += demand;
      suppliedEntities.add(entity.id);
    }
  }
  const buildingCount = consumers.length;
  const suppliedBuildingCount = [...suppliedEntities].filter(id => entities.get(id)?.kind === 'building').length;
  const demandByCategory = { residential: 0, commercial: 0, industrial: 0, other: 0 };
  for (const entity of consumers) demandByCategory[waterDemandCategoryFor(entity)] += waterDemandFor(entity.type);
  const totalDemand = Object.values(demandByCategory).reduce((sum, demand) => sum + demand, 0);
  const totalGeneration = connectedPumps.size * WATER_BALANCE.pumpCapacity;
  return {
    connectedPumps, chargedTowers, flowingPipeIndices, flowDistanceByPipeIndex, suppliedEntities,
    buildingCount, suppliedBuildingCount,
    coveragePercent: buildingCount ? Math.round(suppliedBuildingCount / buildingCount * 100) : 0,
    totalGeneration, totalDemand, totalConsumption, reserve: totalGeneration - totalConsumption,
    residentialDemand: demandByCategory.residential,
    commercialDemand: demandByCategory.commercial,
    industrialDemand: demandByCategory.industrial,
    otherDemand: demandByCategory.other,
    residentialConsumption: consumptionByCategory.residential,
    commercialConsumption: consumptionByCategory.commercial,
    industrialConsumption: consumptionByCategory.industrial,
    otherConsumption: consumptionByCategory.other,
  };
};
