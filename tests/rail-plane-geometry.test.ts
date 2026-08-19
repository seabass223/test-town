import { describe, expect, it } from 'vitest';
import { railSurfaceGeometry } from '../src/rendering/rail-geometry';

const corners = {
  top: { x: 100, y: 40 }, right: { x: 150, y: 65 },
  bottom: { x: 100, y: 90 }, left: { x: 50, y: 65 },
};

const area = (quad: readonly { x: number; y: number }[]) => Math.abs(quad.reduce((sum, point, index) => {
  const next = quad[(index + 1) % quad.length];
  return sum + point.x * next.y - next.x * point.y;
}, 0) / 2);

describe('plane-bound railway geometry', () => {
  it('builds projected deck, rail, edge, and sleeper quads for every active route arm', () => {
    const geometry = railSurfaceGeometry(corners, 1 | 2 | 4 | 8);
    expect(geometry).toHaveLength(4);
    for (const arm of geometry) {
      expect(area(arm.deck)).toBeGreaterThan(0);
      expect(arm.rails).toHaveLength(2);
      expect(arm.edges).toHaveLength(2);
      expect(arm.sleepers).toHaveLength(5);
      expect(arm.rails.every(quad => area(quad) > 0)).toBe(true);
      expect(arm.sleepers.every(quad => area(quad) > 0)).toBe(true);
    }
  });

  it('uses the canonical quad transform rather than screen-facing fixed-width rectangles', () => {
    const horizontal = railSurfaceGeometry(corners, 2)[0];
    const skewed = railSurfaceGeometry({ ...corners, right: { x: 142, y: 52 }, bottom: { x: 92, y: 84 } }, 2)[0];
    expect(horizontal.deck).not.toEqual(skewed.deck);
    expect(horizontal.rails).not.toEqual(skewed.rails);
    expect(horizontal.end).toEqual(corners.right);
  });

  it('falls back to a world-axis left-right route for an isolated track tile', () => {
    const geometry = railSurfaceGeometry(corners, 0);
    expect(geometry).toHaveLength(2);
    expect(geometry.map(arm => arm.bit)).toEqual([2, 8]);
  });
});
