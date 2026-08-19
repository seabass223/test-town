import { describe, expect, it } from 'vitest';
import { indexOf } from '../src/core/contracts';
import { EntityFactory } from '../src/entities/factory';
import { generateWorld } from '../src/world/generator';
import { surfaceCorners } from '../src/rendering/primitives';
import { bridgeSpanGeometry, bridgeVisualSpec } from '../src/rendering/bridge-visuals';
import { emergencyBuildingGeometry } from '../src/rendering/emergency-visuals';

const camera = { x: 500, y: -110, zoom: 1, tileW: 25, tileH: 13 };

const flatWorld = () => {
  const world = generateWorld(440, 9, 7);
  for (const tile of world.tiles) {
    tile.terrain = 'grass'; tile.elevation = 0; tile.slope = 'none';
    tile.road = false; tile.bridge = null; tile.entityId = null;
  }
  return world;
};

describe('deterministic bridge renderer geometry', () => {
  it('describes one suspension component with land approaches and anchor blocks', () => {
    const world = flatWorld();
    for (let x = 2; x <= 6; x++) world.tiles[indexOf({ x, y: 3 }, world.width)].road = true;
    for (const x of [3, 4, 5]) {
      const tile = world.tiles[indexOf({ x, y: 3 }, world.width)];
      tile.terrain = 'river'; tile.bridge = 'suspension';
    }

    expect(bridgeSpanGeometry(world, { x: 4, y: 3 })).toEqual({
      kind: 'suspension',
      axis: 'x',
      component: [{ x: 3, y: 3 }, { x: 4, y: 3 }, { x: 5, y: 3 }],
      spanEnds: [{ x: 3, y: 3 }, { x: 5, y: 3 }],
      approaches: [{ x: 2, y: 3 }, { x: 6, y: 3 }],
      anchorTiles: [{ x: 2, y: 3 }, { x: 6, y: 3 }],
    });
  });

  it('keeps the concrete bridge preview explicitly identifiable', () => {
    expect(bridgeVisualSpec('concrete')).toMatchObject({ previewLabel: 'CONCRETE BRIDGE', pillars: true, cables: false });
    expect(bridgeVisualSpec('suspension')).toMatchObject({ previewLabel: 'SUSPENSION BRIDGE', pillars: false, cables: true });
  });
});

describe('deterministic emergency renderer geometry', () => {
  it('associates a hazard with every footprint tile and attaches it to the rendered roof', () => {
    const world = flatWorld();
    const entity = EntityFactory.create(world, 'power-plant', { x: 2, y: 2 }, { progress: 1 });
    world.entities.push(entity);
    for (const y of [2, 3]) for (const x of [2, 3]) world.tiles[indexOf({ x, y }, world.width)].entityId = entity.id;

    const geometry = emergencyBuildingGeometry(world, entity, camera);
    const tileWidth = camera.tileW * camera.zoom * 2;
    const tileHeight = camera.tileH * camera.zoom * 2;
    expect(geometry.footprintTiles).toEqual([
      { x: 2, y: 2 }, { x: 3, y: 2 },
      { x: 2, y: 3 }, { x: 3, y: 3 },
    ]);
    expect(geometry.footprint).toEqual({
      top: surfaceCorners({ x: 2, y: 2 }, camera, world, tileWidth, tileHeight).top,
      right: surfaceCorners({ x: 3, y: 2 }, camera, world, tileWidth, tileHeight).right,
      bottom: surfaceCorners({ x: 3, y: 3 }, camera, world, tileWidth, tileHeight).bottom,
      left: surfaceCorners({ x: 2, y: 3 }, camera, world, tileWidth, tileHeight).left,
    });
    expect(geometry.roofAttachment).toEqual(geometry.flameBases[1]);
    expect(new Set(geometry.flameBases.map(base => Math.round(base.x))).size).toBe(3);
    expect(geometry.flameBases[2].x - geometry.flameBases[0].x).toBeGreaterThan(camera.tileW * .3);
    expect(geometry.roofAttachment.y).toBeLessThan(geometry.footprint.top.y + tileHeight);
    expect(emergencyBuildingGeometry(world, entity, camera)).toEqual(geometry);
  });
});
