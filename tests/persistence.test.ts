import { beforeEach, describe, expect, it } from 'vitest';
import { SaveRepository } from '../src/simulation/persistence';
import { generateWorld } from '../src/world/generator';
import { EntityFactory } from '../src/entities/factory';

const values = new Map<string, string>();
beforeEach(() => {
  values.clear();
  Object.assign(globalThis, { localStorage: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  } });
});

describe('production economy persistence', () => {
  it('migrates an existing v1 city with zero production inventory', () => {
    const oldWorld = generateWorld(9);
    const legacy = oldWorld as unknown as Record<string, unknown>;
    delete legacy.rawMaterials; delete legacy.finishedGoods; delete legacy.experience; delete legacy.pollution;
    values.set('sim-city-95-save-v1', JSON.stringify({ version: 1, world: oldWorld }));
    const loaded = new SaveRepository().load()!;
    expect({ raw: loaded.rawMaterials, goods: loaded.finishedGoods, xp: loaded.experience, pollution: loaded.pollution }).toEqual({ raw: 0, goods: 0, xp: 0, pollution: 0 });
  });

  it('migrates legacy cities with default RCI, land-value, and tax fields', () => {
    const oldWorld = generateWorld(12);
    const legacy = oldWorld as unknown as Record<string, unknown>;
    for (const field of ['residentialDemand', 'commercialDemand', 'industrialDemand', 'landValue', 'taxRates', 'monthlyTaxIncome']) delete legacy[field];
    values.set('sim-city-95-save-v1', JSON.stringify({ version: 1, world: oldWorld }));

    expect(new SaveRepository().load()).toMatchObject({
      residentialDemand: 0, commercialDemand: 0, industrialDemand: 0, landValue: 0,
      taxRates: { residential: 9, commercial: 9, industrial: 9 }, monthlyTaxIncome: 0,
    });
  });

  it('normalizes partial nested emergency state and statistics without NaN counters', () => {
    const oldWorld = generateWorld(121, 8, 8);
    const house = EntityFactory.create(oldWorld, 'residential-starter', { x: 2, y: 2 }, { progress: 1 });
    oldWorld.tiles[2 * oldWorld.width + 2].entityId = house.id;
    Object.assign(oldWorld as unknown as Record<string, unknown>, {
      disasterState: { incidents: [{ id: 'legacy-fire', kind: 'fire', origin: house.tile, affected: [house.tile], status: 'active', damage: 40 }] },
      disasterStats: { survived: 2 },
    });
    values.set('sim-city-95-save-v1', JSON.stringify({ version: 1, world: oldWorld }));

    const loaded = new SaveRepository().load()!;
    expect(loaded.disasterState.lastTick).toBe(loaded.tick);
    expect(loaded.disasterState.incidents[0]).toMatchObject({
      id: 'legacy-fire', startedTick: loaded.tick, updatedTick: loaded.tick, affectedEntityIds: [house.id],
    });
    expect(loaded.disasterStats).toEqual({ survived: 2, populationLost: 0, longestRecoveryMonths: 0 });
  });

  it('round-trips production inventory, experience, and rail topology', () => {
    const world = generateWorld(10); world.rawMaterials = 7; world.finishedGoods = 3; world.experience = 14; world.pollution = 12;
    const townhouse = EntityFactory.create(world, 'residential-townhouse', { x: 4, y: 4 }, { progress: 1 }); world.tiles[4 * world.width + 4].entityId = townhouse.id;
    const factory = EntityFactory.create(world, 'industrial-starter', { x: 5, y: 4 }, { progress: 1 }); world.tiles[4 * world.width + 5].entityId = factory.id;
    world.tiles[6 * world.width + 6].rail = true;
    world.tiles[6 * world.width + 6].railStation = true;
    const saves = new SaveRepository(); saves.save(world);
    const loaded = saves.load()!;
    expect(loaded).toMatchObject({ rawMaterials: 7, finishedGoods: 3, experience: 14, pollution: 12 });
    expect(loaded.entities.map(entity => entity.type)).toEqual(['residential-townhouse', 'industrial-starter']);
    expect(loaded.tiles[6 * loaded.width + 6]).toMatchObject({ rail: true, railStation: true });
  });

  it('migrates legacy tile records with empty rail defaults', () => {
    const oldWorld = generateWorld(13);
    for (const tile of oldWorld.tiles as unknown as Array<Record<string, unknown>>) {
      delete tile.pipe;
      delete tile.rail;
      delete tile.railStation;
    }
    values.set('sim-city-95-save-v1', JSON.stringify({ version: 1, world: oldWorld }));
    const loaded = new SaveRepository().load()!;
    expect(loaded.tiles.every(tile => tile.pipe === false && tile.rail === false && tile.railStation === false)).toBe(true);
  });

  it('allocates a collision-free deterministic entity ID after loading at the same tick', () => {
    const world = generateWorld(131, 12, 12); world.tick = 17;
    const first = EntityFactory.create(world, 'water-pump', { x: 1, y: 1 });
    const saves = new SaveRepository(); saves.save(world);
    const loaded = saves.load()!;
    const next = EntityFactory.create(loaded, 'water-pump', { x: 2, y: 1 });
    expect(first.id).toBe('water-pump-17-0');
    expect(next.id).toBe('water-pump-17-1');
    expect(new Set(loaded.entities.map(entity => entity.id)).size).toBe(loaded.entities.length);
  });

  it('migrates legacy multi-tile tower occupancy to the compact anchor tile', () => {
    const world = generateWorld(818, 12, 12);
    const pump = EntityFactory.create(world, 'water-pump', { x: 2, y: 2 }, { progress: 1 });
    world.tiles[2 * world.width + 2].entityId = pump.id;
    const tower = EntityFactory.create(world, 'water-tower', { x: 5, y: 5 }, { progress: 1 });
    for (const point of [{ x: 5, y: 5 }, { x: 6, y: 5 }, { x: 5, y: 6 }, { x: 6, y: 6 }]) world.tiles[point.y * world.width + point.x].entityId = tower.id;
    for (let x = 2; x <= 6; x++) world.tiles[2 * world.width + x].pipe = true;
    const saves = new SaveRepository(); saves.save(world);
    const loaded = saves.load()!;
    expect(loaded.entities.map(entity => entity.type)).toEqual(['water-pump', 'water-tower']);
    expect(loaded.tiles.filter(tile => tile.entityId === tower.id)).toHaveLength(1);
    expect(loaded.tiles[5 * loaded.width + 5].entityId).toBe(tower.id);
    expect(loaded.tiles.filter(tile => tile.pipe)).toHaveLength(5);
  });
});
