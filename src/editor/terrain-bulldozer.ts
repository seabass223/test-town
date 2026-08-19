import type { GridPoint, SlopeDirection, WorldState } from '../core/contracts';
import { inBounds, indexOf } from '../core/contracts';

export type TerrainBulldozerMode = 'raise' | 'lower' | 'level';
export interface TerrainBulldozerResult { applied: boolean; tiles: GridPoint[]; message: string; }

const DIRECTIONS_8 = [-1, 0, 1].flatMap(dy => [-1, 0, 1].map(dx => ({ dx, dy }))).filter(({ dx, dy }) => dx !== 0 || dy !== 0);
const CARDINAL: readonly [number, number, SlopeDirection][] = [[0, -1, 'north'], [1, 0, 'east'], [0, 1, 'south'], [-1, 0, 'west']];
const isWater = (terrain: string) => terrain === 'river' || terrain === 'lake' || terrain === 'ocean';
const keyOf = (point: GridPoint) => `${point.x},${point.y}`;

const updateSlopes = (world: WorldState) => {
  for (let y = 0; y < world.height; y++) for (let x = 0; x < world.width; x++) {
    const tile = world.tiles[indexOf({ x, y }, world.width)];
    tile.slope = 'none';
    if (isWater(tile.terrain)) continue;
    for (const [dx, dy, direction] of CARDINAL) {
      const neighbor = { x: x + dx, y: y + dy };
      if (inBounds(neighbor, world.width, world.height) && tile.elevation - world.tiles[indexOf(neighbor, world.width)].elevation === 1) { tile.slope = direction; break; }
    }
  }
};

const cascade = (world: WorldState, starts: GridPoint[], mode: TerrainBulldozerMode, protectedPoints = new Set<string>()) => {
  const queue = [...starts];
  const changed = new Map(starts.map(point => [keyOf(point), point]));
  while (queue.length) {
    const currentPoint = queue.shift()!;
    const current = world.tiles[indexOf(currentPoint, world.width)];
    for (const { dx, dy } of DIRECTIONS_8) {
      const point = { x: currentPoint.x + dx, y: currentPoint.y + dy };
      if (!inBounds(point, world.width, world.height) || protectedPoints.has(keyOf(point))) continue;
      const tile = world.tiles[indexOf(point, world.width)];
      if (isWater(tile.terrain)) continue;
      let next = tile.elevation;
      if (mode === 'raise' && tile.elevation < current.elevation - 1) next = current.elevation - 1;
      else if (mode === 'lower' && tile.elevation > current.elevation + 1) next = current.elevation + 1;
      else if (mode === 'level') next = Math.max(current.elevation - 1, Math.min(current.elevation + 1, tile.elevation));
      next = Math.max(0, Math.min(12, next));
      if (next !== tile.elevation) { tile.elevation = next; changed.set(keyOf(point), point); queue.push(point); }
    }
  }
  return [...changed.values()];
};

export const applyTerrainBulldozer = (world: WorldState, point: GridPoint, mode: TerrainBulldozerMode): TerrainBulldozerResult => {
  if (!inBounds(point, world.width, world.height)) return { applied: false, tiles: [], message: 'Outside city limits.' };
  const selected = world.tiles[indexOf(point, world.width)];
  if (isWater(selected.terrain)) return { applied: false, tiles: [], message: 'Water cannot be graded.' };
  if (mode === 'raise') {
    if (selected.elevation >= 12) return { applied: false, tiles: [], message: 'Maximum terrain height reached.' };
    selected.elevation += 1;
    const tiles = cascade(world, [point], mode); updateSlopes(world);
    return { applied: true, tiles, message: `Raised ${tiles.length} terrain tile${tiles.length === 1 ? '' : 's'}.` };
  }
  if (mode === 'lower') {
    if (selected.elevation <= 0) return { applied: false, tiles: [], message: 'Minimum terrain height reached.' };
    selected.elevation -= 1;
    const tiles = cascade(world, [point], mode); updateSlopes(world);
    return { applied: true, tiles, message: `Lowered ${tiles.length} terrain tile${tiles.length === 1 ? '' : 's'}.` };
  }
  const target = selected.elevation;
  const pad: GridPoint[] = [];
  for (let y = point.y - 1; y <= point.y + 1; y++) for (let x = point.x - 1; x <= point.x + 1; x++) {
    const candidate = { x, y };
    if (!inBounds(candidate, world.width, world.height)) continue;
    const tile = world.tiles[indexOf(candidate, world.width)];
    if (isWater(tile.terrain)) continue;
    tile.elevation = target; pad.push(candidate);
  }
  const protectedPoints = new Set(pad.map(keyOf));
  const tiles = cascade(world, pad, mode, protectedPoints); updateSlopes(world);
  return { applied: true, tiles, message: `Leveled ${tiles.length} terrain tile${tiles.length === 1 ? '' : 's'}.` };
};
