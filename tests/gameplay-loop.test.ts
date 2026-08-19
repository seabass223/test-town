import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/world/generator';
import { placeSchool } from '../src/editor/civic-buildings';
import { EntityFactory } from '../src/entities/factory';
import { Simulation } from '../src/simulation/simulation';
import { PALETTE } from '../src/rendering/palette';

const prepare = () => {
  const world = generateWorld(77, 12, 12);
  for (const tile of world.tiles) {
    tile.terrain = 'grass'; tile.road = false; tile.zone = null; tile.entityId = null; tile.power = false; tile.pipe = false;
  }
  return world;
};

describe('residential-school-factory gameplay loop', () => {
  it('uses a blue industrial zone palette', () => {
    expect(PALETTE.industrial).toMatch(/^#(?:2f|3f|4f|5f|6f)[0-9a-f]{4}$/i);
  });

  it('unlocks and charges a manually selected school after residential growth', () => {
    const world = prepare();
    const point = { x: 5, y: 5 };
    world.tiles[5 * world.width + 3].road = true;
    world.tiles[5 * world.width + 5].zone = 'residential';
    expect(placeSchool(world, point).applied).toBe(false);
    world.population = 16;
    const result = placeSchool(world, point);
    expect(result).toMatchObject({ applied: true, cost: 1000 });
    expect(world.money).toBe(11000);
    expect(world.entities[0].type).toBe('school');
    expect(world.tiles[5 * world.width + 5].entityId).toBe(world.entities[0].id);
  });

  it('develops blue-zone factories, creates jobs and pollution, and combines work and school into happiness and income', () => {
    const world = prepare();
    world.tiles[4 * world.width + 4].road = true;
    for (const point of [{ x: 3, y: 5 }, { x: 4, y: 5 }]) {
      const tile = world.tiles[point.y * world.width + point.x];
      tile.zone = 'residential';
      const entity = EntityFactory.create(world, 'residential-starter', point, { progress: 1 });
      tile.entityId = entity.id;
    }
    world.tiles[5 * world.width + 5].zone = 'industrial';
    const panel = EntityFactory.create(world, 'solar-panel', { x: 5, y: 3 }, { progress: 1 });
    world.tiles[3 * world.width + 5].entityId = panel.id;
    for (const point of [{ x: 3, y: 4 }, { x: 4, y: 4 }, { x: 5, y: 4 }]) world.tiles[point.y * world.width + point.x].power = true;
    const sim = new Simulation(world);
    sim.setRunning(true);
    sim.update(30);
    expect(world.entities.some(entity => entity.type === 'industrial-starter')).toBe(true);
    sim.update(15);
    expect(world.population).toBe(16);
    expect(world.jobs).toBe(12);
    expect(world.pollution).toBe(6);
    const happinessBeforeSchool = world.happiness;

    world.tiles[5 * world.width + 3].zone = 'residential';
    const school = placeSchool(world, { x: 3, y: 5 });
    expect(school.applied).toBe(false); // occupied house cannot be replaced
    world.tiles[4 * world.width + 6].zone = 'residential';
    expect(placeSchool(world, { x: 6, y: 4 }).applied).toBe(true);
    sim.update(15);
    expect(world.happiness).toBeGreaterThan(happinessBeforeSchool);
    expect(world.happiness).toBeGreaterThanOrEqual(80);
    const beforeIncome = world.money;
    sim.update(30);
    expect(world.money).toBeGreaterThan(beforeIncome);
  });
});
