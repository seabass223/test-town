import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/world/generator';
import { placeRenewable } from '../src/editor/renewable-energy';
import { EntityFactory } from '../src/entities/factory';
import { Simulation } from '../src/simulation/simulation';

const prepare = () => {
  const world = generateWorld(909, 12, 12);
  for (const tile of world.tiles) { tile.terrain = 'grass'; tile.road = false; tile.zone = null; tile.entityId = null; }
  world.tiles[5 * world.width + 4].road = true;
  return world;
};

describe('renewable electricity loop', () => {
  it('places paid one-block solar and wind generators without roads', () => {
    const world = prepare();
    const solar = placeRenewable(world, { x: 5, y: 5 }, 'solar');
    const wind = placeRenewable(world, { x: 6, y: 5 }, 'wind');
    expect(solar).toMatchObject({ applied: true, cost: 700 });
    expect(wind).toMatchObject({ applied: true, cost: 1100 });
    expect(world.money).toBe(10200);
    expect(world.entities.map(entity => entity.type)).toEqual(['solar-panel', 'wind-turbine']);
    expect(world.tiles[5 * world.width + 5].entityId).toBe(world.entities[0].id);
    expect(world.tiles[5 * world.width + 6].entityId).toBe(world.entities[1].id);
  });

  it('counts renewable capacity only after construction completes', () => {
    const world = prepare();
    placeRenewable(world, { x: 5, y: 5 }, 'solar');
    placeRenewable(world, { x: 6, y: 5 }, 'wind');
    world.tiles[3 * world.width + 5].zone = 'residential';
    world.tiles[4 * world.width + 5].power = true;
    world.tiles[4 * world.width + 6].power = true;
    const sim = new Simulation(world);
    expect(world.powerCapacity).toBe(0);
    sim.setRunning(true);
    sim.update(15);
    expect(world.powerCapacity).toBe(112);
    expect(world.powerDemand).toBe(0);
  });

  it('blocks residential development without spare generation capacity', () => {
    const unpowered = prepare();
    unpowered.tiles[5 * unpowered.width + 5].zone = 'residential';
    const noPower = new Simulation(unpowered); noPower.setRunning(true); noPower.update(30);
    expect(unpowered.entities).toHaveLength(0);

    const powered = prepare();
    powered.tiles[5 * powered.width + 5].zone = 'residential';
    const panelTile = powered.tiles[3 * powered.width + 5];
    const panel = EntityFactory.create(powered, 'solar-panel', { x: 5, y: 3 }, { progress: 1 });
    panelTile.entityId = panel.id;
    powered.tiles[4 * powered.width + 5].power = true;
    const withPower = new Simulation(powered); withPower.setRunning(true); withPower.update(30);
    expect(powered.entities.some(entity => entity.type === 'residential-starter')).toBe(true);
    withPower.update(15);
    expect(powered.powerDemand).toBeGreaterThan(0);
    expect(powered.powerCapacity).toBe(40);
  });
});
