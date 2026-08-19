import type { GridPoint, ScreenPoint, ToolKind, WorldState } from '../core/contracts';
import type { IsoCamera } from '../world/coordinates';
import { screenToGrid } from '../world/coordinates';
import { surfaceElevation } from '../rendering/primitives';
import { EntityFactory } from '../entities/factory';
import { getBuildingDefinition } from '../entities/definitions';
import { indexOf } from '../core/contracts';
import { calculatePlacementCost, placeTileTool, validateEntityPlacement } from './tools';
import { prepareRoadRoute } from './bridges';

export type DragMode = 'none' | 'marquee' | 'route' | 'paint';
export type RouteToolKind = 'road' | 'power' | 'water';
export const dragModeForTool = (tool: ToolKind): DragMode => {
  if (tool === 'residential' || tool === 'commercial' || tool === 'industrial') return 'marquee';
  if (tool === 'road' || tool === 'power' || tool === 'water') return 'route';
  if (tool === 'select' || tool === 'grid-monitor' || tool === 'water-pump' || tool === 'water-tower') return 'none';
  return 'paint';
};

export const appendOrthogonalRoute = (route: readonly GridPoint[], next: GridPoint): GridPoint[] => {
  if (!route.length) return [{ ...next }];
  const result = route.map(point => ({ ...point }));
  const from = result[result.length - 1];
  if (from.x === next.x && from.y === next.y) return result;
  const previous = result.at(-2);
  const previousAxis = previous ? (previous.x !== from.x ? 'x' : previous.y !== from.y ? 'y' : null) : null;
  const dx = next.x - from.x; const dy = next.y - from.y;
  const firstAxis = dx && dy ? (previousAxis ?? (Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y')) : dx ? 'x' : 'y';
  const appendAxis = (axis: 'x' | 'y', target: GridPoint) => {
    let current = result[result.length - 1];
    while (current[axis] !== target[axis]) {
      const step = current[axis] < target[axis] ? 1 : -1;
      const nextPoint = axis === 'x' ? { x: current.x + step, y: current.y } : { x: current.x, y: current.y + step };
      const prior = result.at(-2);
      if (prior && prior.x === nextPoint.x && prior.y === nextPoint.y) result.pop();
      else result.push(nextPoint);
      current = result[result.length - 1];
    }
  };
  if (firstAxis === 'x') { appendAxis('x', next); appendAxis('y', next); }
  else { appendAxis('y', next); appendAxis('x', next); }
  return result;
};

export const summarizeRouteProjection = (world: WorldState, route: readonly GridPoint[], tool: RouteToolKind) => ({
  tileCount: new Set(route.map(point => `${point.x},${point.y}`)).size,
  cost: tool === 'road' ? prepareRoadRoute(world, route).totalCost : calculatePlacementCost(world, route, tool),
});

export const pointerToTile = (screen: ScreenPoint, camera: IsoCamera, world: WorldState): GridPoint => {
  let point = screenToGrid(screen, camera);
  point = { x: Math.max(0, Math.min(world.width - 1, point.x)), y: Math.max(0, Math.min(world.height - 1, point.y)) };
  for (let attempt = 0; attempt < 2; attempt++) {
    point = screenToGrid({ x: screen.x, y: screen.y + surfaceElevation(world, point) * camera.tileH * camera.zoom }, camera);
    point = { x: Math.max(0, Math.min(world.width - 1, point.x)), y: Math.max(0, Math.min(world.height - 1, point.y)) };
  }
  return { x: Math.max(0, Math.min(world.width - 1, point.x)), y: Math.max(0, Math.min(world.height - 1, point.y)) };
};

export const lineBetweenTiles = (from: GridPoint, to: GridPoint): GridPoint[] => {
  const points: GridPoint[] = [];
  const steps = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y));
  for (let step = 0; step <= steps; step++) {
    const amount = steps === 0 ? 0 : step / steps;
    points.push({ x: Math.round(from.x + (to.x - from.x) * amount), y: Math.round(from.y + (to.y - from.y) * amount) });
  }
  return points.filter((point, index, all) => index === all.findIndex((candidate) => candidate.x === point.x && candidate.y === point.y));
};

/** Inclusive grid rectangle used by zoning marquees, independent of terrain slope. */
export const rectangleBetweenTiles = (from: GridPoint, to: GridPoint): GridPoint[] => {
  const points: GridPoint[] = [];
  const minX = Math.min(from.x, to.x); const maxX = Math.max(from.x, to.x);
  const minY = Math.min(from.y, to.y); const maxY = Math.max(from.y, to.y);
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) points.push({ x, y });
  return points;
};

export const applyDrag = (world: WorldState, from: GridPoint, to: GridPoint, tool: ToolKind) => placeTileTool(world, lineBetweenTiles(from, to), tool);

export const placeEntity = (world: WorldState, type: string, tile: GridPoint) => {
  const definition = getBuildingDefinition(type);
  const validation = validateEntityPlacement(world, tile, type);
  if (!definition || !validation.valid) return { applied: false, cost: 0, reason: validation.reason };
  if (world.money < definition.cost) return { applied: false, cost: 0, reason: 'Insufficient funds.' };
  const entity = EntityFactory.create(world, type, tile);
  world.money -= definition.cost;
  world.tiles[indexOf(tile, world.width)].entityId = entity.id;
  return { applied: true, cost: definition.cost, entity };
};
