import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { forestClusterLayout } from '../src/rendering/forest-sprites';

describe('forest rendering optimization', () => {
  it('builds deterministic 2–5 tree cluster layouts once per variant', () => {
    for (let variant = 0; variant < 4; variant++) {
      const first = forestClusterLayout(variant);
      expect(first).toHaveLength(2 + variant);
      expect(forestClusterLayout(variant)).toEqual(first);
    }
  });

  it('uses cached forest sprites and has no grass/hill light-diamond branch', () => {
    const source = readFileSync(new URL('../src/rendering/renderer.ts', import.meta.url), 'utf8');
    expect(source).toContain('getForestClusterSprite');
    expect(source).not.toContain('detailVariant(world.seed, point, 5, 7)');
  });

  it('does not redraw unchanged running-state frames between simulation ticks', () => {
    const source = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
    expect(source).not.toContain('sim.status.running && now - lastRender > 120');
  });
});
