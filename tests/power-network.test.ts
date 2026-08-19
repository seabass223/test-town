import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/world/generator';
import { EntityFactory } from '../src/entities/factory';
import { placeRenewable } from '../src/editor/renewable-energy';
import { Simulation } from '../src/simulation/simulation';
import { analyzePowerNetwork, isTilePowered, unpoweredZoneGroups } from '../src/simulation/power-network';

const prepare = () => {
  const world = generateWorld(818, 10, 10);
  for (const tile of world.tiles) { tile.terrain = 'grass'; tile.road = false; tile.zone = null; tile.entityId = null; tile.power = false; }
  return world;
};
const at = (world: ReturnType<typeof prepare>, x: number, y: number) => world.tiles[y * world.width + x];
const wire = (world: ReturnType<typeof prepare>) => { for (const x of [2, 3, 4]) at(world, x, 2).power = true; };
const generator = (world: ReturnType<typeof prepare>) => { const entity = EntityFactory.create(world, 'solar-panel', { x: 1, y: 2 }, { progress: 1 }); at(world, 1, 2).entityId = entity.id; };

describe('connected electrical grid', () => {
  it('allows road-independent renewable placement', () => {
    const world = prepare();
    expect(placeRenewable(world, { x: 7, y: 7 }, 'solar')).toMatchObject({ applied: true, cost: 700 });
  });

  it('activates generation only through a continuous line reaching a residential or commercial zone', () => {
    const world = prepare(); generator(world); wire(world); at(world, 5, 2).zone = 'residential';
    expect(isTilePowered(world, { x: 5, y: 2 })).toBe(true);
    expect(analyzePowerNetwork(world).activeCapacity).toBe(40);
    at(world, 3, 2).power = false;
    expect(isTilePowered(world, { x: 5, y: 2 })).toBe(false);
    expect(analyzePowerNetwork(world).activeCapacity).toBe(0);
  });

  it('does not conduct electricity through empty contiguous zoning', () => {
    const world = prepare(); generator(world); wire(world);
    for (const [x, y, zone] of [[5, 2, 'residential'], [5, 3, 'residential'], [6, 3, 'commercial']] as const) at(world, x, y).zone = zone;
    at(world, 8, 8).zone = 'residential';
    expect(isTilePowered(world, { x: 5, y: 2 })).toBe(true);
    expect(isTilePowered(world, { x: 5, y: 3 })).toBe(false);
    expect(isTilePowered(world, { x: 6, y: 3 })).toBe(false);
    expect(isTilePowered(world, { x: 8, y: 8 })).toBe(false);
    expect(unpoweredZoneGroups(world).map(group => group.tiles.length).sort((a, b) => a - b)).toEqual([1, 2]);
  });

  it('propagates power recursively through cardinally adjacent buildings but not diagonals', () => {
    const world = prepare(); generator(world); wire(world);
    const addBuilding = (id: string, type: 'residential-starter' | 'industrial-starter' | 'school', x: number, y: number) => {
      const entity = EntityFactory.create(world, type, { x, y }, { id, progress: 1 });
      at(world, x, y).entityId = entity.id;
      return entity;
    };
    const a = addBuilding('power-a', 'residential-starter', 5, 2);
    const b = addBuilding('power-b', 'industrial-starter', 5, 3);
    const c = addBuilding('power-c', 'school', 6, 3);
    const diagonal = addBuilding('power-diagonal', 'residential-starter', 7, 4);

    let analysis = analyzePowerNetwork(world);
    expect(isTilePowered(world, a.tile, analysis)).toBe(true);
    expect(isTilePowered(world, b.tile, analysis)).toBe(true);
    expect(isTilePowered(world, c.tile, analysis)).toBe(true);
    expect(isTilePowered(world, diagonal.tile, analysis)).toBe(false);

    world.tiles[3 * world.width + 5].entityId = null;
    world.entities = world.entities.filter(entity => entity.id !== b.id);
    analysis = analyzePowerNetwork(world);
    expect(isTilePowered(world, c.tile, analysis)).toBe(false);
  });

  it('counts load and jobs through a powered cardinal building chain', () => {
    const world = prepare(); generator(world); wire(world); at(world, 5, 2).zone = 'residential'; at(world, 5, 3).zone = 'commercial';
    const residential = EntityFactory.create(world, 'residential-starter', { x: 5, y: 2 }, { progress: 1 }); at(world, 5, 2).entityId = residential.id;
    const commercial = EntityFactory.create(world, 'commercial-lowrise', { x: 5, y: 3 }, { progress: 1 }); at(world, 5, 3).entityId = commercial.id;
    new Simulation(world);
    expect(world.jobs).toBe(12);
    expect(world.powerDemand).toBe(24);
  });

  it('blocks unpowered development and develops a road-accessible wired zone', () => {
    const world = prepare(); generator(world); at(world, 5, 2).zone = 'residential'; at(world, 5, 4).road = true;
    const sim = new Simulation(world); sim.setRunning(true); sim.update(30);
    expect(world.entities.some(entity => entity.type === 'residential-starter')).toBe(false);
    wire(world); sim.update(30);
    expect(world.entities.some(entity => entity.type === 'residential-starter')).toBe(true);
  });

  it('counts twelve jobs from each powered 1x1 commercial building', () => {
    const world = prepare(); generator(world); wire(world); at(world, 5, 2).zone = 'commercial';
    const commercial = EntityFactory.create(world, 'commercial-lowrise', { x: 5, y: 2 }, { progress: 1 }); at(world, 5, 2).entityId = commercial.id;
    const sim = new Simulation(world);
    expect(world.jobs).toBe(12);
    at(world, 3, 2).power = false; sim.recalculate();
    expect(world.jobs).toBe(0);
  });

  it('returns one warning anchor per contiguous unpowered residential/commercial group', () => {
    const world = prepare();
    for (const [x, y] of [[1, 1], [2, 1], [2, 2], [7, 7]] as const) at(world, x, y).zone = y === 7 ? 'commercial' : 'residential';
    const groups = unpoweredZoneGroups(world);
    expect(groups.map(group => group.tiles.length).sort((a, b) => a - b)).toEqual([1, 3]);
    expect(groups.every(group => group.anchor && group.tiles.length > 0)).toBe(true);
  });
});
