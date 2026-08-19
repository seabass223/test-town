import type { GridPoint, Tile, WorldState, ZoneKind } from '../core/contracts';
import { indexOf, inBounds } from '../core/contracts';
import { EntityFactory } from '../entities/factory';
import { commercialTypeFor } from '../rendering/building-geometry';
import { generationFor, powerDemandFor } from './energy-balance';
import { analyzePowerNetwork, componentSpareCapacity, isTilePowered, powerBreakdownForWorld } from './power-network';
import { COMMERCIAL_JOBS_PER_BLOCK, INDUSTRIAL_JOBS_PER_BLOCK, residentsFor } from './economy-balance';
import { calculateLandValue, calculateRCIDemand, monthlyTaxIncome, normalizedTaxRates } from './urban-economy';
import { analyzeCityServices, type CityServicesAnalysis } from './city-services';
import { isServiceFacilityType, SERVICE_FACILITY_SPECS, type ServiceFacilityType } from './service-facilities';
import { advanceDisasters, type DisasterEvent, type DisasterTile } from './disasters';
import { longestIndividualRecoveryMonths } from './disaster-statistics';
import { evaluateProgression, type ProgressionSnapshot } from './progression';
import { analyzeWaterNetwork, type WaterNetworkAnalysis } from './water-network';

export interface SimulationStatus { running: boolean; speed: 1 | 2 | 3; message: string; }

const COSTS: Record<string, number> = { road: 80, rail: 220, power: 45, water: 35, 'water-pump': 650, 'water-tower': 1400, residential: 120, commercial: 180, industrial: 160, school: 1000, police: 1500, fire: 1200, clinic: 1800, solar: 700, wind: 1100, utility: 900, 'bulldoze-up': 30, 'bulldoze-down': 30, 'bulldoze-level': 30 };
const waterTerrain = (tile: Tile) => tile.terrain === 'river' || tile.terrain === 'lake' || tile.terrain === 'ocean';
const developableTerrain = (tile: Tile) => !waterTerrain(tile) && tile.terrain !== 'mountain';
const FACTORY_RAW_MATERIALS_PER_MONTH = 2;
const FACTORY_POLLUTION = 6;



/** Manhattan road access: a building may be at most `distance` grid spaces from a road. */
export const isRoadAccessible = (world: WorldState, point: GridPoint, distance = 2): boolean => {
  for (let dy = -distance; dy <= distance; dy++) for (let dx = -distance; dx <= distance; dx++) {
    if (Math.abs(dx) + Math.abs(dy) > distance) continue;
    const candidate = { x: point.x + dx, y: point.y + dy };
    if (inBounds(candidate, world.width, world.height) && world.tiles[indexOf(candidate, world.width)].road) return true;
  }
  return false;
};

export class Simulation {
  readonly status: SimulationStatus = { running: false, speed: 1, message: 'Welcome to Test Town.' };
  private accumulator = 0;
  private cityServices!: CityServicesAnalysis;
  private disasterEvents: DisasterEvent[] = [];

  constructor(private world: WorldState) { this.initializeMetrics(); this.refreshMetrics(); this.recordPowerHistory(); }
  setWorld(world: WorldState) { this.world = world; this.initializeMetrics(); this.refreshMetrics(); this.recordPowerHistory(); this.accumulator = 0; }
  setRunning(value: boolean) { this.status.running = value; }
  toggle() { this.status.running = !this.status.running; }
  setSpeed(speed: 1 | 2 | 3) { this.status.speed = speed; }
  recalculate() { this.refreshMetrics(); this.recordPowerHistory(); }
  setServiceBudget(kind: keyof WorldState['serviceBudgets'], value: number) { this.world.serviceBudgets[kind] = Math.max(0, Math.min(100, Math.round(value))); this.refreshMetrics(); }
  getCityServicesAnalysis() { return this.cityServices; }
  getWaterNetworkAnalysis(): WaterNetworkAnalysis { return analyzeWaterNetwork(this.world); }
  getDisasterEvents() { return [...this.disasterEvents]; }
  getProgressionSnapshot(): ProgressionSnapshot {
    const water = analyzeWaterNetwork(this.world);
    return evaluateProgression(this.world, { services: {
      powerCoverage: this.world.powerDemand === 0 ? 1 : Math.min(1, this.world.powerCapacity / this.world.powerDemand),
      waterCoverage: water.buildingCount === 0 ? 1 : water.suppliedBuildingCount / water.buildingCount,
      educationCoverage: this.cityServices.services.education.coveragePercent / 100,
      monthsWithPowerReserve: this.world.monthsWithPowerReserve,
    }, disasters: this.world.disasterStats });
  }
  spend(amount: number, label: string) { if (this.world.money < amount) { this.status.message = `Insufficient funds for ${label}.`; return false; } this.world.money -= amount; this.status.message = `${label} authorized: $${amount.toLocaleString()}.`; return true; }
  update(deltaSeconds: number) { if (!this.status.running) return; this.accumulator += deltaSeconds * this.status.speed; while (this.accumulator >= 1) { this.accumulator -= 1; this.tick(); } }

  private initializeMetrics() {
    this.world.population ??= 0;
    this.world.jobs ??= 0;
    this.world.happiness ??= 50;
    this.world.powerCapacity ??= 0;
    this.world.powerDemand ??= 0;
    this.world.powerHistory ??= [];
    this.world.rawMaterials ??= 0;
    this.world.finishedGoods ??= 0;
    this.world.experience ??= 0;
    this.world.pollution ??= 0;
    this.world.residentialDemand ??= 0;
    this.world.commercialDemand ??= 0;
    this.world.industrialDemand ??= 0;
    this.world.landValue ??= 0;
    this.world.taxRates = normalizedTaxRates(this.world.taxRates);
    this.world.monthlyTaxIncome ??= 0;
    this.world.serviceBudgets ??= { police: 100, fire: 100, health: 100, education: 100 };
    this.world.disasterState = {
      lastTick: this.world.disasterState?.lastTick ?? this.world.tick ?? 0,
      incidents: Array.isArray(this.world.disasterState?.incidents) ? this.world.disasterState.incidents : [],
    };
    this.world.disasterStats = {
      survived: this.world.disasterStats?.survived ?? 0,
      populationLost: this.world.disasterStats?.populationLost ?? 0,
      longestRecoveryMonths: this.world.disasterStats?.longestRecoveryMonths ?? 0,
    };
    this.world.monthsWithPowerReserve ??= 0;
  }

  private refreshMetrics() {
    const completed = this.world.entities.filter(entity => entity.progress >= 1);
    const network = analyzePowerNetwork(this.world);
    const powered = completed.filter(entity => powerDemandFor(entity.type) === 0 || isTilePowered(this.world, entity.tile, network));
    this.world.population = powered.reduce((sum, entity) => sum + residentsFor(entity.type), 0);
    this.world.jobs = powered.filter(entity => entity.type === 'industrial-office' || entity.type === 'industrial-starter').length * INDUSTRIAL_JOBS_PER_BLOCK
      + powered.filter(entity => entity.type.startsWith('commercial-')).length * COMMERCIAL_JOBS_PER_BLOCK;
    this.world.pollution = powered.filter(entity => entity.type === 'industrial-starter').length * FACTORY_POLLUTION;
    const breakdown = powerBreakdownForWorld(this.world, network);
    this.world.powerCapacity = breakdown.available;
    this.world.powerDemand = breakdown.totalDemand;
    const schoolCapacity = powered.filter(entity => entity.type === 'school').length * 32;
    if (this.world.population === 0) this.world.happiness = 50;
    else {
      const employment = Math.min(1, this.world.jobs / this.world.population);
      const education = Math.min(1, schoolCapacity / this.world.population);
      const power = this.world.powerDemand === 0 ? 1 : Math.min(1, this.world.powerCapacity / this.world.powerDemand);
      this.world.happiness = Math.max(0, Math.round(25 + employment * 30 + education * 20 + power * 25 - Math.min(25, this.world.pollution)));
    }
    this.world.landValue = calculateLandValue(this.world, network);
    const demand = calculateRCIDemand(this.world);
    this.world.residentialDemand = demand.residential;
    this.world.commercialDemand = demand.commercial;
    this.world.industrialDemand = demand.industrial;
    const facilities = completed.filter(entity => isServiceFacilityType(entity.type)).map(entity => ({
      id: entity.id, tile: entity.tile, ...SERVICE_FACILITY_SPECS[entity.type as ServiceFacilityType], active: powered.includes(entity),
    }));
    this.cityServices = analyzeCityServices(this.world, facilities, { budgets: this.world.serviceBudgets });
    this.world.happiness = Math.max(0, Math.min(100, Math.round(this.world.happiness + this.cityServices.outcomes.happinessBonus)));
  }

  private advanceDisasterSystem() {
    const network = analyzePowerNetwork(this.world);
    const tiles: DisasterTile[] = this.world.tiles.map((tile, tileIndex) => {
      const point = { x: tileIndex % this.world.width, y: Math.floor(tileIndex / this.world.width) };
      const developed = tile.entityId !== null || tile.zone !== null;
      const floodRisk = tile.terrain === 'beach' || [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }].some(direction => {
        const neighbor = { x: point.x + direction.x, y: point.y + direction.y };
        if (!inBounds(neighbor, this.world.width, this.world.height)) return false;
        return waterTerrain(this.world.tiles[indexOf(neighbor, this.world.width)]);
      });
      return { ...point, entityId: tile.entityId, developed, flammable: developed && tile.zone !== 'industrial', floodRisk, industrial: tile.zone === 'industrial' || this.world.entities.some(entity => entity.tile.x === point.x && entity.tile.y === point.y && entity.type.startsWith('industrial-')), powered: isTilePowered(this.world, point, network) };
    });
    const services = this.cityServices.services;
    const deficit = this.world.powerDemand === 0 ? 0 : Math.max(0, this.world.powerDemand - this.world.powerCapacity) / this.world.powerDemand;
    const normalizedDisasterState = {
      lastTick: this.world.disasterState.lastTick,
      incidents: this.world.disasterState.incidents.map(incident => ({
        ...incident,
        affectedEntityIds: Array.isArray(incident.affectedEntityIds) ? [...incident.affectedEntityIds] : [],
      })),
    };
    const result = advanceDisasters(normalizedDisasterState, {
      seed: this.world.seed, tick: this.world.tick, width: this.world.width, height: this.world.height, tiles,
      environment: {
        drought: [6, 7, 8].includes(this.world.month) ? Math.min(1, .72 + this.world.pollution / 200) : .2,
        rainfall: [4, 10].includes(this.world.month) ? .88 : .3,
        industrialStress: Math.min(1, this.world.pollution / 40), powerDeficit: deficit,
        stormSeverity: this.world.month === 11 ? .86 : .25,
      },
      services: {
        fire: services.fire.effectiveness,
        drainage: services.health.effectiveness * .6,
        emergency: (services.police.effectiveness + services.health.effectiveness) / 2,
        gridRepair: (services.police.effectiveness + services.fire.effectiveness) / 2,
        stormRecovery: (services.fire.effectiveness + services.health.effectiveness) / 2,
      },
    });
    this.world.disasterState = { lastTick: result.state.lastTick, incidents: result.state.incidents.map(incident => ({ ...incident, origin: { ...incident.origin }, affected: incident.affected.map(point => ({ ...point })), affectedEntityIds: [...incident.affectedEntityIds] })) };
    this.disasterEvents = [...result.events];
    const recovered = result.events.filter(event => event.type === 'recovered').length;
    this.world.disasterStats.survived += recovered;
    this.world.disasterStats.populationLost += result.events
      .filter(event => event.type === 'casualty')
      .reduce((sum, event) => sum + Math.max(1, Math.round(event.amount ?? 1)), 0);
    const active = result.state.incidents.filter(incident => incident.status !== 'recovered');
    if (active.length) this.world.happiness = Math.max(0, this.world.happiness - active.length * 4);
  }

  private recordPowerHistory() {
    const breakdown = powerBreakdownForWorld(this.world);
    const sample = { tick: this.world.tick, available: breakdown.available, residential: breakdown.residential, commercial: breakdown.commercial, totalDemand: breakdown.totalDemand };
    const last = this.world.powerHistory.at(-1);
    if (last?.tick === sample.tick) this.world.powerHistory[this.world.powerHistory.length - 1] = sample;
    else this.world.powerHistory.push(sample);
    if (this.world.powerHistory.length > 120) this.world.powerHistory.splice(0, this.world.powerHistory.length - 120);
  }

  private tick() {
    this.world.tick++;
    if (this.world.tick % 30 === 0) {
      this.world.month++;
      if (this.world.month > 12) { this.world.month = 1; this.world.year++; }
    }

    const incomeEntities = []; let upkeep = 0; const network = analyzePowerNetwork(this.world);
    for (const entity of this.world.entities) {
      if (!isServiceFacilityType(entity.type)) upkeep += entity.upkeep;
      if (entity.progress < 1) entity.progress = Math.min(1, entity.progress + 0.08);
      else if (generationFor(entity.type) > 0 || powerDemandFor(entity.type) === 0 || isTilePowered(this.world, entity.tile, network)) incomeEntities.push(entity);
    }
    this.refreshMetrics();
    this.recordPowerHistory();
    this.advanceDisasterSystem();

    if (this.world.tick % 30 === 0) {
      this.world.monthlyTaxIncome = monthlyTaxIncome(incomeEntities, this.world.taxRates);
      const serviceCost = Math.round(this.cityServices.totalMonthlyCost);
      const disasterCost = Math.round(this.world.disasterState.incidents.filter(incident => incident.status !== 'recovered').reduce((sum, incident) => sum + incident.damage, 0) / 10);
      const net = this.world.monthlyTaxIncome - upkeep - serviceCost - disasterCost;
      this.world.money += net;
      const reserveRatio = this.world.powerCapacity > 0 ? (this.world.powerCapacity - this.world.powerDemand) / this.world.powerCapacity : 0;
      this.world.monthsWithPowerReserve = reserveRatio >= .25 ? this.world.monthsWithPowerReserve + 1 : 0;
      this.world.disasterStats.longestRecoveryMonths = Math.max(
        this.world.disasterStats.longestRecoveryMonths,
        longestIndividualRecoveryMonths(this.world.disasterState.incidents, this.world.tick),
      );
      const productionNetwork = analyzePowerNetwork(this.world);
      const poweredFactories = this.world.entities.filter(entity => entity.type === 'industrial-starter' && entity.progress >= 1 && isTilePowered(this.world, entity.tile, productionNetwork)).length;
      this.world.rawMaterials = Math.min(99, this.world.rawMaterials + poweredFactories * FACTORY_RAW_MATERIALS_PER_MONTH);
      const poweredCommercial = this.world.entities.filter(entity => entity.type.startsWith('commercial-') && entity.progress >= 1 && isTilePowered(this.world, entity.tile, productionNetwork)).length;
      const crafted = Math.min(poweredCommercial, Math.floor(this.world.rawMaterials / 2), 99 - this.world.finishedGoods);
      this.world.rawMaterials -= crafted * 2;
      this.world.finishedGoods += crafted;
      this.status.message = net >= 0 ? `Monthly books: +$${net.toLocaleString()}.` : `Monthly books: -$${Math.abs(net).toLocaleString()}.`;
      this.developZones();
    }
  }

  private developZones() {
    const zoneTypes: ZoneKind[] = ['residential', 'commercial', 'industrial'];
    const network = analyzePowerNetwork(this.world);
    for (const kind of zoneTypes) {
      const demand = kind === 'residential' ? this.world.residentialDemand : kind === 'commercial' ? this.world.commercialDemand : this.world.industrialDemand;
      if (demand <= 0) continue;
      const tileIndex = this.world.tiles.findIndex((tile, index) => {
        if (tile.zone !== kind || tile.entityId || !developableTerrain(tile)) return false;
        const point = { x: index % this.world.width, y: Math.floor(index / this.world.width) };
        const type = kind === 'industrial' ? 'industrial-starter' : kind === 'commercial' ? commercialTypeFor(point) : `${kind}-starter`;
        if (!isTilePowered(this.world, point, network) || componentSpareCapacity(this.world, point, network) < powerDemandFor(type)) return false;
        if (kind === 'industrial') return this.world.population > 0 && isRoadAccessible(this.world, point, 2);
        if (kind === 'residential') return isRoadAccessible(this.world, point, 2);
        return isRoadAccessible(this.world, point, 1);
      });
      if (tileIndex < 0) continue;
      const tile = this.world.tiles[tileIndex];
      const point = { x: tileIndex % this.world.width, y: Math.floor(tileIndex / this.world.width) };
      const type = kind === 'industrial' ? 'industrial-starter' : kind === 'commercial' ? commercialTypeFor(point) : `${kind}-starter`;
      const entity = EntityFactory.create(this.world, type, point);
      tile.entityId = entity.id;

      this.status.message = `${kind === 'industrial' ? 'Small factory' : kind[0].toUpperCase() + kind.slice(1)} construction started.`;
    }
  }

  static cost(tool: string) { return COSTS[tool] ?? 0; }
  static tileCost(_tile: Tile, tool: string) { return Simulation.cost(tool); }
}
