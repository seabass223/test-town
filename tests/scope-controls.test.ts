import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/world/generator';
import { EntityFactory } from '../src/entities/factory';
import { buildScopeOptions } from '../src/ui/scope-controls';

const add = (world: ReturnType<typeof generateWorld>, type: string, x: number, y: number, progress = 1) => {
  const entity = EntityFactory.create(world, type, { x, y }, { progress });
  world.tiles[y * world.width + x].entityId = entity.id;
  return entity;
};

describe('keyboard Scope controls', () => {
  it('separates completed response facilities from inspectable buildings and marks emergencies', () => {
    const world = generateWorld(55, 8, 8);
    const fire = add(world, 'fire-station', 1, 1);
    add(world, 'clinic', 2, 1, .5);
    const house = add(world, 'residential-starter', 4, 4);
    world.disasterState.incidents = [{ id: 'fire-1', kind: 'fire', origin: house.tile, affected: [house.tile], affectedEntityIds: [house.id], startedTick: 2, updatedTick: 2, status: 'active', damage: 30 }];

    const options = buildScopeOptions(world);
    expect(options.facilities).toEqual([{ id: fire.id, label: 'Engine House — completed' }]);
    expect(options.buildings).toContainEqual({ id: house.id, label: 'Starter House — ACTIVE FIRE' });
    expect(options.buildings.some(option => option.label.includes('Community Clinic'))).toBe(true);
  });
});
