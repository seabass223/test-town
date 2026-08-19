import type { GridPoint, ToolKind } from '../core/contracts';
import { appendOrthogonalRoute, rectangleBetweenTiles } from './interaction';

export type ArrowKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown';

export const moveKeyboardCursor = (
  point: GridPoint,
  key: ArrowKey,
  width: number,
  height: number,
): GridPoint => {
  const delta = key === 'ArrowLeft' ? { x: -1, y: 0 }
    : key === 'ArrowRight' ? { x: 1, y: 0 }
      : key === 'ArrowUp' ? { x: 0, y: -1 }
        : { x: 0, y: 1 };
  return {
    x: Math.max(0, Math.min(width - 1, point.x + delta.x)),
    y: Math.max(0, Math.min(height - 1, point.y + delta.y)),
  };
};

export const keyboardSelectionPoints = (
  tool: ToolKind,
  anchor: GridPoint,
  cursor: GridPoint,
): GridPoint[] => {
  if (tool === 'road' || tool === 'power' || tool === 'water') return appendOrthogonalRoute([anchor], cursor);
  if (tool === 'residential' || tool === 'commercial' || tool === 'industrial') return rectangleBetweenTiles(anchor, cursor);
  return [{ ...cursor }];
};
