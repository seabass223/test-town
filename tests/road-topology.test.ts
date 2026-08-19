import { describe, expect, it } from 'vitest';
import { roadSegmentKind } from '../src/rendering/road-topology';

describe('road segment topology', () => {
  it('selects directional straight segments', () => {
    expect(roadSegmentKind(1 | 4)).toBe('straight-ne-sw');
    expect(roadSegmentKind(2 | 8)).toBe('straight-nw-se');
  });

  it('selects all ninety-degree corners', () => {
    for (const mask of [1 | 2, 2 | 4, 4 | 8, 8 | 1]) expect(roadSegmentKind(mask)).toBe('corner');
  });

  it('selects intersections and construction endpoints', () => {
    expect(roadSegmentKind(1 | 2 | 4 | 8)).toBe('intersection');
    for (const mask of [1 | 2 | 4, 2 | 4 | 8, 4 | 8 | 1, 8 | 1 | 2]) expect(roadSegmentKind(mask)).toBe('t-junction');
    for (const mask of [1, 2, 4, 8]) expect(roadSegmentKind(mask)).toBe('endpoint');
    expect(roadSegmentKind(0)).toBe('isolated');
  });
});
