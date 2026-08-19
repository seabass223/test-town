import type { GridPoint, ScreenPoint, Tile, TerrainFaceDirection, WorldState } from '../core/contracts';
import type { IsoCamera } from '../world/coordinates';
import { gridToScreen } from '../world/coordinates';
import { isWaterTerrain } from './palette';

export const tileCenter = (point: GridPoint, camera: IsoCamera, elevation = 0): ScreenPoint => {
  const center = gridToScreen(point, camera);
  return { x: center.x, y: center.y - elevation * camera.tileH * camera.zoom };
};

const touchingTiles = (world: WorldState, points: GridPoint[]) => points.map(point => point.x >= 0 && point.y >= 0 && point.x < world.width && point.y < world.height ? world.tiles[point.y * world.width + point.x] : undefined).filter((tile): tile is Tile => Boolean(tile));

const cornerTouchingPoints = (point: GridPoint, corner: 'top' | 'right' | 'bottom' | 'left'): GridPoint[] => {
  const { x, y } = point;
  if (corner === 'top') return [{ x, y }, { x: x - 1, y }, { x, y: y - 1 }, { x: x - 1, y: y - 1 }];
  if (corner === 'right') return [{ x, y }, { x: x + 1, y }, { x, y: y - 1 }, { x: x + 1, y: y - 1 }];
  if (corner === 'bottom') return [{ x, y }, { x: x + 1, y }, { x, y: y + 1 }, { x: x + 1, y: y + 1 }];
  return [{ x, y }, { x: x - 1, y }, { x, y: y + 1 }, { x: x - 1, y: y + 1 }];
};

export const surfaceCornerElevations = (world: WorldState, point: GridPoint): Record<'top' | 'right' | 'bottom' | 'left', number> => {
  const current = world.tiles[point.y * world.width + point.x];
  const elevation = (corner: 'top' | 'right' | 'bottom' | 'left') => {
    if (isWaterTerrain(current.terrain)) return current.elevation;
    const tiles = touchingTiles(world, cornerTouchingPoints(point, corner));
    const water = tiles.filter(tile => isWaterTerrain(tile.terrain));
    return water.length ? Math.min(...water.map(tile => tile.elevation)) : Math.max(...tiles.map(tile => tile.elevation));
  };
  return { top: elevation('top'), right: elevation('right'), bottom: elevation('bottom'), left: elevation('left') };
};

export const surfaceElevation = (world: WorldState, point: GridPoint): number => {
  const corners = surfaceCornerElevations(world, point);
  return (corners.top + corners.right + corners.bottom + corners.left) / 4;
};

export const faceDirectionFromCornerElevations = (corners: Record<'top' | 'right' | 'bottom' | 'left', number>): TerrainFaceDirection => {
  const downhillX = (corners.left - corners.right) / 2;
  const downhillY = (corners.top - corners.bottom) / 2;
  if (Math.hypot(downhillX, downhillY) < 0.01) return 'up';
  const sector = ((Math.round(Math.atan2(downhillY, downhillX) / (Math.PI / 4)) % 8) + 8) % 8;
  return ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'northwest', 'northeast'][sector] as TerrainFaceDirection;
};

export const surfaceFaceDirection = (world: WorldState, point: GridPoint): TerrainFaceDirection => {
  const tile = world.tiles[point.y * world.width + point.x];
  if (isWaterTerrain(tile.terrain)) return 'up';
  return faceDirectionFromCornerElevations(surfaceCornerElevations(world, point));
};

export const surfaceCorners = (point: GridPoint, camera: IsoCamera, world: WorldState, width: number, height: number): Record<'top' | 'right' | 'bottom' | 'left', ScreenPoint> => {
  const center = tileCenter(point, camera, 0);
  const raw = {
    top: { x: center.x, y: center.y - height / 2 }, right: { x: center.x + width / 2, y: center.y },
    bottom: { x: center.x, y: center.y + height / 2 }, left: { x: center.x - width / 2, y: center.y },
  };
  const step = camera.tileH * camera.zoom;
  const elevations = surfaceCornerElevations(world, point);
  return Object.fromEntries(Object.entries(raw).map(([name, corner]) => [name, { x: corner.x, y: corner.y - elevations[name as keyof typeof elevations] * step }])) as typeof raw;
};

export const surfaceCornersAtElevation = (point: GridPoint, camera: IsoCamera, width: number, height: number, elevation: number): Record<'top' | 'right' | 'bottom' | 'left', ScreenPoint> => {
  const center = tileCenter(point, camera, 0);
  const lift = elevation * camera.tileH * camera.zoom;
  return {
    top: { x: center.x, y: center.y - height / 2 - lift }, right: { x: center.x + width / 2, y: center.y - lift },
    bottom: { x: center.x, y: center.y + height / 2 - lift }, left: { x: center.x - width / 2, y: center.y - lift },
  };
};

export const diamond = (ctx: CanvasRenderingContext2D, center: ScreenPoint, width: number, height: number) => {
  ctx.beginPath();
  ctx.moveTo(center.x, center.y - height / 2);
  ctx.lineTo(center.x + width / 2, center.y);
  ctx.lineTo(center.x, center.y + height / 2);
  ctx.lineTo(center.x - width / 2, center.y);
  ctx.closePath();
};

export const drawDiamond = (ctx: CanvasRenderingContext2D, center: ScreenPoint, width: number, height: number, fill: string | CanvasGradient | CanvasPattern, stroke?: string) => {
  diamond(ctx, center, width, height);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
};

export const drawPixelLine = (ctx: CanvasRenderingContext2D, points: ScreenPoint[], color: string, width: number) => {
  if (points.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'square';
  ctx.stroke();
};
