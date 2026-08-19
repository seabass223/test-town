import { describe, expect, it } from 'vitest';
import type { Tile, WorldState } from '../src/core/contracts';
import { applyTerrainBulldozer } from '../src/editor/terrain-bulldozer';

const worldAt = (elevation: number, width = 9, height = 9): WorldState => {
  const tile = (): Tile => ({ terrain: 'grass', elevation, slope: 'none', road: false, rail: false, railStation: false, zone: null, pipe: false, power: false, entityId: null });
  return { seed: 1, width, height, tiles: Array.from({ length: width * height }, tile), money: 12000, population: 0, jobs: 0, happiness: 50, powerCapacity: 0, powerDemand: 0, powerHistory: [], rawMaterials: 0, finishedGoods: 0, experience: 0, pollution: 0, residentialDemand: 0, commercialDemand: 0, industrialDemand: 0, landValue: 0, taxRates: { residential: 9, commercial: 9, industrial: 9 }, monthlyTaxIncome: 0, serviceBudgets: { police: 100, fire: 100, health: 100, education: 100 }, disasterState: { lastTick: 0, incidents: [] }, disasterStats: { survived: 0, populationLost: 0, longestRecoveryMonths: 0 }, monthsWithPowerReserve: 0, tick: 0, year: 1995, month: 1, entities: [] };
};
const at = (world: WorldState, x: number, y: number) => world.tiles[y * world.width + x];

describe('terrain bulldozer', () => {
  it('raises outward radially until every neighboring delta is at most one', () => {
    const world = worldAt(0); at(world, 4, 4).elevation = 3;
    const result = applyTerrainBulldozer(world, { x: 4, y: 4 }, 'raise');
    expect(result.applied).toBe(true);
    expect(at(world, 4, 4).elevation).toBe(4);
    expect(at(world, 5, 4).elevation).toBe(3);
    expect(at(world, 6, 4).elevation).toBe(2);
    expect(at(world, 7, 4).elevation).toBe(1);
    expect(at(world, 8, 4).elevation).toBe(0);
  });

  it('never raises terrain above twelve', () => {
    const world = worldAt(12);
    const result = applyTerrainBulldozer(world, { x: 4, y: 4 }, 'raise');
    expect(result.applied).toBe(false);
    expect(at(world, 4, 4).elevation).toBe(12);
  });

  it('lowers outward radially until every neighboring delta is at most one', () => {
    const world = worldAt(12); at(world, 4, 4).elevation = 9;
    const result = applyTerrainBulldozer(world, { x: 4, y: 4 }, 'lower');
    expect(result.applied).toBe(true);
    expect(at(world, 4, 4).elevation).toBe(8);
    expect(at(world, 5, 4).elevation).toBe(9);
    expect(at(world, 6, 4).elevation).toBe(10);
    expect(at(world, 7, 4).elevation).toBe(11);
    expect(at(world, 8, 4).elevation).toBe(12);
  });

  it('levels the clicked tile by matching its immediate radial neighbors', () => {
    const world = worldAt(4);
    at(world, 4, 4).elevation = 6;
    at(world, 3, 4).elevation = 3;
    at(world, 5, 4).elevation = 9;
    const result = applyTerrainBulldozer(world, { x: 4, y: 4 }, 'level');
    expect(result.applied).toBe(true);
    for (let y = 3; y <= 5; y++) for (let x = 3; x <= 5; x++) expect(at(world, x, y).elevation).toBe(6);
    expect(at(world, 4, 4).slope).toBe('none');
  });

  it('does not deform water', () => {
    const world = worldAt(0); at(world, 4, 4).terrain = 'lake';
    const result = applyTerrainBulldozer(world, { x: 4, y: 4 }, 'raise');
    expect(result.applied).toBe(false);
    expect(at(world, 4, 4).elevation).toBe(0);
  });
});
