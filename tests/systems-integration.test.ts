import { describe, expect, it } from 'vitest';
import { placeCivicService } from '../src/editor/civic-buildings';
import { EntityFactory } from '../src/entities/factory';
import { Simulation } from '../src/simulation/simulation';
import { generateWorld } from '../src/world/generator';

const flatWorld = () => {
  const world = generateWorld(908, 12, 12);
  for (const tile of world.tiles) {
    tile.terrain = 'grass'; tile.elevation = 1; tile.slope = 'none'; tile.road = false;
    tile.zone = null; tile.entityId = null; tile.power = false; tile.pipe = false;
  }
  return world;
};

describe('integrated civic services, disasters, and progression', () => {
  it('creates persistence-ready service, disaster, reserve, and resilience defaults', () => {
    const world = generateWorld(11);
    expect(world.serviceBudgets).toEqual({ police: 100, fire: 100, health: 100, education: 100 });
    expect(world.disasterState).toEqual({ lastTick: 0, incidents: [] });
    expect(world.disasterStats).toEqual({ survived: 0, populationLost: 0, longestRecoveryMonths: 0 });
    expect(world.monthsWithPowerReserve).toBe(0);
  });

  it('places real road-accessible police, fire, and clinic facilities with distinct costs', () => {
    const world = flatWorld(); world.population = 200;
    for (const point of [{ x: 4, y: 5 }, { x: 6, y: 5 }, { x: 8, y: 5 }]) world.tiles[5 * world.width + point.x].road = true;
    expect(placeCivicService(world, { x: 4, y: 4 }, 'police').applied).toBe(true);
    expect(placeCivicService(world, { x: 6, y: 4 }, 'fire').applied).toBe(true);
    expect(placeCivicService(world, { x: 8, y: 4 }, 'clinic').applied).toBe(true);
    expect(world.entities.map(entity => entity.type)).toEqual(['police-station', 'fire-station', 'clinic']);
    expect(world.money).toBe(7500);
  });

  it('applies budget-scaled service cost and exposes live coverage outcomes', () => {
    const world = flatWorld(); world.population = 100;
    for (let x = 2; x <= 9; x++) world.tiles[5 * world.width + x].road = true;
    const police = EntityFactory.create(world, 'police-station', { x: 3, y: 4 }, { progress: 1 });
    world.tiles[4 * world.width + 3].entityId = police.id;
    const solar = EntityFactory.create(world, 'solar-panel', { x: 2, y: 3 }, { progress: 1 });
    world.tiles[3 * world.width + 2].entityId = solar.id;
    for (const point of [{ x: 2, y: 3 }, { x: 3, y: 3 }, { x: 3, y: 4 }]) world.tiles[point.y * world.width + point.x].power = true;
    world.tiles[3 * world.width + 4].zone = 'residential';
    world.serviceBudgets.police = 50;
    const sim = new Simulation(world);
    const analysis = sim.getCityServicesAnalysis();
    expect(analysis.services.police.budgetPercent).toBe(50);
    expect(analysis.services.police.monthlyCost).toBe(18);
    expect(analysis.services.police.coveragePercent).toBeGreaterThan(0);
    sim.setRunning(true); const before = world.money; sim.update(30);
    expect(world.money).toBeLessThanOrEqual(before - 18);
  });

  it('advances disasters only on simulation ticks and supplies progression context', () => {
    const world = flatWorld(); world.population = 120; world.experience = 80;
    const sim = new Simulation(world);
    sim.update(30);
    expect(world.tick).toBe(0);
    expect(world.disasterState.lastTick).toBe(0);
    sim.setRunning(true); sim.update(1);
    expect(world.tick).toBe(1);
    expect(world.disasterState.lastTick).toBe(1);
    world.population = 120;
    const progression = sim.getProgressionSnapshot();
    expect(progression.unlocks).toContain('school');
    expect(progression.unlocks).toContain('rail');
    expect(progression.unlocks).toContain('building-upgrades');
    expect(progression.score.total).toBeGreaterThan(0);
  });

  it('never resets a completed building to construction after disaster damage', () => {
    const world = flatWorld();
    const tile = { x: 5, y: 5 };
    const house = EntityFactory.create(world, 'residential-starter', tile, { progress: 1 });
    world.tiles[tile.y * world.width + tile.x].entityId = house.id;
    world.disasterState = {
      lastTick: 0,
      incidents: [{
        id: 'severe-storm:test', kind: 'severe-storm', origin: tile, affected: [tile],
        affectedEntityIds: [house.id], startedTick: 0, updatedTick: 0, status: 'active', damage: 70,
      }],
    };
    const sim = new Simulation(world);
    sim.setRunning(true);
    sim.update(1);
    expect(world.entities.find(entity => entity.id === house.id)?.progress).toBe(1);
    expect(world.tiles[tile.y * world.width + tile.x].entityId).toBe(house.id);
  });
});
