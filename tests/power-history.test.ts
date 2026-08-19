import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/world/generator';
import { EntityFactory } from '../src/entities/factory';
import { Simulation } from '../src/simulation/simulation';

describe('electrical history', () => {
  it('records supply and sector consumption once per simulation tick', () => {
    const world = generateWorld(707, 8, 8);
    EntityFactory.create(world, 'solar-panel', { x: 1, y: 1 }, { progress: 1 });
    EntityFactory.create(world, 'residential-starter', { x: 2, y: 1 }, { progress: 1 });
    EntityFactory.create(world, 'commercial-lowrise', { x: 3, y: 1 }, { progress: 1 });
    world.tiles[1 * world.width + 2].zone = 'residential'; world.tiles[1 * world.width + 3].zone = 'commercial';
    for (const x of [1, 2, 3]) world.tiles[2 * world.width + x].power = true;
    const sim = new Simulation(world);
    expect(world.powerHistory).toEqual([{ tick: 0, available: 40, residential: 8, commercial: 16, totalDemand: 24 }]);
    sim.setRunning(true);
    sim.update(2);
    expect(world.powerHistory.map(sample => sample.tick)).toEqual([0, 1, 2]);
    expect(world.powerHistory.at(-1)).toEqual({ tick: 2, available: 40, residential: 8, commercial: 16, totalDemand: 24 });
  });

  it('keeps only the most recent 120 graph samples', () => {
    const world = generateWorld(708, 8, 8);
    const sim = new Simulation(world); sim.setRunning(true); sim.update(125);
    expect(world.powerHistory).toHaveLength(120);
    expect(world.powerHistory[0].tick).toBe(6);
    expect(world.powerHistory.at(-1)?.tick).toBe(125);
  });
});
