import type { GridPoint, WorldState } from '../core/contracts';
import { indexOf, inBounds } from '../core/contracts';
import { EntityFactory } from '../entities/factory';

import type { ToolResult } from './tools';
import { ENERGY_BALANCE } from '../simulation/energy-balance';

export type RenewableKind = 'solar' | 'wind';
export const RENEWABLES = {
  solar: { type: 'solar-panel', cost: 700, capacity: ENERGY_BALANCE.solarGeneration, label: 'Solar array' },
  wind: { type: 'wind-turbine', cost: 1100, capacity: ENERGY_BALANCE.windGeneration, label: 'Wind turbine' },
} as const;

export const placeRenewable = (world: WorldState, point: GridPoint, kind: RenewableKind): ToolResult => {
  const definition = RENEWABLES[kind];
  if (!inBounds(point, world.width, world.height)) return { applied: false, cost: 0, reason: 'Outside city limits.', message: 'Outside city limits.', tiles: [] };
  const tile = world.tiles[indexOf(point, world.width)];
  const water = tile.terrain === 'river' || tile.terrain === 'lake' || tile.terrain === 'ocean';
  if (water || tile.terrain === 'mountain' || tile.road || tile.zone || tile.entityId) {
    const message = `${definition.label} needs one clear unzoned land block.`;
    return { applied: false, cost: 0, reason: message, message, tiles: [] };
  }

  if (world.money < definition.cost) return { applied: false, cost: 0, reason: 'Insufficient funds.', message: 'Insufficient funds.', tiles: [] };
  const entity = EntityFactory.create(world, definition.type, point);
  tile.entityId = entity.id;
  world.money -= definition.cost;
  return { applied: true, cost: definition.cost, message: `${definition.label} construction authorized.`, tiles: [point] };
};
