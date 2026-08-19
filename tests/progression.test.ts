import { describe, expect, it } from 'vitest';
import type { EntityState, WorldState } from '../src/core/contracts';
import { evaluateProgression } from '../src/simulation/progression';

const entity = (type: string, id = type): EntityState => ({
  id, type, kind: type === 'solar-panel' || type === 'wind-turbine' ? 'utility' : 'building',
  tile: { x: 0, y: 0 }, progress: 1, upkeep: 0, income: 0,
});

const world = (overrides: Partial<WorldState> = {}): WorldState => ({
  seed: 1, width: 1, height: 1,
  tiles: [{ terrain: 'grass', elevation: 1, slope: 'none', road: false, rail: false, railStation: false, zone: null, pipe: false, power: false, entityId: null }],
  money: 12_000, population: 0, jobs: 0, happiness: 50,
  powerCapacity: 0, powerDemand: 0, powerHistory: [], rawMaterials: 0, finishedGoods: 0,
  experience: 0, pollution: 0, residentialDemand: 0, commercialDemand: 0, industrialDemand: 0,
  landValue: 0, taxRates: { residential: 9, commercial: 9, industrial: 9 }, monthlyTaxIncome: 0,
  serviceBudgets: { police: 100, fire: 100, health: 100, education: 100 }, disasterState: { lastTick: 0, incidents: [] },
  disasterStats: { survived: 0, populationLost: 0, longestRecoveryMonths: 0 }, monthsWithPowerReserve: 0,
  tick: 0, year: 1, month: 1, entities: [],
  ...overrides,
});

const ids = (values: readonly { id: string }[]) => values.map(value => value.id);

describe('deterministic city progression', () => {
  it('starts with a named founding milestone, level-one XP, core unlocks, and school guidance', () => {
    const state = world();
    const first = evaluateProgression(state);
    const second = evaluateProgression(structuredClone(state));

    expect(first).toEqual(second);
    expect(ids(first.milestones.completed)).toEqual(['settlement-founded']);
    expect(first.xp).toEqual({ current: 0, level: 1, levelName: 'Settlement', threshold: 0, nextThreshold: 25 });
    expect(first.unlocks).toEqual(['road', 'power', 'water', 'residential', 'commercial', 'industrial']);
    expect(first.nextGoal).toEqual({
      id: 'school-ready',
      title: 'Educate the neighborhood',
      description: 'Grow to 16 residents to unlock the school.',
      current: 0,
      target: 16,
      unit: 'population',
    });
    expect(first.score).toEqual({ population: 0, economy: 0, wellbeing: 25, planning: 0, resilience: 0, total: 25 });
  });

  it('unlocks the school at exactly 16 population and advances XP levels by fixed thresholds', () => {
    const result = evaluateProgression(world({ population: 16, experience: 25 }));
    expect(ids(result.milestones.completed)).toEqual(['settlement-founded', 'school-ready']);
    expect(result.xp).toEqual({ current: 25, level: 2, levelName: 'Village', threshold: 25, nextThreshold: 75 });
    expect(result.unlocks).toContain('school');
    expect(result.nextGoal).toMatchObject({ id: 'rail-ready', current: 16, target: 120, unit: 'population' });
  });

  it('keeps rail locked through population 119 and unlocks it at exactly 120', () => {
    expect(evaluateProgression(world({ population: 119 })).unlocks).not.toContain('rail');
    const result = evaluateProgression(world({ population: 120 }));
    expect(result.unlocks).toContain('rail');
    expect(ids(result.milestones.completed)).toEqual(['settlement-founded', 'school-ready', 'rail-ready']);
  });

  it('recognizes an operating industrial supply chain rather than accumulated goods alone', () => {
    const factories = [entity('industrial-starter', 'i1'), entity('industrial-warehouse', 'i2')];
    const shops = [entity('commercial-lowrise', 'c1'), entity('commercial-market-hall', 'c2')];
    const stocked = world({ rawMaterials: 10, finishedGoods: 5, entities: [...factories, ...shops] });
    expect(ids(evaluateProgression(stocked).achievements)).toContain('industrial-supply-chain');
    expect(ids(evaluateProgression(world({ rawMaterials: 99, finishedGoods: 99 })).achievements)).not.toContain('industrial-supply-chain');
  });

  it('requires developed RCI sectors and balanced demand for the balanced-city achievement', () => {
    const entities = (['residential', 'commercial', 'industrial'] as const).flatMap(prefix =>
      Array.from({ length: 4 }, (_, index) => entity(`${prefix}-starter`, `${prefix}-${index}`)));
    const balanced = world({ entities, residentialDemand: 15, commercialDemand: -15, industrialDemand: 0 });
    expect(ids(evaluateProgression(balanced).achievements)).toContain('balanced-rci');
    expect(ids(evaluateProgression({ ...balanced, industrialDemand: 16 }).achievements)).not.toContain('balanced-rci');
  });

  it('awards clean energy only for a diversified renewable grid with reserve and low pollution', () => {
    const renewables = [
      entity('solar-panel', 's1'), entity('solar-panel', 's2'),
      entity('wind-turbine', 'w1'), entity('wind-turbine', 'w2'),
    ];
    const clean = world({ entities: renewables, powerCapacity: 224, powerDemand: 160, pollution: 10 });
    expect(ids(evaluateProgression(clean).achievements)).toContain('clean-energy-city');
    expect(ids(evaluateProgression({ ...clean, entities: renewables.filter(item => item.type === 'solar-panel') }).achievements)).not.toContain('clean-energy-city');
  });

  it('uses optional service and disaster outcomes for resilient-service planning', () => {
    const state = world({ population: 200 });
    const context = {
      services: { powerCoverage: 0.95, waterCoverage: 0.92, educationCoverage: 0.9, monthsWithPowerReserve: 12 },
      disasters: { survived: 2, populationLost: 0, longestRecoveryMonths: 3 },
    } as const;
    const result = evaluateProgression(state, context);
    expect(ids(result.achievements)).toContain('resilient-services');
    expect(result.score.resilience).toBe(94);
    expect(ids(evaluateProgression(state).achievements)).not.toContain('resilient-services');
  });

  it('reserves metropolis status for a large, prosperous, balanced, clean, and resilient city', () => {
    const sectors = (['residential', 'commercial', 'industrial'] as const).flatMap(prefix =>
      Array.from({ length: 8 }, (_, index) => entity(`${prefix}-starter`, `${prefix}-${index}`)));
    const renewables = [entity('solar-panel', 's1'), entity('solar-panel', 's2'), entity('wind-turbine', 'w1'), entity('wind-turbine', 'w2')];
    const state = world({
      population: 500, jobs: 420, happiness: 88, landValue: 80, experience: 700,
      rawMaterials: 20, finishedGoods: 30, pollution: 8, powerCapacity: 500, powerDemand: 300,
      residentialDemand: 5, commercialDemand: -4, industrialDemand: 3, entities: [...sectors, ...renewables],
    });
    const context = {
      services: { powerCoverage: 1, waterCoverage: 1, educationCoverage: 0.95, monthsWithPowerReserve: 24 },
      disasters: { survived: 3, populationLost: 0, longestRecoveryMonths: 2 },
    } as const;
    const result = evaluateProgression(state, context);
    expect(ids(result.milestones.completed)).toEqual([
      'settlement-founded', 'school-ready', 'rail-ready', 'industrial-supply-chain',
      'balanced-rci', 'clean-energy-city', 'resilient-services', 'metropolis',
    ]);
    expect(result.xp).toEqual({ current: 700, level: 6, levelName: 'Metropolis', threshold: 700, nextThreshold: null });
    expect(result.nextGoal).toBeNull();
  });

  it('produces monotonic scores for a strictly improved city and never mutates input', () => {
    const modest = world({ population: 40, jobs: 20, happiness: 60, landValue: 20, rawMaterials: 2, finishedGoods: 1 });
    const thriving = structuredClone(modest);
    Object.assign(thriving, { population: 80, jobs: 50, happiness: 75, landValue: 50, rawMaterials: 8, finishedGoods: 6 });
    const before = structuredClone(thriving);
    const first = evaluateProgression(modest);
    const second = evaluateProgression(thriving);
    expect(second.score.total).toBeGreaterThan(first.score.total);
    for (const key of ['population', 'economy', 'wellbeing', 'planning', 'resilience'] as const) {
      expect(second.score[key]).toBeGreaterThanOrEqual(first.score[key]);
    }
    expect(thriving).toEqual(before);
    expect(evaluateProgression(thriving)).toEqual(second);
  });
});
