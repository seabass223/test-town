import type { GridPoint, ToolKind, WorldState } from '../core/contracts';
import { indexOf, inBounds } from '../core/contracts';
import { costForTool, validatePlacement, type ToolResult } from './tools';

export const CONCRETE_BRIDGE_SURCHARGE = 200;
export const SUSPENSION_BRIDGE_UPGRADE_COST = 350;

export interface RoadRouteRequest {
  route: GridPoint[];
  points: GridPoint[];
  bridgeTiles: GridPoint[];
  requiresConfirmation: boolean;
  roadCost: number;
  bridgeCost: number;
  totalCost: number;
  valid: boolean;
  reason?: string;
}

export interface RoadRouteResult extends ToolResult { cancelled?: boolean; }

const keyOf = (point: GridPoint) => `${point.x},${point.y}`;
const naturalWater = (world: WorldState, point: GridPoint) => {
  const terrain = world.tiles[indexOf(point, world.width)].terrain;
  return terrain === 'river' || terrain === 'lake' || terrain === 'ocean';
};

const uniquePoints = (points: readonly GridPoint[]) => [...new Map(points.map(point => [keyOf(point), { ...point }])).values()];

export const prepareRoadRoute = (world: WorldState, route: readonly GridPoint[]): RoadRouteRequest => {
  const points = uniquePoints(route);
  let reason: string | undefined;
  for (let position = 0; position < route.length; position++) {
    const point = route[position];
    if (!inBounds(point, world.width, world.height)) { reason = 'Outside city limits.'; break; }
    if (position > 0) {
      const previous = route[position - 1];
      if (Math.abs(point.x - previous.x) + Math.abs(point.y - previous.y) !== 1) { reason = 'Road routes must be cardinal and contiguous.'; break; }
    }
  }
  const bridgeTiles = reason ? [] : points.filter(point => naturalWater(world, point));
  if (!reason && bridgeTiles.length > 0 && points.length > 1) {
    const start = world.tiles[indexOf(points[0], world.width)];
    const end = world.tiles[indexOf(points[points.length - 1], world.width)];
    if (naturalWater(world, points[0]) || naturalWater(world, points[points.length - 1])) reason = 'Road bridges must start and end on land.';
    else if (start.elevation !== end.elevation) reason = 'Road bridge endpoints must be at the same elevation.';
  }
  if (!reason) for (const point of points) {
    if (naturalWater(world, point)) {
      const tile = world.tiles[indexOf(point, world.width)];
      if (tile.entityId !== null || tile.zone !== null) { reason = 'Clear the water crossing before building a bridge.'; break; }
    } else {
      const check = validatePlacement(world, point, 'road');
      if (!check.valid) { reason = check.reason ?? 'Invalid road route.'; break; }
    }
  }
  const roadCost = reason ? 0 : points.reduce((sum, point) => sum + (world.tiles[indexOf(point, world.width)].road ? 0 : costForTool('road' as ToolKind)), 0);
  const bridgeCost = reason ? 0 : bridgeTiles.reduce((sum, point) => sum + (world.tiles[indexOf(point, world.width)].bridge ? 0 : CONCRETE_BRIDGE_SURCHARGE), 0);
  return { route: route.map(point => ({ ...point })), points, bridgeTiles, requiresConfirmation: bridgeTiles.length > 0, roadCost, bridgeCost, totalCost: roadCost + bridgeCost, valid: !reason, reason };
};

export const resolveRoadRoute = (world: WorldState, request: RoadRouteRequest, decision: 'confirm' | 'cancel'): RoadRouteResult => {
  if (decision === 'cancel') return { applied: false, cancelled: true, cost: 0, message: 'Bridge construction cancelled.', tiles: [] };
  const current = prepareRoadRoute(world, request.route);
  if (!current.valid) return { applied: false, cost: 0, reason: current.reason, message: current.reason ?? 'Invalid road route.', tiles: [] };
  if (world.money < current.totalCost) return { applied: false, cost: 0, reason: 'Insufficient funds.', message: 'Insufficient funds.', tiles: [] };
  const bridgeKeys = new Set(current.bridgeTiles.map(keyOf));
  for (const point of current.points) {
    const tile = world.tiles[indexOf(point, world.width)];
    tile.road = true;
    if (bridgeKeys.has(keyOf(point)) && tile.bridge === null) tile.bridge = 'concrete';
  }
  world.money -= current.totalCost;
  return { applied: true, cost: current.totalCost, message: current.requiresConfirmation ? 'Concrete bridge route complete.' : 'Road route complete.', tiles: current.points };
};

export const upgradeContiguousBridge = (world: WorldState, start: GridPoint): ToolResult => {
  if (!inBounds(start, world.width, world.height) || world.tiles[indexOf(start, world.width)].bridge !== 'concrete') {
    return { applied: false, cost: 0, reason: 'Select a concrete bridge to upgrade.', message: 'Select a concrete bridge to upgrade.', tiles: [] };
  }
  const queue = [start]; const seen = new Set<string>(); const tiles: GridPoint[] = [];
  while (queue.length) {
    const point = queue.shift()!; const key = keyOf(point);
    if (seen.has(key) || !inBounds(point, world.width, world.height)) continue;
    seen.add(key);
    if (world.tiles[indexOf(point, world.width)].bridge !== 'concrete') continue;
    tiles.push(point);
    for (const direction of [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }]) queue.push({ x: point.x + direction.x, y: point.y + direction.y });
  }
  const cost = tiles.length * SUSPENSION_BRIDGE_UPGRADE_COST;
  if (world.money < cost) return { applied: false, cost: 0, reason: 'Insufficient funds.', message: 'Insufficient funds.', tiles: [] };
  for (const point of tiles) world.tiles[indexOf(point, world.width)].bridge = 'suspension';
  world.money -= cost;
  return { applied: true, cost, message: `Suspension bridge upgraded across ${tiles.length} tiles.`, tiles };
};