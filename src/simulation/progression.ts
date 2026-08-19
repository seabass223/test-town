import type { EntityState, WorldState } from '../core/contracts';

export const SCHOOL_UNLOCK_POPULATION = 16;
export const RAIL_UNLOCK_POPULATION = 120;

export type ProgressionId =
  | 'settlement-founded' | 'school-ready' | 'rail-ready' | 'industrial-supply-chain'
  | 'balanced-rci' | 'clean-energy-city' | 'resilient-services' | 'metropolis';

export interface ServiceStats {
  /** Fractions in the inclusive range 0..1. Values outside that range are clamped. */
  readonly powerCoverage: number;
  readonly waterCoverage: number;
  readonly educationCoverage: number;
  readonly monthsWithPowerReserve: number;
}

export interface DisasterStats {
  readonly survived: number;
  readonly populationLost: number;
  readonly longestRecoveryMonths: number;
}

export interface ProgressionContext {
  readonly services?: Readonly<ServiceStats>;
  readonly disasters?: Readonly<DisasterStats>;
}

export interface ProgressionDefinition {
  readonly id: ProgressionId;
  readonly title: string;
  readonly description: string;
}

export interface GoalGuidance extends ProgressionDefinition {
  readonly current: number;
  readonly target: number;
  readonly unit: string;
}

export interface ProgressionScore {
  readonly population: number;
  readonly economy: number;
  readonly wellbeing: number;
  readonly planning: number;
  readonly resilience: number;
  readonly total: number;
}

export interface ProgressionSnapshot {
  readonly xp: {
    readonly current: number;
    readonly level: number;
    readonly levelName: string;
    readonly threshold: number;
    readonly nextThreshold: number | null;
  };
  readonly milestones: {
    readonly completed: readonly ProgressionDefinition[];
    readonly remaining: readonly ProgressionDefinition[];
  };
  readonly achievements: readonly ProgressionDefinition[];
  readonly unlocks: readonly string[];
  readonly score: ProgressionScore;
  readonly nextGoal: GoalGuidance | null;
}

export const XP_LEVELS = [
  { threshold: 0, name: 'Settlement' },
  { threshold: 25, name: 'Village' },
  { threshold: 75, name: 'Town' },
  { threshold: 175, name: 'City' },
  { threshold: 350, name: 'Regional Capital' },
  { threshold: 700, name: 'Metropolis' },
] as const;

export const PROGRESSION_DEFINITIONS: readonly ProgressionDefinition[] = [
  { id: 'settlement-founded', title: 'Settlement Founded', description: 'Begin planning a new city.' },
  { id: 'school-ready', title: 'Educate the neighborhood', description: 'Grow to 16 residents to unlock the school.' },
  { id: 'rail-ready', title: 'Regional connection', description: 'Grow to 120 residents to unlock rail.' },
  { id: 'industrial-supply-chain', title: 'Working supply chain', description: 'Operate industry and commerce while holding raw materials and finished goods.' },
  { id: 'balanced-rci', title: 'Balanced RCI', description: 'Develop every zone and keep all three demand signals balanced.' },
  { id: 'clean-energy-city', title: 'Clean energy city', description: 'Run a diversified renewable grid with reserve capacity and low pollution.' },
  { id: 'resilient-services', title: 'Resilient services', description: 'Sustain broad services and recover cleanly from multiple disasters.' },
  { id: 'metropolis', title: 'Metropolis', description: 'Build a large, prosperous, balanced, clean, and resilient regional city.' },
] as const;

const ACHIEVEMENT_IDS: readonly ProgressionId[] = [
  'industrial-supply-chain', 'balanced-rci', 'clean-energy-city', 'resilient-services',
];
const BASE_UNLOCKS = ['road', 'power', 'water', 'residential', 'commercial', 'industrial'] as const;

const nonNegative = (value: number) => Number.isFinite(value) ? Math.max(0, value) : 0;
const clamp01 = (value: number) => Math.min(1, nonNegative(value));
const completedEntities = (world: Readonly<WorldState>) => world.entities.filter(entity => entity.progress >= 1);
const countPrefix = (entities: readonly EntityState[], prefix: string) => entities.filter(entity => entity.type.startsWith(prefix)).length;
const countType = (entities: readonly EntityState[], type: string) => entities.filter(entity => entity.type === type).length;

interface Measures {
  readonly entities: readonly EntityState[];
  readonly residential: number;
  readonly commercial: number;
  readonly industrial: number;
  readonly solar: number;
  readonly wind: number;
  readonly supplyChain: boolean;
  readonly balancedRci: boolean;
  readonly cleanEnergy: boolean;
  readonly resilient: boolean;
}

const measure = (world: Readonly<WorldState>, context: Readonly<ProgressionContext>): Measures => {
  const entities = completedEntities(world);
  const residential = countPrefix(entities, 'residential-');
  const commercial = countPrefix(entities, 'commercial-');
  const industrial = countPrefix(entities, 'industrial-');
  const solar = countType(entities, 'solar-panel');
  const wind = countType(entities, 'wind-turbine');
  const supplyChain = industrial >= 2 && commercial >= 2
    && nonNegative(world.rawMaterials) >= 10 && nonNegative(world.finishedGoods) >= 5;
  const balancedRci = residential >= 4 && commercial >= 4 && industrial >= 4
    && Math.max(Math.abs(world.residentialDemand), Math.abs(world.commercialDemand), Math.abs(world.industrialDemand)) <= 15;
  const renewableCapacity = (solar * 40) + (wind * 72);
  const reserveRatio = world.powerCapacity > 0 ? (world.powerCapacity - world.powerDemand) / world.powerCapacity : 0;
  const cleanEnergy = solar >= 2 && wind >= 2 && renewableCapacity >= 200
    && reserveRatio >= 0.25 && world.pollution <= 10;
  const services = context.services;
  const disasters = context.disasters;
  const resilient = services !== undefined && disasters !== undefined
    && clamp01(services.powerCoverage) >= 0.9
    && clamp01(services.waterCoverage) >= 0.9
    && clamp01(services.educationCoverage) >= 0.9
    && nonNegative(services.monthsWithPowerReserve) >= 12
    && nonNegative(disasters.survived) >= 2
    && nonNegative(disasters.populationLost) === 0
    && nonNegative(disasters.longestRecoveryMonths) <= 3;
  return { entities, residential, commercial, industrial, solar, wind, supplyChain, balancedRci, cleanEnergy, resilient };
};

const completedIds = (world: Readonly<WorldState>, measures: Measures): ReadonlySet<ProgressionId> => {
  const ids = new Set<ProgressionId>(['settlement-founded']);
  if (world.population >= SCHOOL_UNLOCK_POPULATION) ids.add('school-ready');
  if (world.population >= RAIL_UNLOCK_POPULATION) ids.add('rail-ready');
  if (measures.supplyChain) ids.add('industrial-supply-chain');
  if (measures.balancedRci) ids.add('balanced-rci');
  if (measures.cleanEnergy) ids.add('clean-energy-city');
  if (measures.resilient) ids.add('resilient-services');
  if (world.population >= 500 && world.jobs >= 400 && world.happiness >= 85 && world.landValue >= 75
    && world.finishedGoods >= 25 && world.pollution <= 20
    && measures.residential >= 8 && measures.commercial >= 8 && measures.industrial >= 8
    && measures.supplyChain && measures.balancedRci && measures.cleanEnergy && measures.resilient) ids.add('metropolis');
  return ids;
};

const xpSummary = (experience: number): ProgressionSnapshot['xp'] => {
  const current = Math.floor(nonNegative(experience));
  let index = 0;
  for (let candidate = 1; candidate < XP_LEVELS.length; candidate += 1) {
    if (current < XP_LEVELS[candidate].threshold) break;
    index = candidate;
  }
  const level = XP_LEVELS[index];
  return {
    current,
    level: index + 1,
    levelName: level.name,
    threshold: level.threshold,
    nextThreshold: XP_LEVELS[index + 1]?.threshold ?? null,
  };
};

const resilienceScore = (context: Readonly<ProgressionContext>): number => {
  if (!context.services) return 0;
  const services = context.services;
  const coverage = Math.floor(((clamp01(services.powerCoverage) + clamp01(services.waterCoverage) + clamp01(services.educationCoverage)) / 3) * 60);
  const reserve = Math.min(9, Math.floor(nonNegative(services.monthsWithPowerReserve) * 0.75));
  const recovery = context.disasters
    ? Math.min(30, Math.floor(nonNegative(context.disasters.survived)) * 15)
      - Math.min(30, Math.floor(nonNegative(context.disasters.populationLost)))
    : 0;
  return Math.max(0, coverage + reserve + recovery);
};

const scoreCity = (world: Readonly<WorldState>, measures: Measures, context: Readonly<ProgressionContext>, achievementCount: number): ProgressionScore => {
  const population = Math.floor(nonNegative(world.population) / 2);
  const economy = Math.floor(nonNegative(world.jobs) / 2)
    + Math.floor(nonNegative(world.rawMaterials))
    + (Math.floor(nonNegative(world.finishedGoods)) * 3)
    + Math.floor(nonNegative(world.monthlyTaxIncome) / 100);
  const wellbeing = Math.max(0, Math.floor(nonNegative(world.happiness) / 2)
    + Math.floor(nonNegative(world.landValue) / 4)
    - Math.floor(nonNegative(world.pollution) / 2));
  const planning = (measures.entities.length * 2) + (achievementCount * 20);
  const resilience = resilienceScore(context);
  return { population, economy, wellbeing, planning, resilience, total: population + economy + wellbeing + planning + resilience };
};

const percent = (...ratios: number[]) => Math.floor(Math.min(...ratios.map(clamp01)) * 100);

const guidanceFor = (id: ProgressionId, world: Readonly<WorldState>, measures: Measures, context: Readonly<ProgressionContext>): GoalGuidance => {
  const definition = PROGRESSION_DEFINITIONS.find(item => item.id === id)!;
  if (id === 'school-ready') return { ...definition, current: nonNegative(world.population), target: SCHOOL_UNLOCK_POPULATION, unit: 'population' };
  if (id === 'rail-ready') return { ...definition, current: nonNegative(world.population), target: RAIL_UNLOCK_POPULATION, unit: 'population' };
  if (id === 'industrial-supply-chain') return { ...definition, current: percent(measures.industrial / 2, measures.commercial / 2, world.rawMaterials / 10, world.finishedGoods / 5), target: 100, unit: 'percent' };
  if (id === 'balanced-rci') {
    const demand = Math.max(Math.abs(world.residentialDemand), Math.abs(world.commercialDemand), Math.abs(world.industrialDemand));
    return { ...definition, current: percent(measures.residential / 4, measures.commercial / 4, measures.industrial / 4, demand <= 15 ? 1 : 15 / demand), target: 100, unit: 'percent' };
  }
  if (id === 'clean-energy-city') {
    const reserve = world.powerCapacity > 0 ? Math.max(0, world.powerCapacity - world.powerDemand) / (world.powerCapacity * 0.25) : 0;
    return { ...definition, current: percent(measures.solar / 2, measures.wind / 2, ((measures.solar * 40) + (measures.wind * 72)) / 200, reserve, world.pollution <= 10 ? 1 : 10 / world.pollution), target: 100, unit: 'percent' };
  }
  if (id === 'resilient-services') {
    const services = context.services;
    const disasters = context.disasters;
    return { ...definition, current: percent(
      (services?.powerCoverage ?? 0) / 0.9, (services?.waterCoverage ?? 0) / 0.9,
      (services?.educationCoverage ?? 0) / 0.9, (services?.monthsWithPowerReserve ?? 0) / 12,
      (disasters?.survived ?? 0) / 2,
      disasters && disasters.populationLost <= 0 && disasters.longestRecoveryMonths <= 3 ? 1 : 0,
    ), target: 100, unit: 'percent' };
  }
  return { ...definition, current: percent(world.population / 500, world.jobs / 400, world.happiness / 85, world.landValue / 75, world.finishedGoods / 25, measures.residential / 8, measures.commercial / 8, measures.industrial / 8), target: 100, unit: 'percent' };
};

/** Pure deterministic derivation: does not mutate the world or retain progression state. */
export const evaluateProgression = (world: Readonly<WorldState>, context: Readonly<ProgressionContext> = {}): ProgressionSnapshot => {
  const measures = measure(world, context);
  const achievedIds = completedIds(world, measures);
  const completed = PROGRESSION_DEFINITIONS.filter(definition => achievedIds.has(definition.id));
  const remaining = PROGRESSION_DEFINITIONS.filter(definition => !achievedIds.has(definition.id));
  const achievements = completed.filter(definition => ACHIEVEMENT_IDS.includes(definition.id));
  const xp = xpSummary(world.experience);
  const unlocks: string[] = [...BASE_UNLOCKS];
  if (world.population >= SCHOOL_UNLOCK_POPULATION) unlocks.push('school');
  if (world.population >= RAIL_UNLOCK_POPULATION) unlocks.push('rail');
  if (xp.current >= 75) unlocks.push('building-upgrades');
  if (xp.current >= 175) unlocks.push('high-density');
  if (xp.current >= 350) unlocks.push('regional-planning');
  return {
    xp,
    milestones: { completed, remaining },
    achievements,
    unlocks,
    score: scoreCity(world, measures, context, achievements.length),
    nextGoal: remaining.length > 0 ? guidanceFor(remaining[0].id, world, measures, context) : null,
  };
};
