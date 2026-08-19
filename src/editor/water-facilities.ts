import type { GridPoint, WorldState } from '../core/contracts';
import { indexOf, inBounds } from '../core/contracts';
import { getBuildingDefinition } from '../entities/definitions';
import { EntityFactory } from '../entities/factory';
import type { ToolResult } from './tools';

export type WaterFacilityKind = 'water-pump' | 'water-tower';

const footprint = (point: GridPoint, kind: WaterFacilityKind): GridPoint[] => {
  const definition = getBuildingDefinition(kind)!;
  const result: GridPoint[] = [];
  for (let y = 0; y < definition.footprint.height; y++) for (let x = 0; x < definition.footprint.width; x++) result.push({ x: point.x + x, y: point.y + y });
  return result;
};

const rejected = (message: string): ToolResult => ({ applied: false, cost: 0, reason: message, message, tiles: [] });

export const placeWaterFacility = (world: WorldState, point: GridPoint, kind: WaterFacilityKind): ToolResult => {
  const definition = getBuildingDefinition(kind)!;
  const points = footprint(point, kind);
  if (points.some(candidate => !inBounds(candidate, world.width, world.height))) return rejected('The full facility footprint must be inside city limits.');
  const baseElevation = world.tiles[indexOf(points[0], world.width)].elevation;
  const blocked = points.some(candidate => {
    const tile = world.tiles[indexOf(candidate, world.width)];
    return !['grass', 'beach'].includes(tile.terrain) || tile.elevation !== baseElevation || tile.slope !== 'none' || tile.entityId !== null || tile.zone !== null || tile.road || tile.rail || tile.power;
  });
  if (blocked) return rejected(`${definition.label} needs a clear, level ${definition.footprint.width}×${definition.footprint.height} site.`);
  if (world.money < definition.cost) return rejected('Insufficient funds.');
  const entity = EntityFactory.create(world, kind, point);
  for (const candidate of points) world.tiles[indexOf(candidate, world.width)].entityId = entity.id;
  world.money -= definition.cost;
  return { applied: true, cost: definition.cost, message: `${definition.label} construction authorized.`, tiles: points };
};
