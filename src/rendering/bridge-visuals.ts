import type { BridgeKind, GridPoint, WorldState } from '../core/contracts';
import { indexOf, inBounds } from '../core/contracts';
import { isWaterTerrain } from './palette';

export interface BridgeVisualSpec {
  deck: string;
  edge: string;
  tower: string | null;
  cable: string | null;
  cables: boolean;
  pillars: boolean;
  previewLabel: string;
}

export interface BridgeSpanGeometry {
  kind: BridgeKind;
  axis: 'x' | 'y';
  component: GridPoint[];
  spanEnds: readonly [GridPoint, GridPoint];
  approaches: readonly [GridPoint | null, GridPoint | null];
  anchorTiles: GridPoint[];
}

const SPECS: Record<BridgeKind, BridgeVisualSpec> = {
  concrete: { deck: '#7f8d91', edge: '#344b54', tower: null, cable: null, cables: false, pillars: true, previewLabel: 'CONCRETE BRIDGE' },
  suspension: { deck: '#b84b3f', edge: '#6e251f', tower: '#e05b48', cable: '#f0c9a8', cables: true, pillars: false, previewLabel: 'SUSPENSION BRIDGE' },
};

export const bridgeVisualSpec = (kind: BridgeKind): BridgeVisualSpec => ({ ...SPECS[kind] });

export const bridgeDeckElevation = (world: WorldState, start: GridPoint): number => {
  const span = bridgeSpanGeometry(world, start);
  if (!span) return world.tiles[indexOf(start, world.width)].elevation;
  const axisDelta = span.axis === 'x' ? { x: 1, y: 0 } : { x: 0, y: 1 };
  const endpointElevations = span.spanEnds.map((end, side) => {
    const direction = side === 0 ? -1 : 1;
    let point = { x: end.x + axisDelta.x * direction, y: end.y + axisDelta.y * direction };
    let elevation = world.tiles[indexOf(end, world.width)].elevation;
    while (inBounds(point, world.width, world.height)) {
      const tile = world.tiles[indexOf(point, world.width)];
      if (!tile.road || isWaterTerrain(tile.terrain)) break;
      elevation = tile.elevation;
      point = { x: point.x + axisDelta.x * direction, y: point.y + axisDelta.y * direction };
    }
    return elevation;
  });
  return endpointElevations[0];
};

const pointKey = (point: GridPoint) => `${point.x},${point.y}`;

/** Resolve an entire contiguous same-kind bridge into a stable span and land anchors. */
export const bridgeSpanGeometry = (world: WorldState, start: GridPoint): BridgeSpanGeometry | null => {
  if (!inBounds(start, world.width, world.height)) return null;
  const kind = world.tiles[indexOf(start, world.width)].bridge;
  if (!kind) return null;
  const component: GridPoint[] = [];
  const queue: GridPoint[] = [{ ...start }];
  const visited = new Set<string>();
  while (queue.length) {
    const point = queue.shift()!;
    const key = pointKey(point);
    if (visited.has(key)) continue;
    visited.add(key);
    if (!inBounds(point, world.width, world.height) || world.tiles[indexOf(point, world.width)].bridge !== kind) continue;
    component.push(point);
    queue.push({ x: point.x + 1, y: point.y }, { x: point.x - 1, y: point.y }, { x: point.x, y: point.y + 1 }, { x: point.x, y: point.y - 1 });
  }
  const xSpan = Math.max(...component.map(point => point.x)) - Math.min(...component.map(point => point.x));
  const ySpan = Math.max(...component.map(point => point.y)) - Math.min(...component.map(point => point.y));
  const axis = xSpan >= ySpan ? 'x' : 'y';
  component.sort((a, b) => axis === 'x' ? a.x - b.x || a.y - b.y : a.y - b.y || a.x - b.x);
  const spanEnds = [component[0], component[component.length - 1]] as const;
  const delta = axis === 'x' ? { x: 1, y: 0 } : { x: 0, y: 1 };
  const candidates = [
    { x: spanEnds[0].x - delta.x, y: spanEnds[0].y - delta.y },
    { x: spanEnds[1].x + delta.x, y: spanEnds[1].y + delta.y },
  ] as const;
  const approaches = candidates.map(point => {
    if (!inBounds(point, world.width, world.height)) return null;
    const tile = world.tiles[indexOf(point, world.width)];
    return tile.road && !isWaterTerrain(tile.terrain) ? point : null;
  }) as unknown as readonly [GridPoint | null, GridPoint | null];
  return { kind, axis, component, spanEnds, approaches, anchorTiles: approaches.filter((point): point is GridPoint => point !== null) };
};
