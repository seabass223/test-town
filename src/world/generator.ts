import type { GridPoint, Tile, TerrainKind, WorldState, SlopeDirection } from '../core/contracts';
import { inBounds, indexOf } from '../core/contracts';
import { DEFAULT_TAX_RATES } from '../simulation/urban-economy';

/** Cardinal bits used by road and utility masks: north=1, east=2, south=4, west=8. */
export const enum NeighborBit {
  North = 1,
  East = 2,
  South = 4,
  West = 8,
}

type UtilityKind = 'pipe' | 'power';
const DIRECTIONS: readonly { dx: number; dy: number; bit: NeighborBit }[] = [
  { dx: 0, dy: -1, bit: NeighborBit.North },
  { dx: 1, dy: 0, bit: NeighborBit.East },
  { dx: 0, dy: 1, bit: NeighborBit.South },
  { dx: -1, dy: 0, bit: NeighborBit.West },
];

// Integer hash avoids platform-dependent floating point PRNG state.
const hash = (x: number, y: number, seed: number): number => {
  let value = Math.imul(x + Math.imul(seed, 0x45d9f3b), 0x27d4eb2d) ^ Math.imul(y + seed, 0x165667b1);
  value = Math.imul(value ^ (value >>> 15), 0x85ebca6b);
  value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35);
  return ((value ^ (value >>> 16)) >>> 0) / 0x100000000;
};

const smoothNoise = (x: number, y: number, seed: number): number => {
  const ix = Math.floor(x); const iy = Math.floor(y);
  const fx = x - ix; const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx); const sy = fy * fy * (3 - 2 * fy);
  const n00 = hash(ix, iy, seed); const n10 = hash(ix + 1, iy, seed);
  const n01 = hash(ix, iy + 1, seed); const n11 = hash(ix + 1, iy + 1, seed);
  return (n00 * (1 - sx) + n10 * sx) * (1 - sy) + (n01 * (1 - sx) + n11 * sx) * sy;
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const blankTile = (terrain: TerrainKind, elevation: number): Tile => ({ terrain, elevation, slope: 'none', road: false, bridge: null, rail: false, railStation: false, zone: null, pipe: false, power: false, entityId: null });

const slopeFor = (tiles: Tile[], x: number, y: number, width: number, height: number): SlopeDirection => {
  const current = tiles[indexOf({ x, y }, width)];
  if (current.terrain === 'river' || current.terrain === 'lake' || current.terrain === 'ocean') return 'none';
  const here = current.elevation;
  const candidates: readonly [number, number, SlopeDirection][] = [[0, -1, 'north'], [1, 0, 'east'], [0, 1, 'south'], [-1, 0, 'west']];
  for (const [dx, dy, direction] of candidates) {
    const next = { x: x + dx, y: y + dy };
    if (inBounds(next, width, height) && here - tiles[indexOf(next, width)].elevation === 1) return direction;
  }
  return 'none';
};

/** Creates a deterministic, playable map. The default map is intentionally 64x64. */
export const generateWorld = (seed: number, width = 64, height = 64): WorldState => {
  if (width < 1 || height < 1) throw new RangeError('World dimensions must be positive');
  const tiles: Tile[] = [];
  const lakeX = width * (0.28 + (hash(11, 7, seed) - 0.5) * 0.08);
  const lakeY = height * (0.63 + (hash(3, 19, seed) - 0.5) * 0.08);
  const riverOffset = (hash(31, 13, seed) - 0.5) * width * 0.18;

  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const edge = Math.min(x, y, width - 1 - x, height - 1 - y);
    const elevationNoise = smoothNoise(x * 0.075, y * 0.075, seed) * 0.65 + smoothNoise(x * 0.16, y * 0.16, seed + 17) * 0.35;
    const riverX = width * 0.58 + riverOffset + Math.sin(y * 0.17 + seed * 0.13) * width * 0.055;
    const river = Math.abs(x - riverX) <= Math.max(1, width * 0.018) && y > height * 0.08 && y < height * 0.9;
    const lake = ((x - lakeX) / (width * 0.105)) ** 2 + ((y - lakeY) / (height * 0.14)) ** 2 < 1;
    let terrain: TerrainKind = 'grass';
    let elevation = 1 + Math.floor(elevationNoise * 3);
    if (edge === 0) { terrain = 'ocean'; elevation = 0; }
    else if (edge <= 2) { terrain = 'beach'; elevation = 1; }
    else if (river || lake) { terrain = lake ? 'lake' : 'river'; elevation = 0; }
    else if (elevationNoise > 0.78) { terrain = 'mountain'; elevation = 4; }
    else if (elevationNoise > 0.58) { terrain = 'hill'; elevation = 2 + Math.floor(elevationNoise * 2); }
    else if (elevationNoise < 0.3 && edge > 5) terrain = 'forest';
    tiles.push(blankTile(terrain, elevation));
  }

  // Relax land heights so every adjacent pair has a valid one-level slope.
  for (let pass = 0; pass < Math.max(width, height) * 2; pass++) {
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const current = tiles[indexOf({ x, y }, width)];
      if (current.elevation === 0) continue;
      for (const { dx, dy } of DIRECTIONS) {
        const p = { x: x + dx, y: y + dy };
        if (!inBounds(p, width, height)) continue;
        const neighbor = tiles[indexOf(p, width)];
        if (neighbor.elevation === 0) current.elevation = Math.min(current.elevation, 1);
        else current.elevation = Math.min(current.elevation, neighbor.elevation + 1);
      }
    }
  }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) tiles[indexOf({ x, y }, width)].slope = slopeFor(tiles, x, y, width, height);
  return { seed, width, height, tiles, money: 12000, population: 0, jobs: 0, happiness: 50, powerCapacity: 0, powerDemand: 0, powerHistory: [], rawMaterials: 0, finishedGoods: 0, experience: 0, pollution: 0, residentialDemand: 0, commercialDemand: 0, industrialDemand: 0, landValue: 0, taxRates: { ...DEFAULT_TAX_RATES }, monthlyTaxIncome: 0, serviceBudgets: { police: 100, fire: 100, health: 100, education: 100 }, disasterState: { lastTick: 0, incidents: [] }, disasterStats: { survived: 0, populationLost: 0, longestRecoveryMonths: 0 }, monthsWithPowerReserve: 0, tick: 0, year: 1995, month: 1, entities: [] };
};

export const tileAt = (world: WorldState, x: number, y: number): Tile | undefined =>
  inBounds({ x, y }, world.width, world.height) ? world.tiles[indexOf({ x, y }, world.width)] : undefined;

/** True when a tile and all of its in-bounds neighbors differ by no more than maxSlope. */
export const isSlopeValid = (world: WorldState, point: GridPoint, maxSlope = 1): boolean => {
  const tile = tileAt(world, point.x, point.y);
  if (!tile) return false;
  return DIRECTIONS.every(({ dx, dy }) => {
    const neighbor = tileAt(world, point.x + dx, point.y + dy);
    return !neighbor || Math.abs(tile.elevation - neighbor.elevation) <= maxSlope;
  });
};

/** Returns a copy with a circular work area moved as close as possible to targetElevation. */
export const gradeTerrain = (world: WorldState, center: GridPoint, radius: number, targetElevation: number, maxSlope = 1): WorldState => {
  const tiles = world.tiles.map(tile => ({ ...tile, slope: tile.slope ?? 'none' as SlopeDirection }));
  const points: GridPoint[] = [];
  const r = Math.max(0, Math.floor(radius));
  for (let y = center.y - r; y <= center.y + r; y++) for (let x = center.x - r; x <= center.x + r; x++)
    if (inBounds({ x, y }, world.width, world.height) && (x - center.x) ** 2 + (y - center.y) ** 2 <= r * r) points.push({ x, y });
  const selected = new Set(points.map(p => indexOf(p, world.width)));
  const goal = clamp(Math.round(targetElevation), 0, 6);
  // Start the work area at the requested grade, then constrain only its edge.
  for (const p of points) tiles[indexOf(p, world.width)].elevation = goal;
  for (const p of points) {
    const boundary = DIRECTIONS.map(({ dx, dy }) => ({ x: p.x + dx, y: p.y + dy }))
      .filter(q => inBounds(q, world.width, world.height) && !selected.has(indexOf(q, world.width)))
      .map(q => tiles[indexOf(q, world.width)].elevation);
    const min = boundary.length ? Math.max(0, Math.max(...boundary) - maxSlope) : 0;
    const max = boundary.length ? Math.min(6, Math.min(...boundary) + maxSlope) : 6;
    tiles[indexOf(p, world.width)].elevation = clamp(tiles[indexOf(p, world.width)].elevation, min, max);
  }
  // A caller may provide a hand-edited world with an existing bad edge. Repair
  // only by lowering the higher endpoint, preserving the requested work area
  // whenever its boundary permits it.
  for (let pass = 0; pass < Math.max(world.width, world.height) * 2; pass++) {
    for (let y = 0; y < world.height; y++) for (let x = 0; x < world.width; x++) {
      const current = tiles[indexOf({ x, y }, world.width)];
      for (const { dx, dy } of DIRECTIONS) {
        const next = { x: x + dx, y: y + dy };
        if (!inBounds(next, world.width, world.height)) continue;
        const neighbor = tiles[indexOf(next, world.width)];
        if (current.elevation > neighbor.elevation + maxSlope) {
          if (selected.has(indexOf({ x, y }, world.width))) neighbor.elevation = current.elevation - maxSlope;
          else current.elevation = neighbor.elevation + maxSlope;
        } else if (neighbor.elevation > current.elevation + maxSlope) {
          if (selected.has(indexOf(next, world.width))) current.elevation = neighbor.elevation - maxSlope;
          else neighbor.elevation = current.elevation + maxSlope;
        }
      }
    }
  }
  for (let y = 0; y < world.height; y++) for (let x = 0; x < world.width; x++) tiles[indexOf({ x, y }, world.width)].slope = slopeFor(tiles, x, y, world.width, world.height);
  return { ...world, tiles };
};

const neighborMask = (world: WorldState, point: GridPoint, matches: (tile: Tile) => boolean): number => {
  let mask = 0;
  for (const { dx, dy, bit } of DIRECTIONS) {
    const tile = tileAt(world, point.x + dx, point.y + dy);
    if (tile && matches(tile)) mask |= bit;
  }
  return mask;
};

export const roadNeighborMask = (world: WorldState, point: GridPoint): number => neighborMask(world, point, tile => tile.road);
export const getRoadNeighborMask = roadNeighborMask;
export const railNeighborMask = (world: WorldState, point: GridPoint): number => neighborMask(world, point, tile => tile.rail);
export const getRailNeighborMask = railNeighborMask;
export const utilityNeighborMask = (world: WorldState, point: GridPoint, kind: UtilityKind): number => neighborMask(world, point, tile => tile[kind]);
export const getUtilityNeighborMask = utilityNeighborMask;

/** Tests whether matching utility tiles form a cardinal path between endpoints. */
export const isUtilityConnected = (world: WorldState, start: GridPoint, target: GridPoint, kind: UtilityKind): boolean => {
  const startTile = tileAt(world, start.x, start.y); const targetTile = tileAt(world, target.x, target.y);
  if (!startTile?.[kind] || !targetTile?.[kind]) return false;
  const queue = [start]; const seen = new Set([indexOf(start, world.width)]);
  while (queue.length) {
    const current = queue.shift()!;
    if (current.x === target.x && current.y === target.y) return true;
    for (const { dx, dy } of DIRECTIONS) {
      const next = { x: current.x + dx, y: current.y + dy }; const index = indexOf(next, world.width);
      if (tileAt(world, next.x, next.y)?.[kind] && !seen.has(index)) { seen.add(index); queue.push(next); }
    }
  }
  return false;
};
export const areUtilitiesConnected = isUtilityConnected;
