import type { GridPoint, WorldState } from '../core/contracts';
import { indexOf, inBounds } from '../core/contracts';

export type ServiceKind = 'police' | 'fire' | 'health' | 'education';

export interface ServiceBudgets {
  police: number;
  fire: number;
  health: number;
  education: number;
}

export interface ServicePolicy {
  budgets: ServiceBudgets;
}

export interface ServicePolicyInput {
  budgets?: Partial<ServiceBudgets>;
}

/** A simulation-neutral facility description, suitable for later mapping from entities. */
export interface ServiceFacility {
  readonly id: string;
  readonly service: ServiceKind;
  readonly tile: GridPoint;
  /** Maximum cardinal road hops at 100% funding. */
  readonly reach: number;
  /** Residents served at 100% funding. */
  readonly capacity: number;
  /** Monthly operating cost at 100% funding. */
  readonly monthlyCost: number;
  readonly active?: boolean;
}

export interface ServiceAnalysis {
  service: ServiceKind;
  budgetPercent: number;
  effectiveReach: number;
  coveredTileIndices: number[];
  coveragePercent: number;
  demand: number;
  operationalCapacity: number;
  capacityRatio: number;
  effectiveness: number;
  monthlyCost: number;
}

export interface ServiceOutcomes {
  crimeReduction: number;
  fireRiskReduction: number;
  healthImprovement: number;
  educationImprovement: number;
  happinessBonus: number;
}

export interface CityServicesAnalysis {
  policy: ServicePolicy;
  services: Record<ServiceKind, ServiceAnalysis>;
  totalMonthlyCost: number;
  outcomes: ServiceOutcomes;
}

export const DEFAULT_SERVICE_POLICY: Readonly<ServicePolicy> = Object.freeze({
  budgets: Object.freeze({ police: 100, fire: 100, health: 100, education: 100 }),
});

const SERVICE_KINDS: readonly ServiceKind[] = ['police', 'fire', 'health', 'education'];
const CARDINAL_DIRECTIONS = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
] as const;
const MAX_OUTCOME: Readonly<Record<ServiceKind, number>> = Object.freeze({
  police: 25,
  fire: 30,
  health: 20,
  education: 15,
});
const HAPPINESS_OUTCOME: Readonly<Record<ServiceKind, number>> = Object.freeze({
  police: 2,
  fire: 2,
  health: 3,
  education: 3,
});

const clamp = (value: number, minimum: number, maximum: number) => Math.max(minimum, Math.min(maximum, value));
const finiteNonNegative = (value: number) => Number.isFinite(value) ? Math.max(0, value) : 0;
const rounded = (value: number) => Math.round(value * 10_000) / 10_000;
const pointForIndex = (world: WorldState, tileIndex: number): GridPoint => ({
  x: tileIndex % world.width,
  y: Math.floor(tileIndex / world.width),
});
const neighbors = (world: WorldState, point: GridPoint): GridPoint[] => CARDINAL_DIRECTIONS
  .map(direction => ({ x: point.x + direction.x, y: point.y + direction.y }))
  .filter(candidate => inBounds(candidate, world.width, world.height));

export const normalizeServicePolicy = (policy?: ServicePolicyInput): ServicePolicy => {
  const supplied = policy?.budgets;
  const normalize = (kind: ServiceKind) => {
    const value = supplied?.[kind];
    return Number.isFinite(value) ? clamp(value!, 0, 100) : DEFAULT_SERVICE_POLICY.budgets[kind];
  };
  return { budgets: {
    police: normalize('police'),
    fire: normalize('fire'),
    health: normalize('health'),
    education: normalize('education'),
  } };
};

const eligibleTileIndices = (world: WorldState): number[] => world.tiles.flatMap((tile, tileIndex) =>
  tile.zone !== null || tile.entityId !== null ? [tileIndex] : []);

/** Returns road tiles reachable from a facility without diagonal travel or disconnected jumps. */
const roadReach = (world: WorldState, facility: ServiceFacility, maximumHops: number): Set<number> => {
  if (maximumHops < 0 || !inBounds(facility.tile, world.width, world.height)) return new Set();
  const starts = [facility.tile, ...neighbors(world, facility.tile)]
    .map(point => indexOf(point, world.width))
    .filter(tileIndex => world.tiles[tileIndex]?.road);
  const distanceByTile = new Map<number, number>();
  const queue: number[] = [];
  for (const start of starts) if (!distanceByTile.has(start)) {
    distanceByTile.set(start, 0);
    queue.push(start);
  }
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const current = queue[cursor];
    const distance = distanceByTile.get(current)!;
    if (distance >= maximumHops) continue;
    for (const candidate of neighbors(world, pointForIndex(world, current))) {
      const candidateIndex = indexOf(candidate, world.width);
      if (!world.tiles[candidateIndex].road || distanceByTile.has(candidateIndex)) continue;
      distanceByTile.set(candidateIndex, distance + 1);
      queue.push(candidateIndex);
    }
  }
  return new Set(distanceByTile.keys());
};

const coveredEligibleTiles = (
  world: WorldState,
  eligible: readonly number[],
  facilities: readonly ServiceFacility[],
  funding: number,
): number[] => {
  if (funding <= 0) return [];
  const reachedRoads = new Set<number>();
  for (const facility of facilities) {
    const facilityReach = Math.floor(finiteNonNegative(facility.reach) * funding);
    if (facilityReach <= 0) continue;
    for (const tileIndex of roadReach(world, facility, facilityReach)) reachedRoads.add(tileIndex);
  }
  return eligible.filter(tileIndex => {
    if (reachedRoads.has(tileIndex)) return true;
    return neighbors(world, pointForIndex(world, tileIndex))
      .some(point => reachedRoads.has(indexOf(point, world.width)));
  });
};

const analyzeService = (
  world: WorldState,
  kind: ServiceKind,
  allFacilities: readonly ServiceFacility[],
  budgetPercent: number,
  eligible: readonly number[],
): ServiceAnalysis => {
  const facilities = allFacilities.filter(facility => facility.service === kind
    && facility.active !== false
    && inBounds(facility.tile, world.width, world.height));
  const funding = budgetPercent / 100;
  const effectiveReach = facilities.length === 0 ? 0 : Math.max(...facilities.map(facility =>
    Math.floor(finiteNonNegative(facility.reach) * funding)));
  const coveredTileIndices = coveredEligibleTiles(world, eligible, facilities, funding);
  const coverageRatio = eligible.length === 0 ? 0 : coveredTileIndices.length / eligible.length;
  const demand = Math.max(0, world.population, eligible.length);
  const operationalCapacity = Math.floor(facilities.reduce((sum, facility) =>
    sum + finiteNonNegative(facility.capacity), 0) * funding);
  const capacityRatio = demand === 0 ? (operationalCapacity > 0 ? 1 : 0) : clamp(operationalCapacity / demand, 0, 1);
  // Funding affects staffing/capacity and service quality, so severe cuts have a deliberate compounding cost.
  const effectiveness = rounded(coverageRatio * capacityRatio * funding);
  const monthlyCost = rounded(facilities.reduce((sum, facility) =>
    sum + finiteNonNegative(facility.monthlyCost), 0) * funding);
  return {
    service: kind,
    budgetPercent,
    effectiveReach,
    coveredTileIndices,
    coveragePercent: rounded(coverageRatio * 100),
    demand,
    operationalCapacity,
    capacityRatio: rounded(capacityRatio),
    effectiveness,
    monthlyCost,
  };
};

/** Pure, deterministic municipal-service analysis. Inputs are never mutated. */
export const analyzeCityServices = (
  world: WorldState,
  facilities: readonly ServiceFacility[] = [],
  requestedPolicy?: ServicePolicyInput,
): CityServicesAnalysis => {
  const policy = normalizeServicePolicy(requestedPolicy);
  const eligible = eligibleTileIndices(world);
  const services = Object.fromEntries(SERVICE_KINDS.map(kind => [
    kind,
    analyzeService(world, kind, facilities, policy.budgets[kind], eligible),
  ])) as Record<ServiceKind, ServiceAnalysis>;
  const outcomeFor = (kind: ServiceKind) => rounded(services[kind].effectiveness * MAX_OUTCOME[kind]);
  const happinessBonus = rounded(SERVICE_KINDS.reduce((sum, kind) =>
    sum + services[kind].effectiveness * HAPPINESS_OUTCOME[kind], 0));
  return {
    policy,
    services,
    totalMonthlyCost: rounded(SERVICE_KINDS.reduce((sum, kind) => sum + services[kind].monthlyCost, 0)),
    outcomes: {
      crimeReduction: outcomeFor('police'),
      fireRiskReduction: outcomeFor('fire'),
      healthImprovement: outcomeFor('health'),
      educationImprovement: outcomeFor('education'),
      happinessBonus,
    },
  };
};
