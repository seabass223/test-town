import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { WorldState } from '../src/core/contracts';
import { analyzePowerNetwork, isTilePowered } from '../src/simulation/power-network';

interface ShowcaseSave {
  version: number;
  fixture: { purpose: string; buildingCount: number; roadCount: number; railCount: number; railCorridors: Array<{ axis: 'x' | 'y'; fixed: number; from: number; to: number }>; gradeSeparations: number; station: { x: number; y: number } };
  world: WorldState;
}

const loadFixture = (): ShowcaseSave => JSON.parse(readFileSync('tests/fixtures/night-dense-showcase-save.json', 'utf8')) as ShowcaseSave;

describe('dense night showcase fixture', () => {
  it('is explicitly scoped as visual QA and covers the complete 25x25 district', () => {
    const save = loadFixture();
    expect(save.version).toBe(1);
    expect(save.fixture.purpose).toContain('not a progression/balance proof');
    expect(save.fixture.buildingCount).toBeGreaterThanOrEqual(370);
    expect(save.fixture.roadCount).toBe(205);
    expect(save.world.entities.filter(entity => entity.kind === 'building')).toHaveLength(save.fixture.buildingCount);
    expect(save.world.tiles.filter(tile => tile.road).length).toBeGreaterThanOrEqual(205);
  });

  it('contains two unmistakable perpendicular rail corridors, road crossings, and a station node', () => {
    const save = loadFixture();
    expect(save.fixture.railCorridors).toHaveLength(2);
    expect(new Set(save.fixture.railCorridors.map(corridor => corridor.axis))).toEqual(new Set(['x', 'y']));
    expect(save.fixture.railCount).toBeGreaterThanOrEqual(45);
    expect(save.world.tiles.filter(tile => tile.rail)).toHaveLength(save.fixture.railCount);
    expect(save.world.tiles.filter(tile => tile.rail && tile.road).length).toBeGreaterThanOrEqual(3);
    expect(save.fixture.gradeSeparations).toBe(save.world.tiles.filter(tile => tile.rail && tile.road).length);
    const station = save.world.tiles[save.fixture.station.y * save.world.width + save.fixture.station.x];
    expect(station).toMatchObject({ rail: true, railStation: true });
  });

  it('has no dangling entity references and uses several authored content families', () => {
    const save = loadFixture();
    const ids = new Set(save.world.entities.map(entity => entity.id));
    for (const tile of save.world.tiles) if (tile.entityId) expect(ids.has(tile.entityId)).toBe(true);
    expect(new Set(save.world.entities.map(entity => entity.type)).size).toBeGreaterThanOrEqual(16);
    expect(save.world.entities.some(entity => entity.type === 'commercial-lantern-tower')).toBe(true);
    expect(save.world.entities.some(entity => entity.type === 'commercial-market-hall')).toBe(true);
    expect(save.world.entities.some(entity => entity.type === 'industrial-warehouse')).toBe(true);
  });

  it('powers zoned blocks through one connected component and a real generator', () => {
    const save = loadFixture();
    const analysis = analyzePowerNetwork(save.world);
    expect(analysis.components.some(component => component.generatorIds.includes('showcase-wind-11-9'))).toBe(true);
    expect(isTilePowered(save.world, { x: 22, y: 22 }, analysis)).toBe(true);
    expect(isTilePowered(save.world, { x: 33, y: 33 }, analysis)).toBe(true);
  });
});
