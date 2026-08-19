import type { GridPoint, Tile, ToolKind, WorldState } from '../core/contracts';
import { indexOf, inBounds } from '../core/contracts';
import { getBuildingDefinition } from '../entities/definitions';
import { RAIL_COST, RAIL_UNLOCK_POPULATION } from '../rendering/rail-visuals';

export interface PlacementResult { valid: boolean; reason?: string; cost: number; }
export interface ToolResult { applied: boolean; cost: number; reason?: string; message: string; tiles: GridPoint[]; }

const TILE_COSTS: Partial<Record<ToolKind, number>> = { road: 80, rail: RAIL_COST, power: 45, water: 35, residential: 120, commercial: 180, industrial: 160, 'bulldoze-up': 30, 'bulldoze-down': 30, 'bulldoze-level': 30, delete: 30 };
const waterTerrain = (tile: Tile) => tile.terrain === 'river' || tile.terrain === 'lake' || tile.terrain === 'ocean';
const zoneTool = (tool: ToolKind): tool is 'residential' | 'commercial' | 'industrial' => tool === 'residential' || tool === 'commercial' || tool === 'industrial';

export const costForTool = (tool: ToolKind) => TILE_COSTS[tool] ?? 0;

export const validatePlacement = (world: WorldState, point: GridPoint, tool: ToolKind): PlacementResult => {
  if (!inBounds(point, world.width, world.height)) return { valid: false, reason: 'Outside city limits.', cost: 0 };
  const tile = world.tiles[indexOf(point, world.width)];
  if (tool === 'delete') {
    const occupied = tile.road || tile.rail || tile.zone !== null || tile.pipe || tile.power || tile.entityId !== null;
    return occupied ? { valid: true, cost: costForTool(tool) } : { valid: false, reason: 'Nothing to remove here.', cost: 0 };
  }
  if (waterTerrain(tile) && tool !== 'water') return { valid: false, reason: 'That terrain cannot support this tool.', cost: 0 };
  if (tool === 'road' && tile.road) return { valid: true, cost: 0 };
  if (tool === 'power' && tile.power) return { valid: true, cost: 0 };
  if (tool === 'water' && tile.pipe) return { valid: true, cost: 0 };
  if (tool === 'water' && tile.terrain === 'mountain') return { valid: false, reason: 'Water lines cannot pass through mountain rock.', cost: 0 };
  if (tool === 'rail' && world.population < RAIL_UNLOCK_POPULATION) return { valid: false, reason: `Rail unlocks at ${RAIL_UNLOCK_POPULATION} residents.`, cost: 0 };
  if (tool === 'rail' && tile.rail) return { valid: false, reason: 'Rail is already present.', cost: 0 };
  if (tool === 'rail' && (tile.entityId !== null || tile.zone !== null)) return { valid: false, reason: 'Clear the tile before laying rail.', cost: 0 };
  if (tool === 'road' && (tile.entityId !== null || tile.zone !== null)) return { valid: false, reason: 'Clear the tile before paving it.', cost: 0 };
  if (zoneTool(tool) && (tile.entityId !== null || tile.zone !== null || tile.terrain === 'mountain')) return { valid: false, reason: 'This tile is not available for zoning.', cost: 0 };

  return { valid: true, cost: costForTool(tool) };
};

export const calculatePlacementCost = (world: WorldState, points: readonly GridPoint[], tool: ToolKind) => {
  const unique = new Set(points.map((point) => `${point.x},${point.y}`));
  return [...unique].reduce((total, key) => {
    const [x, y] = key.split(',').map(Number);
    return total + validatePlacement(world, { x, y }, tool).cost;
  }, 0);
};

const removeEntity = (world: WorldState, id: string) => {
  const entity = world.entities.find((candidate) => candidate.id === id);
  if (entity) world.entities.splice(world.entities.indexOf(entity), 1);
  for (const tile of world.tiles) if (tile.entityId === id) tile.entityId = null;
};

const applyOne = (world: WorldState, point: GridPoint, tool: ToolKind) => {
  const tile = world.tiles[indexOf(point, world.width)];
  if (tool === 'road') tile.road = true;
  else if (tool === 'rail') tile.rail = true;
  else if (zoneTool(tool)) tile.zone = tool;
  else if (tool === 'power') tile.power = true;
  else if (tool === 'water') tile.pipe = true;
  else {
    if (tile.entityId) removeEntity(world, tile.entityId);
    tile.entityId = null; tile.road = false; tile.bridge = null; tile.rail = false; tile.railStation = false; tile.zone = null; tile.pipe = false; tile.power = false;
  }
};

export const placeTileTool = (world: WorldState, points: readonly GridPoint[], tool: ToolKind): ToolResult => {
  const unique = [...new Map(points.map((point) => [`${point.x},${point.y}`, point])).values()];
  const checks = unique.map((point) => ({ point, result: validatePlacement(world, point, tool) }));
  const invalid = checks.find((check) => !check.result.valid);
  if (invalid) { const reason = invalid.result.reason ?? 'Invalid placement.'; return { applied: false, cost: 0, reason, message: reason, tiles: [] }; }
  const cost = checks.reduce((sum, check) => sum + check.result.cost, 0);
  if (world.money < cost) return { applied: false, cost: 0, reason: 'Insufficient funds.', message: 'Insufficient funds.', tiles: [] };
  for (const { point } of checks) applyOne(world, point, tool);
  world.money -= cost;
  return { applied: true, cost, tiles: unique, message: `${tool} operation complete.` };
};

export const validateEntityPlacement = (world: WorldState, point: GridPoint, type: string): PlacementResult => {
  const definition = getBuildingDefinition(type);
  if (!definition) return { valid: false, reason: 'Unknown building type.', cost: 0 };
  if (!inBounds(point, world.width, world.height)) return { valid: false, reason: 'Outside city limits.', cost: 0 };
  const tile = world.tiles[indexOf(point, world.width)];
  return tile.terrain === 'grass' && !tile.entityId && !tile.zone ? { valid: true, cost: definition.cost } : { valid: false, reason: 'Buildings need clear grass.', cost: 0 };
};
