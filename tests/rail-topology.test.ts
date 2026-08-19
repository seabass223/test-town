import { describe, expect, it } from 'vitest';
import { generateWorld, railNeighborMask } from '../src/world/generator';
import { dragModeForTool, lineBetweenTiles } from '../src/editor/interaction';
import { placeTileTool, validatePlacement } from '../src/editor/tools';
import { RAIL_COST, RAIL_UNLOCK_POPULATION, railMovementPhase } from '../src/rendering/rail-visuals';

describe('functional rail topology', () => {
  it('derives deterministic cardinal topology masks from persisted rail tiles', () => {
    const world = generateWorld(44, 12, 12);
    for (const tile of world.tiles) { tile.terrain = 'grass'; tile.rail = false; }
    const center = { x: 5, y: 5 };
    for (const point of [center, { x: 5, y: 4 }, { x: 6, y: 5 }, { x: 5, y: 6 }]) world.tiles[point.y * world.width + point.x].rail = true;
    expect(railNeighborMask(world, center)).toBe(1 | 2 | 4);
    expect(railNeighborMask(world, { x: 5, y: 4 })).toBe(4);
    expect(railNeighborMask(world, center)).toBe(railNeighborMask(world, center));
  });

  it('uses continuous drag and charges only newly placed unlocked rail tiles', () => {
    const world = generateWorld(45, 12, 12);
    for (const tile of world.tiles) { tile.terrain = 'grass'; tile.entityId = null; tile.zone = null; tile.rail = false; }
    world.population = RAIL_UNLOCK_POPULATION;
    world.money = RAIL_COST * 4;
    const points = lineBetweenTiles({ x: 3, y: 5 }, { x: 6, y: 5 });
    expect(dragModeForTool('rail')).toBe('paint');
    expect(placeTileTool(world, points, 'rail')).toMatchObject({ applied: true, cost: RAIL_COST * 4 });
    expect(points.every(point => world.tiles[point.y * world.width + point.x].rail)).toBe(true);
    expect(validatePlacement(world, points[0], 'rail')).toMatchObject({ valid: false, reason: 'Rail is already present.' });
  });

  it('reports the unlock requirement before evaluating construction cost', () => {
    const world = generateWorld(46, 12, 12);
    world.population = RAIL_UNLOCK_POPULATION - 1;
    expect(validatePlacement(world, { x: 5, y: 5 }, 'rail')).toMatchObject({
      valid: false,
      reason: `Rail unlocks at ${RAIL_UNLOCK_POPULATION} residents.`,
      cost: 0,
    });
  });

  it('allows road crossings but deletion removes rail and its station flag', () => {
    const world = generateWorld(47, 12, 12);
    const point = { x: 5, y: 5 };
    const tile = world.tiles[point.y * world.width + point.x];
    tile.terrain = 'grass'; tile.road = true; tile.zone = null; tile.entityId = null;
    world.population = RAIL_UNLOCK_POPULATION;
    expect(placeTileTool(world, [point], 'rail').applied).toBe(true);
    tile.railStation = true;
    expect(placeTileTool(world, [point], 'delete').applied).toBe(true);
    expect(tile).toMatchObject({ rail: false, railStation: false, road: false });
  });

  it('moves deterministically from simulation ticks and remains frozen without tick changes', () => {
    expect(railMovementPhase(120, 24)).toBe(railMovementPhase(120, 24));
    expect(railMovementPhase(121, 24)).not.toBe(railMovementPhase(120, 24));
    const pausedTick = 120;
    expect(railMovementPhase(pausedTick, 24)).toBe(railMovementPhase(pausedTick, 24));
    expect(railMovementPhase(120 + 24, 24)).toBe(railMovementPhase(120, 24));
  });
});
