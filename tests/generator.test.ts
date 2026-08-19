import { describe, expect, it } from 'vitest';
import { generateWorld } from '../src/world/generator';
describe('world generation', () => {
  it('is deterministic and includes every playable terrain on a default map', () => {
    const a = generateWorld(42);
    const b = generateWorld(42);
    expect(a.width).toBe(64);
    expect(a.height).toBe(64);
    expect(a.tiles).toEqual(b.tiles);
    expect(new Set(a.tiles.map(t => t.terrain))).toEqual(new Set(['grass', 'hill', 'mountain', 'river', 'lake', 'ocean', 'beach', 'forest']));
    expect(new Set(a.tiles.map(t => t.elevation)).size).toBeGreaterThan(2);
    expect(new Set(a.tiles.map(t => t.slope)).size).toBeGreaterThan(1);
  });
});
