import { describe, expect, it } from 'vitest';
import type { WorldState } from '../src/core/contracts';
import { EntityFactory } from '../src/entities/factory';
import { Simulation } from '../src/simulation/simulation';
import { generateWorld } from '../src/world/generator';
import { upgradeBuilding } from '../src/editor/building-upgrades';

const prepare = () => {
  const world = generateWorld(1818, 12, 12);
  for (const tile of world.tiles) { tile.terrain = 'grass'; tile.elevation = 1; tile.slope = 'none'; tile.road = false; tile.zone = null; tile.entityId = null; tile.power = false; tile.pipe = false; }
  return world;
};
const tile = (world: WorldState, x: number, y: number) => world.tiles[y * world.width + x];
const connectPoweredFactory = (world: WorldState) => {
  tile(world, 5, 2).zone = 'residential';
  const solar = EntityFactory.create(world, 'solar-panel', { x: 1, y: 2 }, { progress: 1 }); tile(world, 1, 2).entityId = solar.id;
  for (const point of [
    { x: 2, y: 2 }, { x: 3, y: 2 }, { x: 4, y: 2 }, { x: 4, y: 3 },
    { x: 4, y: 1 }, { x: 4, y: 0 }, { x: 5, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 1 },
  ]) tile(world, point.x, point.y).power = true;
  tile(world, 5, 3).zone = 'industrial';
  const factory = EntityFactory.create(world, 'industrial-starter', { x: 5, y: 3 }, { progress: 1 }); tile(world, 5, 3).entityId = factory.id;
};
const economy = (world: WorldState) => world as WorldState & { rawMaterials: number; finishedGoods: number; experience: number; pollution: number };

describe('industrial production and upgrade loop', () => {
  it('produces raw materials monthly and derives pollution from a powered factory', () => {
    const world = prepare(); connectPoweredFactory(world);
    const sim = new Simulation(world); sim.setRunning(true); sim.update(30);
    expect(economy(world).rawMaterials).toBe(2);
    expect(economy(world).pollution).toBe(6);
  });

  it('uses one powered commercial building to craft two raw materials into one finished good monthly', () => {
    const world = prepare(); connectPoweredFactory(world);
    tile(world, 5, 2).zone = 'commercial';
    const shop = EntityFactory.create(world, 'commercial-lowrise', { x: 5, y: 2 }, { progress: 1 }); tile(world, 5, 2).entityId = shop.id;
    const sim = new Simulation(world); sim.setRunning(true); sim.update(30);
    expect(economy(world).rawMaterials).toBe(0);
    expect(economy(world).finishedGoods).toBe(1);
  });

  it('does not produce or pollute when a factory loses electricity', () => {
    const world = prepare(); connectPoweredFactory(world); tile(world, 4, 3).power = false;
    const sim = new Simulation(world); sim.setRunning(true); sim.update(30);
    expect(economy(world).rawMaterials).toBe(0);
    expect(economy(world).pollution).toBe(0);
  });

  it('spends goods and coins to upgrade a powered starter house into a townhouse', () => {
    const world = prepare(); connectPoweredFactory(world); tile(world, 6, 2).zone = 'residential';
    const house = EntityFactory.create(world, 'residential-starter', { x: 6, y: 2 }, { progress: 1 }); tile(world, 6, 2).entityId = house.id;
    world.finishedGoods = 2;
    const result = upgradeBuilding(world, { x: 6, y: 2 });
    expect(result).toMatchObject({ applied: true, coins: 250, goods: 2, experience: 5, type: 'residential-townhouse' });
    expect(house.type).toBe('residential-townhouse');
    expect(world.money).toBe(11750);
    expect(world.finishedGoods).toBe(0);
    expect(world.experience).toBe(5);
  });

  it('paces an apartment upgrade behind XP and four more finished goods', () => {
    const world = prepare(); connectPoweredFactory(world); tile(world, 6, 2).zone = 'residential';
    const house = EntityFactory.create(world, 'residential-townhouse', { x: 6, y: 2 }, { progress: 1 }); tile(world, 6, 2).entityId = house.id;
    world.finishedGoods = 4; world.experience = 5;
    const result = upgradeBuilding(world, { x: 6, y: 2 });
    expect(result).toMatchObject({ applied: true, coins: 500, goods: 4, experience: 10, type: 'residential-apartment' });
    new Simulation(world);
    expect(world.population).toBe(20);
    expect(world.powerDemand).toBe(32);
    expect(world.experience).toBe(15);
  });

  it('upgrades a commercial low-rise but never spends partially when goods are missing', () => {
    const world = prepare(); connectPoweredFactory(world); tile(world, 5, 2).zone = 'commercial';
    const shop = EntityFactory.create(world, 'commercial-lowrise', { x: 5, y: 2 }, { progress: 1 }); tile(world, 5, 2).entityId = shop.id;
    const money = world.money;
    expect(upgradeBuilding(world, { x: 5, y: 2 })).toMatchObject({ applied: false });
    expect({ money: world.money, goods: world.finishedGoods, type: shop.type }).toEqual({ money, goods: 0, type: 'commercial-lowrise' });
    world.finishedGoods = 3;
    expect(upgradeBuilding(world, { x: 5, y: 2 })).toMatchObject({ applied: true, type: 'commercial-tower', coins: 350, goods: 3, experience: 4 });
  });

  it('subtracts factory pollution from city happiness', () => {
    const world = prepare(); connectPoweredFactory(world); tile(world, 6, 2).zone = 'residential';
    const house = EntityFactory.create(world, 'residential-starter', { x: 6, y: 2 }, { progress: 1 }); tile(world, 6, 2).entityId = house.id;
    new Simulation(world);
    expect(world.population).toBe(8);
    expect(world.jobs).toBe(12);
    expect(world.pollution).toBe(6);
    expect(world.happiness).toBe(74);
  });

  it('rejects a load-increasing upgrade when its local grid has no spare capacity', () => {
    const world = prepare(); connectPoweredFactory(world); tile(world, 5, 2).zone = 'residential'; tile(world, 6, 2).zone = 'residential'; tile(world, 5, 1).zone = 'commercial';
    const house = EntityFactory.create(world, 'residential-starter', { x: 6, y: 2 }, { progress: 1 }); tile(world, 6, 2).entityId = house.id;
    const shop = EntityFactory.create(world, 'commercial-lowrise', { x: 5, y: 1 }, { progress: 1 }); tile(world, 5, 1).entityId = shop.id;
    world.finishedGoods = 2; new Simulation(world);
    expect(world.powerDemand).toBe(40);
    const before = { money: world.money, goods: world.finishedGoods, xp: world.experience, type: house.type };
    expect(upgradeBuilding(world, { x: 6, y: 2 })).toMatchObject({ applied: false, message: 'Grid needs 4 more kWh/tick for this upgrade.' });
    expect({ money: world.money, goods: world.finishedGoods, xp: world.experience, type: house.type }).toEqual(before);
  });
});
