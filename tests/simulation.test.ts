import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/world/generator';
import { isRoadAccessible, Simulation } from '../src/simulation/simulation';
import { longestIndividualRecoveryMonths } from '../src/simulation/disaster-statistics';
import { EntityFactory } from '../src/entities/factory';

describe('simulation', () => {
  it('tracks the longest individual recovery instead of summing separate incidents', () => {
    const incidents = [
      { id: 'first', kind: 'fire' as const, origin: { x: 1, y: 1 }, affected: [{ x: 1, y: 1 }], affectedEntityIds: ['a'], startedTick: 0, updatedTick: 30, status: 'recovered' as const, damage: 0 },
      { id: 'second', kind: 'crime' as const, origin: { x: 2, y: 2 }, affected: [{ x: 2, y: 2 }], affectedEntityIds: ['b'], startedTick: 30, updatedTick: 60, status: 'recovered' as const, damage: 0 },
    ];
    expect(longestIndividualRecoveryMonths(incidents, 60)).toBe(1);
  });
  it('stays paused until explicitly started', () => { const world = generateWorld(1, 12, 12); const sim = new Simulation(world); sim.update(10); expect(world.tick).toBe(0); sim.setRunning(true); sim.update(1); expect(world.tick).toBeGreaterThan(0); });
  it('charges construction costs', () => { const world = generateWorld(1, 12, 12); const sim = new Simulation(world); expect(sim.spend(Simulation.cost('road'), 'Road')).toBe(true); expect(world.money).toBe(11920); });

  it('limits residential road access to two grid spaces', () => {
    const world = generateWorld(41, 12, 12);
    for (const tile of world.tiles) { tile.terrain = 'grass'; tile.road = false; }
    world.tiles[2 * world.width + 4].road = true;
    expect(isRoadAccessible(world, { x: 4, y: 4 }, 2)).toBe(true);
    expect(isRoadAccessible(world, { x: 4, y: 5 }, 2)).toBe(false);
  });

  it('develops accessible residential zones only while playing and raises population and income', () => {
    const world = generateWorld(42, 12, 12);
    for (const tile of world.tiles) { tile.terrain = 'grass'; tile.road = false; tile.zone = null; tile.entityId = null; }
    world.tiles[2 * world.width + 4].road = true;
    world.tiles[4 * world.width + 4].zone = 'residential';
    world.tiles[8 * world.width + 8].zone = 'residential';
    const panel = EntityFactory.create(world, 'solar-panel', { x: 3, y: 3 }, { progress: 1 });
    world.tiles[3 * world.width + 3].entityId = panel.id;
    world.tiles[4 * world.width + 3].power = true;
    const sim = new Simulation(world);
    sim.update(60);
    expect(world.entities.some(entity => entity.type === 'residential-starter')).toBe(false);
    sim.setRunning(true);
    sim.update(30);
    const house = world.entities.find(entity => entity.type === 'residential-starter');
    expect(house?.tile).toEqual({ x: 4, y: 4 });
    sim.update(15);
    expect(world.population).toBeGreaterThan(0);
    const moneyBeforeIncome = world.money;
    sim.update(15);
    expect(world.money).toBeGreaterThan(moneyBeforeIncome);
    expect(world.tiles[8 * world.width + 8].entityId).toBeNull();
  });
});
