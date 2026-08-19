import type { EntityState, GridPoint, ScreenPoint, WorldState } from '../core/contracts';
import { getBuildingDefinition } from '../entities/definitions';
import type { IsoCamera } from '../world/coordinates';
import { buildingNightProfile } from './night-visuals';
import { buildingVolume } from './building-geometry';
import { surfaceCorners } from './primitives';

export interface EmergencyBuildingGeometry {
  footprintTiles: GridPoint[];
  footprint: Record<'top' | 'right' | 'bottom' | 'left', ScreenPoint>;
  roofAttachment: ScreenPoint;
  flameBases: readonly [ScreenPoint, ScreenPoint, ScreenPoint];
}

const mix = (a: ScreenPoint, b: ScreenPoint, amount: number): ScreenPoint => ({
  x: a.x + (b.x - a.x) * amount,
  y: a.y + (b.y - a.y) * amount,
});

/** Stable building-owned geometry shared by emergency effects and render tests. */
export const emergencyBuildingGeometry = (world: WorldState, entity: EntityState, camera: IsoCamera): EmergencyBuildingGeometry => {
  const definition = getBuildingDefinition(entity.type);
  if (!definition) throw new Error(`Unknown emergency building type: ${entity.type}`);
  const { width, height } = definition.footprint;
  const tileWidth = camera.tileW * camera.zoom * 2;
  const tileHeight = camera.tileH * camera.zoom * 2;
  const footprintTiles: GridPoint[] = [];
  for (let y = entity.tile.y; y < entity.tile.y + height; y++) {
    for (let x = entity.tile.x; x < entity.tile.x + width; x++) footprintTiles.push({ x, y });
  }
  const footprint = {
    top: surfaceCorners(entity.tile, camera, world, tileWidth, tileHeight).top,
    right: surfaceCorners({ x: entity.tile.x + width - 1, y: entity.tile.y }, camera, world, tileWidth, tileHeight).right,
    bottom: surfaceCorners({ x: entity.tile.x + width - 1, y: entity.tile.y + height - 1 }, camera, world, tileWidth, tileHeight).bottom,
    left: surfaceCorners({ x: entity.tile.x, y: entity.tile.y + height - 1 }, camera, world, tileWidth, tileHeight).left,
  };
  const profile = buildingNightProfile(world.seed, entity.tile, entity.type, definition.visual.stories);
  const stories = entity.progress < 1 ? .65 : definition.visual.stories;
  const massScale = entity.type === 'residential-apartment'
    ? Math.max(.82, profile.footprintScale)
    : definition.visual.style === 'school' ? .84 : profile.footprintScale;
  const massHeight = Math.max(7, stories * 10 * camera.zoom * profile.heightScale);
  const roof = buildingVolume(world, entity.tile, camera, massHeight, massScale, 3 * camera.zoom).roof;
  const center = mix(roof.top, roof.bottom, .5);
  const flameBases = [mix(roof.left, roof.right, .25), center, mix(roof.left, roof.right, .75)] as const;
  return { footprintTiles, footprint, roofAttachment: flameBases[1], flameBases };
};
