import type { EntityKind, EntityState, GridPoint, WorldState } from '../core/contracts';
import { getBuildingDefinition } from './definitions';

export interface EntityFactoryOptions {
  id?: string;
  progress?: number;
  upkeep?: number;
  income?: number;
}

export class EntityFactory {
  static create(world: WorldState, type: string, tile: GridPoint, options: EntityFactoryOptions = {}): EntityState {
    const definition = getBuildingDefinition(type);
    if (!definition) throw new Error(`Unknown entity type: ${type}`);
    let id = options.id;
    if (!id) {
      let suffix = 0;
      do id = `${type}-${world.tick}-${suffix++}`;
      while (world.entities.some(entity => entity.id === id));
    }
    const entity: EntityState = {
      id,
      kind: definition.kind,
      type,
      tile,
      progress: options.progress ?? 0,
      upkeep: options.upkeep ?? definition.upkeep,
      income: options.income ?? definition.income,
    };
    world.entities.push(entity);
    return entity;
  }

  static createDetached(type: string, tile: GridPoint, options: EntityFactoryOptions = {}): EntityState {
    const scratch: WorldState = { seed: 0, width: 0, height: 0, tiles: [], money: 0, population: 0, jobs: 0, happiness: 50, powerCapacity: 0, powerDemand: 0, powerHistory: [], rawMaterials: 0, finishedGoods: 0, experience: 0, pollution: 0, residentialDemand: 0, commercialDemand: 0, industrialDemand: 0, landValue: 0, taxRates: { residential: 9, commercial: 9, industrial: 9 }, monthlyTaxIncome: 0, serviceBudgets: { police: 100, fire: 100, health: 100, education: 100 }, disasterState: { lastTick: 0, incidents: [] }, disasterStats: { survived: 0, populationLost: 0, longestRecoveryMonths: 0 }, monthsWithPowerReserve: 0, tick: 0, year: 1995, month: 1, entities: [] };
    return this.create(scratch, type, tile, options);
  }

  static isKind(type: string, kind: EntityKind) {
    return getBuildingDefinition(type)?.kind === kind;
  }
}
