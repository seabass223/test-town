import { describe, expect, it } from 'vitest';
import { ENERGY_BALANCE, generationFor, powerBreakdown, powerDemandFor } from '../src/simulation/energy-balance';
import { COMMERCIAL_JOBS_PER_BLOCK } from '../src/simulation/economy-balance';

describe('electrical game balance', () => {
  it('uses readable per-block demand and renewable generation values', () => {
    expect(ENERGY_BALANCE).toMatchObject({
      residentialPerBlock: 8,
      commercialPerBlock: 16,
      solarGeneration: 40,
      windGeneration: 72,
    });
    expect(generationFor('solar-panel')).toBe(40);
    expect(generationFor('wind-turbine')).toBe(72);
    expect(powerDemandFor('residential-starter')).toBe(8);
    expect(powerDemandFor('commercial-lowrise')).toBe(16);
    expect(powerDemandFor('commercial-tower')).toBe(16);
  });

  it('makes one solar array a useful but bounded starter supply', () => {
    const fiveHomes = Array.from({ length: 5 }, () => 'residential-starter');
    const sixHomes = Array.from({ length: 6 }, () => 'residential-starter');
    const mixedStarter = [...Array.from({ length: 3 }, () => 'residential-starter'), 'commercial-lowrise'];
    expect(fiveHomes.reduce((sum, type) => sum + powerDemandFor(type), 0)).toBe(40);
    expect(sixHomes.reduce((sum, type) => sum + powerDemandFor(type), 0)).toBeGreaterThan(40);
    expect(mixedStarter.reduce((sum, type) => sum + powerDemandFor(type), 0)).toBe(40);
    expect(COMMERCIAL_JOBS_PER_BLOCK).toBe(12);
  });

  it('reports sector demand separately from other city load', () => {
    const entities = [
      ...Array.from({ length: 4 }, (_, index) => ({ id: `h${index}`, kind: 'building' as const, type: 'residential-starter', tile: { x: index, y: 0 }, progress: 1, upkeep: 0, income: 0 })),
      { id: 'c', kind: 'building' as const, type: 'commercial-tower', tile: { x: 0, y: 1 }, progress: 1, upkeep: 0, income: 0 },
      { id: 'i', kind: 'building' as const, type: 'industrial-office', tile: { x: 1, y: 1 }, progress: 1, upkeep: 0, income: 0 },
      { id: 's', kind: 'building' as const, type: 'school', tile: { x: 2, y: 1 }, progress: 1, upkeep: 0, income: 0 },
      { id: 'g', kind: 'utility' as const, type: 'wind-turbine', tile: { x: 3, y: 1 }, progress: 1, upkeep: 0, income: 0 },
    ];
    expect(powerBreakdown(entities)).toEqual({ available: 72, residential: 32, commercial: 16, other: 32, totalDemand: 80, reserve: -8 });
  });
});
