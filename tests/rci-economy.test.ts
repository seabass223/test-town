import { describe, expect, it } from 'vitest';
import type { GridPoint, WorldState } from '../src/core/contracts';
import { EntityFactory } from '../src/entities/factory';
import { Simulation } from '../src/simulation/simulation';
import { DEFAULT_TAX_RATES } from '../src/simulation/urban-economy';
import { generateWorld } from '../src/world/generator';

const tile = (world: WorldState, point: GridPoint) => world.tiles[point.y * world.width + point.x];

const flatWorld = () => {
  const world = generateWorld(404, 10, 10);
  for (const current of world.tiles) {
    current.terrain = 'grass'; current.elevation = 1; current.slope = 'none';
    current.road = false; current.zone = null; current.entityId = null; current.power = false; current.pipe = false;
  }
  return world;
};

const addPoweredNeighborhood = (world: WorldState) => {
  const solar = EntityFactory.create(world, 'solar-panel', { x: 1, y: 2 }, { progress: 1 });
  tile(world, solar.tile).entityId = solar.id;
  for (const point of [{ x: 2, y: 2 }, { x: 3, y: 2 }, { x: 4, y: 2 }, { x: 4, y: 3 }]) tile(world, point).power = true;
  tile(world, { x: 4, y: 3 }).road = true;
  tile(world, { x: 4, y: 4 }).zone = 'residential';
  const house = EntityFactory.create(world, 'residential-starter', { x: 4, y: 4 }, { progress: 1 });
  tile(world, house.tile).entityId = house.id;
};

describe('deterministic RCI economy', () => {
  it('publishes normalized deterministic demand, land value, and default tax rates', () => {
    const first = generateWorld(91, 12, 12);
    const second = generateWorld(91, 12, 12);
    new Simulation(first); new Simulation(second);

    expect(first.taxRates).toEqual(DEFAULT_TAX_RATES);
    expect({ land: first.landValue, r: first.residentialDemand, c: first.commercialDemand, i: first.industrialDemand })
      .toEqual({ land: second.landValue, r: second.residentialDemand, c: second.commercialDemand, i: second.industrialDemand });
    for (const demand of [first.residentialDemand, first.commercialDemand, first.industrialDemand]) expect(demand).toBeGreaterThanOrEqual(-100);
    for (const demand of [first.residentialDemand, first.commercialDemand, first.industrialDemand]) expect(demand).toBeLessThanOrEqual(100);
    expect(first.landValue).toBeGreaterThanOrEqual(0);
    expect(first.landValue).toBeLessThanOrEqual(100);
  });

  it('raises land value for connected services and lowers it near powered pollution', () => {
    const world = flatWorld();
    tile(world, { x: 4, y: 4 }).zone = 'residential';
    new Simulation(world);
    const undevelopedValue = world.landValue;

    addPoweredNeighborhood(world);
    const school = EntityFactory.create(world, 'school', { x: 5, y: 3 }, { progress: 1 });
    tile(world, school.tile).entityId = school.id;
    tile(world, { x: 5, y: 2 }).power = true;
    const sim = new Simulation(world);
    const servicedValue = world.landValue;
    expect(servicedValue).toBeGreaterThan(undevelopedValue);

    tile(world, { x: 6, y: 4 }).zone = 'industrial';
    const factory = EntityFactory.create(world, 'industrial-starter', { x: 6, y: 4 }, { progress: 1 });
    tile(world, factory.tile).entityId = factory.id;
    tile(world, { x: 6, y: 2 }).power = true;
    tile(world, { x: 6, y: 3 }).power = true;
    sim.recalculate();
    expect(world.landValue).toBeLessThan(servicedValue);
  });

  it('higher sector taxes reduce demand and increase monthly tax income', () => {
    const lowTax = flatWorld(); addPoweredNeighborhood(lowTax);
    const highTax = structuredClone(lowTax);
    lowTax.taxRates = { residential: 5, commercial: 5, industrial: 5 };
    highTax.taxRates = { residential: 15, commercial: 15, industrial: 15 };

    const lowSimulation = new Simulation(lowTax);
    const highSimulation = new Simulation(highTax);
    expect(lowTax.residentialDemand).toBeGreaterThan(highTax.residentialDemand);
    expect(lowTax.commercialDemand).toBeGreaterThan(highTax.commercialDemand);
    expect(lowTax.industrialDemand).toBeGreaterThan(highTax.industrialDemand);

    lowSimulation.setRunning(true); highSimulation.setRunning(true);
    const lowMoney = lowTax.money; const highMoney = highTax.money;
    lowSimulation.update(30); highSimulation.update(30);
    expect(highTax.monthlyTaxIncome).toBeGreaterThan(lowTax.monthlyTaxIncome);
    expect(highTax.money - highMoney).toBeGreaterThan(lowTax.money - lowMoney);
  });
});
