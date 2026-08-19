import type { WorldState } from '../core/contracts';
import { indexOf, inBounds } from '../core/contracts';
import { normalizedTaxRates } from './urban-economy';

const KEY = 'sim-city-95-save-v1';

export class SaveRepository {
  save(world: WorldState) { localStorage.setItem(KEY, JSON.stringify({ version: 1, world })); }

  load(): WorldState | null {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { version?: number; world?: WorldState };
      if (parsed.version !== 1 || !parsed.world || !Array.isArray(parsed.world.tiles)) return null;
      parsed.world.population ??= 0;
      parsed.world.jobs ??= 0;
      parsed.world.happiness ??= 50;
      parsed.world.powerCapacity ??= 0;
      parsed.world.powerDemand ??= 0;
      parsed.world.powerHistory ??= [];
      parsed.world.rawMaterials ??= 0;
      parsed.world.finishedGoods ??= 0;
      parsed.world.experience ??= 0;
      parsed.world.pollution ??= 0;
      parsed.world.residentialDemand ??= 0;
      parsed.world.commercialDemand ??= 0;
      parsed.world.industrialDemand ??= 0;
      parsed.world.landValue ??= 0;
      parsed.world.taxRates = normalizedTaxRates(parsed.world.taxRates);
      parsed.world.monthlyTaxIncome ??= 0;
      parsed.world.serviceBudgets = {
        police: parsed.world.serviceBudgets?.police ?? 100,
        fire: parsed.world.serviceBudgets?.fire ?? 100,
        health: parsed.world.serviceBudgets?.health ?? 100,
        education: parsed.world.serviceBudgets?.education ?? 100,
      };
      const saveTick = Number.isFinite(parsed.world.tick) ? parsed.world.tick : 0;
      const worldForMigration = parsed.world;
      const rawDisasterState = (parsed.world.disasterState ?? {}) as Partial<WorldState['disasterState']>;
      const rawIncidents = Array.isArray(rawDisasterState.incidents) ? rawDisasterState.incidents : [];
      parsed.world.disasterState = {
        lastTick: Number.isFinite(rawDisasterState.lastTick) ? rawDisasterState.lastTick! : saveTick,
        incidents: rawIncidents.map(raw => {
          const incident = raw as Partial<WorldState['disasterState']['incidents'][number]>;
          const origin = incident.origin && Number.isFinite(incident.origin.x) && Number.isFinite(incident.origin.y)
            ? { x: incident.origin.x, y: incident.origin.y } : { x: 0, y: 0 };
          const affected = Array.isArray(incident.affected) && incident.affected.length
            ? incident.affected.map(point => ({ x: point.x, y: point.y })) : [{ ...origin }];
          const currentOwners = [...new Set([origin, ...affected].flatMap(point => {
            if (!inBounds(point, worldForMigration.width, worldForMigration.height)) return [];
            const id = worldForMigration.tiles[indexOf(point, worldForMigration.width)]?.entityId;
            return id ? [id] : [];
          }))];
          return {
            id: typeof incident.id === 'string' ? incident.id : `legacy-incident-${saveTick}-${origin.x},${origin.y}`,
            kind: incident.kind ?? 'fire', origin, affected,
            affectedEntityIds: Array.isArray(incident.affectedEntityIds) ? [...incident.affectedEntityIds] : currentOwners,
            startedTick: Number.isFinite(incident.startedTick) ? incident.startedTick! : saveTick,
            updatedTick: Number.isFinite(incident.updatedTick) ? incident.updatedTick! : saveTick,
            status: incident.status ?? 'active',
            damage: Number.isFinite(incident.damage) ? Math.max(0, Math.min(100, incident.damage!)) : 0,
          };
        }),
      };
      const rawDisasterStats = (parsed.world.disasterStats ?? {}) as Partial<WorldState['disasterStats']>;
      parsed.world.disasterStats = {
        survived: Number.isFinite(rawDisasterStats.survived) ? rawDisasterStats.survived! : 0,
        populationLost: Number.isFinite(rawDisasterStats.populationLost) ? rawDisasterStats.populationLost! : 0,
        longestRecoveryMonths: Number.isFinite(rawDisasterStats.longestRecoveryMonths) ? rawDisasterStats.longestRecoveryMonths! : 0,
      };
      parsed.world.monthsWithPowerReserve ??= 0;
      parsed.world.powerHistory = parsed.world.powerHistory.map(sample => ({ ...sample, totalDemand: sample.totalDemand ?? sample.residential + sample.commercial }));
      for (const tile of parsed.world.tiles) {
        tile.bridge ??= null;
        tile.pipe ??= false;
        tile.rail ??= false;
        tile.railStation ??= false;
      }
      for (const tower of parsed.world.entities.filter(entity => entity.type === 'water-tower')) {
        if (!inBounds(tower.tile, parsed.world.width, parsed.world.height)) continue;
        const anchorIndex = indexOf(tower.tile, parsed.world.width);
        parsed.world.tiles.forEach((tile, tileIndex) => {
          if (tile.entityId === tower.id && tileIndex !== anchorIndex) tile.entityId = null;
        });
        parsed.world.tiles[anchorIndex].entityId = tower.id;
      }
      return parsed.world;
    } catch { return null; }
  }

  clear() { localStorage.removeItem(KEY); }
}
