import type { GridPoint, WorldState } from '../core/contracts';
import { indexOf, inBounds } from '../core/contracts';
import { EntityFactory } from '../entities/factory';
import { isRoadAccessible } from '../simulation/simulation';
import type { ToolResult } from './tools';

export const SCHOOL_COST = 1000;
export const SCHOOL_UNLOCK_POPULATION = 16;
export type CivicServiceKind = 'police' | 'fire' | 'clinic';
export const CIVIC_SERVICE_SPECS: Readonly<Record<CivicServiceKind, { type: string; cost: number; unlock: number; label: string }>> = {
  police: { type: 'police-station', cost: 1500, unlock: 60, label: 'District safety office' },
  fire: { type: 'fire-station', cost: 1200, unlock: 40, label: 'Engine house' },
  clinic: { type: 'clinic', cost: 1800, unlock: 80, label: 'Community clinic' },
};
export const canBuildSchool = (world: WorldState) => world.population >= SCHOOL_UNLOCK_POPULATION;

export const placeSchool = (world: WorldState, point: GridPoint): ToolResult => {
  if (!canBuildSchool(world)) {
    const message = `School unlocks at ${SCHOOL_UNLOCK_POPULATION} residents.`;
    return { applied: false, cost: 0, reason: message, message, tiles: [] };
  }
  if (!inBounds(point, world.width, world.height)) return { applied: false, cost: 0, reason: 'Outside city limits.', message: 'Outside city limits.', tiles: [] };
  const tile = world.tiles[indexOf(point, world.width)];
  if (tile.zone !== 'residential' || tile.entityId) {
    const message = 'Schools need an empty residential-zoned tile.';
    return { applied: false, cost: 0, reason: message, message, tiles: [] };
  }
  if (!isRoadAccessible(world, point, 2)) {
    const message = 'Schools need a road within two tiles.';
    return { applied: false, cost: 0, reason: message, message, tiles: [] };
  }
  if (world.money < SCHOOL_COST) return { applied: false, cost: 0, reason: 'Insufficient funds.', message: 'Insufficient funds.', tiles: [] };
  const entity = EntityFactory.create(world, 'school', point);
  tile.entityId = entity.id;
  world.money -= SCHOOL_COST;
  return { applied: true, cost: SCHOOL_COST, message: 'Neighborhood school construction authorized.', tiles: [point] };
};

export const canBuildCivicService = (world: WorldState, kind: CivicServiceKind) => world.population >= CIVIC_SERVICE_SPECS[kind].unlock;

export const placeCivicService = (world: WorldState, point: GridPoint, kind: CivicServiceKind): ToolResult => {
  const spec = CIVIC_SERVICE_SPECS[kind];
  if (!canBuildCivicService(world, kind)) {
    const message = `${spec.label} unlocks at ${spec.unlock} residents.`;
    return { applied: false, cost: 0, reason: message, message, tiles: [] };
  }
  if (!inBounds(point, world.width, world.height)) return { applied: false, cost: 0, reason: 'Outside city limits.', message: 'Outside city limits.', tiles: [] };
  const tile = world.tiles[indexOf(point, world.width)];
  if (tile.terrain !== 'grass' || tile.entityId || tile.zone || tile.road || tile.rail) {
    const message = `${spec.label} needs a clear grass tile.`;
    return { applied: false, cost: 0, reason: message, message, tiles: [] };
  }
  if (!isRoadAccessible(world, point, 1)) {
    const message = `${spec.label} needs an adjacent road.`;
    return { applied: false, cost: 0, reason: message, message, tiles: [] };
  }
  if (world.money < spec.cost) return { applied: false, cost: 0, reason: 'Insufficient funds.', message: 'Insufficient funds.', tiles: [] };
  const entity = EntityFactory.create(world, spec.type, point);
  tile.entityId = entity.id; world.money -= spec.cost;
  return { applied: true, cost: spec.cost, message: `${spec.label} construction authorized.`, tiles: [point] };
};
