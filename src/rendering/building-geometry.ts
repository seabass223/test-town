import type { GridPoint, ScreenPoint, WorldState } from '../core/contracts';
import type { IsoCamera } from '../world/coordinates';
import { surfaceCorners } from './primitives';

export type BuildingCorner = 'top' | 'right' | 'bottom' | 'left';
export type BuildingCorners = Record<BuildingCorner, ScreenPoint>;

export interface BuildingVolume {
  base: BuildingCorners;
  roof: BuildingCorners;
  southeast: readonly [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint];
  southwest: readonly [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint];
}

/** Full-tile, world-axis-aligned volume. No camera-facing billboard geometry. */
export const buildingVolume = (world: WorldState, point: GridPoint, camera: IsoCamera, height: number, footprintScale = 1, baseLift = 0): BuildingVolume => {
  const rawBase = surfaceCorners(point, camera, world, camera.tileW * camera.zoom * 2 * footprintScale, camera.tileH * camera.zoom * 2 * footprintScale);
  const base = Object.fromEntries(Object.entries(rawBase).map(([key, value]) => [key, { x: value.x, y: value.y - baseLift }])) as BuildingCorners;
  const roof = Object.fromEntries(Object.entries(base).map(([key, value]) => [key, { x: value.x, y: value.y - height }])) as BuildingCorners;
  return {
    base,
    roof,
    southeast: [base.right, base.bottom, roof.bottom, roof.right],
    southwest: [base.bottom, base.left, roof.left, roof.bottom],
  };
};

/** Stable spatial variation; save/reload and camera movement cannot change massing. */
export const commercialTypeFor = (point: GridPoint): 'commercial-lowrise' | 'commercial-tower' =>
  (point.x * 31 + point.y * 17) % 2 === 0 ? 'commercial-tower' : 'commercial-lowrise';
