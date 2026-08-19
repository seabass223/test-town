import type { EntityState, GridPoint, WorldState } from '../core/contracts';
import { indexOf, inBounds } from '../core/contracts';
import { generationFor, powerBreakdown, powerDemandFor, type PowerBreakdown } from './energy-balance';

export interface PowerComponent {
  id: number;
  lineTiles: number[];
  touchesZonedDemand: boolean;
  generatorIds: string[];
  activeCapacity: number;
}
export interface PowerNetworkAnalysis {
  components: PowerComponent[];
  componentByLineTile: Map<number, number>;
  zoneComponentByTile: Map<number, number>;
  buildingComponentByEntity: Map<string, number>;
  activeCapacity: number;
}
export interface UnpoweredZoneGroup { tiles: GridPoint[]; anchor: GridPoint; }

const directions = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }] as const;
const neighbors = (world: WorldState, point: GridPoint) => directions
  .map(direction => ({ x: point.x + direction.x, y: point.y + direction.y }))
  .filter(candidate => inBounds(candidate, world.width, world.height));
const pointForIndex = (world: WorldState, tileIndex: number): GridPoint => ({ x: tileIndex % world.width, y: Math.floor(tileIndex / world.width) });
const componentIdsBeside = (world: WorldState, point: GridPoint, map: Map<number, number>) => [...new Set(neighbors(world, point)
  .map(candidate => map.get(indexOf(candidate, world.width)))
  .filter((id): id is number => id !== undefined))];
const componentIdsNear = (world: WorldState, point: GridPoint, map: Map<number, number>) => [...new Set([
  map.get(indexOf(point, world.width)), ...componentIdsBeside(world, point, map),
].filter((id): id is number => id !== undefined))];
const isGenerator = (entity: EntityState) => generationFor(entity.type) > 0;

export const analyzePowerNetwork = (world: WorldState): PowerNetworkAnalysis => {
  const componentByLineTile = new Map<number, number>();
  const components: PowerComponent[] = [];
  for (let start = 0; start < world.tiles.length; start++) {
    if (!world.tiles[start].power || componentByLineTile.has(start)) continue;
    const id = components.length, queue = [start], lineTiles: number[] = []; componentByLineTile.set(start, id);
    while (queue.length) {
      const current = queue.shift()!; lineTiles.push(current);
      for (const candidate of neighbors(world, pointForIndex(world, current))) {
        const candidateIndex = indexOf(candidate, world.width);
        if (world.tiles[candidateIndex].power && !componentByLineTile.has(candidateIndex)) { componentByLineTile.set(candidateIndex, id); queue.push(candidateIndex); }
      }
    }
    components.push({ id, lineTiles, touchesZonedDemand: false, generatorIds: [], activeCapacity: 0 });
  }
  world.tiles.forEach((tile, tileIndex) => {
    if (tile.zone !== 'residential' && tile.zone !== 'commercial') return;
    for (const id of componentIdsNear(world, pointForIndex(world, tileIndex), componentByLineTile)) components[id].touchesZonedDemand = true;
  });
  const conductiveEntities = new Map(world.entities
    .filter(entity => entity.progress >= 1 && entity.kind !== 'decoration' && !isGenerator(entity))
    .map(entity => [entity.id, entity]));
  const footprintByEntity = new Map<string, number[]>();
  world.tiles.forEach((tile, tileIndex) => {
    if (!tile.entityId || !conductiveEntities.has(tile.entityId)) return;
    const footprint = footprintByEntity.get(tile.entityId) ?? []; footprint.push(tileIndex); footprintByEntity.set(tile.entityId, footprint);
  });
  const pendingBuildingGroups: { entityIds: string[]; componentIds: number[] }[] = [];
  const remainingBuildings = new Set(footprintByEntity.keys());
  while (remainingBuildings.size) {
    const start = remainingBuildings.values().next().value as string;
    const queue = [start], entityIds: string[] = []; remainingBuildings.delete(start);
    while (queue.length) {
      const entityId = queue.shift()!; entityIds.push(entityId);
      for (const tileIndex of footprintByEntity.get(entityId) ?? []) for (const neighbor of neighbors(world, pointForIndex(world, tileIndex))) {
        const neighborId = world.tiles[indexOf(neighbor, world.width)].entityId;
        if (neighborId && remainingBuildings.delete(neighborId)) queue.push(neighborId);
      }
    }
    const componentIds = [...new Set(entityIds.flatMap(entityId => (footprintByEntity.get(entityId) ?? [])
      .flatMap(tileIndex => componentIdsNear(world, pointForIndex(world, tileIndex), componentByLineTile))))];
    componentIds.forEach(id => { components[id].touchesZonedDemand = true; });
    pendingBuildingGroups.push({ entityIds, componentIds });
  }
  for (const entity of world.entities.filter(entity => entity.progress >= 1 && isGenerator(entity))) {
    const ids = componentIdsNear(world, entity.tile, componentByLineTile);
    const id = ids.find(candidate => components[candidate].touchesZonedDemand) ?? ids[0];
    if (id === undefined) continue;
    components[id].generatorIds.push(entity.id);
  }
  for (const component of components) if (component.touchesZonedDemand) component.activeCapacity = component.generatorIds.reduce((sum, id) => sum + generationFor(world.entities.find(entity => entity.id === id)!.type), 0);
  const buildingComponentByEntity = new Map<string, number>();
  for (const group of pendingBuildingGroups) {
    const component = group.componentIds.map(id => components[id]).filter(candidate => candidate.activeCapacity > 0)
      .sort((a, b) => b.activeCapacity - a.activeCapacity || a.id - b.id)[0];
    if (component) group.entityIds.forEach(entityId => buildingComponentByEntity.set(entityId, component.id));
  }
  const zoneComponentByTile = new Map<number, number>();
  world.tiles.forEach((tile, tileIndex) => {
    if (tile.zone !== 'residential' && tile.zone !== 'commercial') return;
    const component = componentIdsNear(world, pointForIndex(world, tileIndex), componentByLineTile)
      .map(id => components[id]).filter(candidate => candidate.activeCapacity > 0)
      .sort((a, b) => b.activeCapacity - a.activeCapacity || a.id - b.id)[0];
    if (component) zoneComponentByTile.set(tileIndex, component.id);
  });
  return { components, componentByLineTile, zoneComponentByTile, buildingComponentByEntity, activeCapacity: components.reduce((sum, component) => sum + component.activeCapacity, 0) };
};

const activeComponentForTile = (world: WorldState, point: GridPoint, analysis: PowerNetworkAnalysis) => {
  const entityId = world.tiles[indexOf(point, world.width)].entityId;
  const buildingComponent = entityId ? analysis.buildingComponentByEntity.get(entityId) : undefined;
  if (buildingComponent !== undefined) return analysis.components[buildingComponent];
  const zonedComponent = analysis.zoneComponentByTile.get(indexOf(point, world.width));
  if (zonedComponent !== undefined) return analysis.components[zonedComponent];
  return componentIdsNear(world, point, analysis.componentByLineTile).map(id => analysis.components[id]).find(component => component.activeCapacity > 0);
};

export const isTilePowered = (world: WorldState, point: GridPoint, analysis = analyzePowerNetwork(world)) => Boolean(activeComponentForTile(world, point, analysis));

const componentForEntity = (world: WorldState, entity: EntityState, analysis: PowerNetworkAnalysis) => {
  const buildingComponent = analysis.buildingComponentByEntity.get(entity.id);
  return buildingComponent === undefined ? activeComponentForTile(world, entity.tile, analysis) : analysis.components[buildingComponent];
};

export const powerBreakdownForWorld = (world: WorldState, analysis = analyzePowerNetwork(world)): PowerBreakdown => {
  const connected: EntityState[] = [];
  for (const entity of world.entities) {
    if (isGenerator(entity)) {
      if (analysis.components.some(component => component.activeCapacity > 0 && component.generatorIds.includes(entity.id))) connected.push(entity);
    } else if (componentForEntity(world, entity, analysis)) connected.push(entity);
  }
  return powerBreakdown(connected);
};

export const componentSpareCapacity = (world: WorldState, point: GridPoint, analysis = analyzePowerNetwork(world)) => {
  const component = activeComponentForTile(world, point, analysis); if (!component) return 0;
  const demand = world.entities.reduce((sum, entity) => componentForEntity(world, entity, analysis)?.id === component.id ? sum + powerDemandFor(entity.type) : sum, 0);
  return component.activeCapacity - demand;
};

export const unpoweredZoneGroups = (world: WorldState): UnpoweredZoneGroup[] => {
  const analysis = analyzePowerNetwork(world), candidates = new Set<number>();
  world.tiles.forEach((tile, tileIndex) => { if ((tile.zone === 'residential' || tile.zone === 'commercial') && !isTilePowered(world, pointForIndex(world, tileIndex), analysis)) candidates.add(tileIndex); });
  const groups: UnpoweredZoneGroup[] = [];
  while (candidates.size) {
    const start = candidates.values().next().value as number, queue = [start], tiles: GridPoint[] = []; candidates.delete(start);
    while (queue.length) {
      const current = queue.shift()!, point = pointForIndex(world, current); tiles.push(point);
      for (const candidate of neighbors(world, point)) { const candidateIndex = indexOf(candidate, world.width); if (candidates.delete(candidateIndex)) queue.push(candidateIndex); }
    }
    const center = { x: tiles.reduce((sum, tile) => sum + tile.x, 0) / tiles.length, y: tiles.reduce((sum, tile) => sum + tile.y, 0) / tiles.length };
    const anchor = [...tiles].sort((a, b) => ((a.x - center.x) ** 2 + (a.y - center.y) ** 2) - ((b.x - center.x) ** 2 + (b.y - center.y) ** 2))[0];
    groups.push({ tiles, anchor });
  }
  return groups;
};
