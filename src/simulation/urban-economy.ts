import type { EntityState, GridPoint, TaxRates, WorldState, ZoneKind } from '../core/contracts';
import { isTilePowered, type PowerNetworkAnalysis } from './power-network';

export const DEFAULT_TAX_RATES: Readonly<TaxRates> = Object.freeze({ residential: 9, commercial: 9, industrial: 9 });
export const MIN_TAX_RATE = 0;
export const MAX_TAX_RATE = 20;

export interface RCIDemand {
  residential: number;
  commercial: number;
  industrial: number;
}

const clamp = (value: number, minimum: number, maximum: number) => Math.max(minimum, Math.min(maximum, value));
const distance = (left: GridPoint, right: GridPoint) => Math.abs(left.x - right.x) + Math.abs(left.y - right.y);
const pointFor = (world: WorldState, tileIndex: number): GridPoint => ({ x: tileIndex % world.width, y: Math.floor(tileIndex / world.width) });
const validTaxRate = (value: number | undefined, fallback: number) => Number.isFinite(value) ? clamp(value!, MIN_TAX_RATE, MAX_TAX_RATE) : fallback;

export const normalizedTaxRates = (rates?: Partial<TaxRates>): TaxRates => ({
  residential: validTaxRate(rates?.residential, DEFAULT_TAX_RATES.residential),
  commercial: validTaxRate(rates?.commercial, DEFAULT_TAX_RATES.commercial),
  industrial: validTaxRate(rates?.industrial, DEFAULT_TAX_RATES.industrial),
});

/** A stable citywide index sampled from zoned/occupied sites, suitable for simulation and HUD use. */
export const calculateLandValue = (world: WorldState, network: PowerNetworkAnalysis): number => {
  const relevant = world.tiles
    .map((tile, tileIndex) => ({ tile, tileIndex }))
    .filter(({ tile }) => tile.zone !== null || tile.entityId !== null)
    .map(({ tileIndex }) => tileIndex);
  const centerIndex = clamp(Math.floor(world.height / 2) * world.width + Math.floor(world.width / 2), 0, Math.max(0, world.tiles.length - 1));
  const sites = relevant.length > 0 ? relevant : world.tiles.length > 0 ? [centerIndex] : [];
  if (sites.length === 0) return 0;

  const roads = world.tiles.flatMap((tile, tileIndex) => tile.road ? [pointFor(world, tileIndex)] : []);
  const nature = world.tiles.flatMap((tile, tileIndex) => tile.terrain === 'forest' || tile.terrain === 'river' || tile.terrain === 'lake' || tile.terrain === 'ocean' ? [pointFor(world, tileIndex)] : []);
  const schools = world.entities.filter(entity => entity.type === 'school' && entity.progress >= 1 && isTilePowered(world, entity.tile, network));
  const factories = world.entities.filter(entity => entity.type === 'industrial-starter' && entity.progress >= 1 && isTilePowered(world, entity.tile, network));

  const total = sites.reduce((sum, tileIndex) => {
    const point = pointFor(world, tileIndex);
    let value = 25;
    if (roads.some(road => distance(point, road) <= 2)) value += 20;
    if (isTilePowered(world, point, network)) value += 20;
    if (schools.some(school => distance(point, school.tile) <= 5)) value += 20;
    if (nature.some(feature => distance(point, feature) <= 3)) value += 10;
    if (factories.some(factory => distance(point, factory.tile) <= 4)) value -= 25;
    value -= Math.min(20, world.pollution);
    return sum + clamp(value, 0, 100);
  }, 0);
  return Math.round(total / sites.length);
};

export const calculateRCIDemand = (world: WorldState): RCIDemand => {
  const taxes = normalizedTaxRates(world.taxRates);
  const landEffect = (world.landValue - 50) * 0.4;
  const happinessEffect = (world.happiness - 50) * 0.5;
  const availableJobs = clamp((world.jobs - world.population) * 2, -30, 25);
  const commercialJobs = world.entities.filter(entity => entity.progress >= 1 && entity.type.startsWith('commercial-')).length * 12;
  const industrialJobs = world.entities.filter(entity => entity.progress >= 1 && (entity.type === 'industrial-starter' || entity.type === 'industrial-office')).length * 12;
  return {
    residential: clamp(Math.round(30 + availableJobs + happinessEffect + landEffect - (taxes.residential - DEFAULT_TAX_RATES.residential) * 7), -100, 100),
    commercial: clamp(Math.round(5 + Math.min(45, world.population * 1.5) - commercialJobs * 1.25 + landEffect * 0.6 - (taxes.commercial - DEFAULT_TAX_RATES.commercial) * 7), -100, 100),
    industrial: clamp(Math.round(10 + Math.min(40, world.population * 1.2) - industrialJobs * 0.8 - landEffect * 0.25 - (taxes.industrial - DEFAULT_TAX_RATES.industrial) * 7), -100, 100),
  };
};

const zoneForEntity = (entity: EntityState): ZoneKind | null => entity.type.startsWith('residential-') ? 'residential'
  : entity.type.startsWith('commercial-') ? 'commercial'
    : entity.type.startsWith('industrial-') ? 'industrial' : null;

/** Entity income values represent the default-rate tax yield; rates scale them linearly. */
export const monthlyTaxIncome = (entities: readonly EntityState[], rates: TaxRates): number => Math.round(entities.reduce((income, entity) => {
  const zone = zoneForEntity(entity);
  return income + (zone ? entity.income * rates[zone] / DEFAULT_TAX_RATES[zone] : entity.income);
}, 0));
