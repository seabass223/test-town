import type { GridPoint, WorldState } from '../core/contracts';
import { indexOf, inBounds } from '../core/contracts';
import { getBuildingDefinition } from '../entities/definitions';
import { componentSpareCapacity, isTilePowered } from '../simulation/power-network';
import { powerDemandFor } from '../simulation/energy-balance';

export interface BuildingUpgradeResult {
  applied: boolean;
  message: string;
  coins?: number;
  goods?: number;
  experience?: number;
  type?: string;
}

const UPGRADES: Record<string, { type: string; coins: number; goods: number; experience: number; requiredExperience: number }> = {
  'residential-starter': { type: 'residential-townhouse', coins: 250, goods: 2, experience: 5, requiredExperience: 0 },
  'residential-townhouse': { type: 'residential-apartment', coins: 500, goods: 4, experience: 10, requiredExperience: 5 },
  'commercial-lowrise': { type: 'commercial-tower', coins: 350, goods: 3, experience: 4, requiredExperience: 0 },
};

export const canUpgradeBuildings = (world: WorldState) => world.entities.some(entity => entity.type === 'industrial-starter' && entity.progress >= 1);

export const upgradeBuilding = (world: WorldState, point: GridPoint): BuildingUpgradeResult => {
  if (!inBounds(point, world.width, world.height)) return { applied: false, message: 'Select a completed building to upgrade.' };
  const tile = world.tiles[indexOf(point, world.width)];
  const entity = world.entities.find(candidate => candidate.id === tile.entityId);
  if (!entity || entity.progress < 1) return { applied: false, message: 'Select a completed building to upgrade.' };
  const upgrade = UPGRADES[entity.type];
  if (!upgrade) return { applied: false, message: 'This building is already at its current maximum tier.' };
  if (!canUpgradeBuildings(world)) return { applied: false, message: 'Complete a powered factory to unlock building upgrades.' };
  if (!isTilePowered(world, point)) return { applied: false, message: 'Restore electricity before upgrading this building.' };
  const addedDemand = Math.max(0, powerDemandFor(upgrade.type) - powerDemandFor(entity.type));
  if (componentSpareCapacity(world, point) < addedDemand) return { applied: false, message: `Grid needs ${addedDemand} more kWh/tick for this upgrade.` };
  if (world.experience < upgrade.requiredExperience) return { applied: false, message: `Requires ${upgrade.requiredExperience} XP.` };
  if (world.finishedGoods < upgrade.goods) return { applied: false, message: `Requires ${upgrade.goods} finished goods.` };
  if (world.money < upgrade.coins) return { applied: false, message: `Requires $${upgrade.coins.toLocaleString()}.` };
  const definition = getBuildingDefinition(upgrade.type);
  world.money -= upgrade.coins;
  world.finishedGoods -= upgrade.goods;
  world.experience += upgrade.experience;
  entity.type = upgrade.type;
  entity.upkeep = definition.upkeep;
  entity.income = definition.income;
  return { applied: true, message: `${definition.label} upgraded: -$${upgrade.coins.toLocaleString()}, -${upgrade.goods} goods, +${upgrade.experience} XP.`, coins: upgrade.coins, goods: upgrade.goods, experience: upgrade.experience, type: upgrade.type };
};