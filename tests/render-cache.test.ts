import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { StaticSceneCacheState } from '../src/rendering/render-cache';

describe('static city scene caching', () => {
  it('renders once per scene mode and reuses the scene for interaction-only frames', () => {
    const cache = new StaticSceneCacheState();
    expect(cache.shouldRender('normal')).toBe(true);
    expect(cache.shouldRender('normal')).toBe(false);
    expect(cache.shouldRender('zones:residential')).toBe(true);
    expect(cache.shouldRender('zones:residential')).toBe(false);
  });

  it('invalidates after world or camera changes', () => {
    const cache = new StaticSceneCacheState();
    expect(cache.shouldRender('normal')).toBe(true);
    expect(cache.shouldRender('normal')).toBe(false);
    cache.invalidate();
    expect(cache.shouldRender('normal')).toBe(true);
  });

  it('separates interaction overlays from the cached base renderer', () => {
    const source = readFileSync(new URL('../src/rendering/world-canvas.ts', import.meta.url), 'utf8');
    expect(source).toContain('renderCityInteraction');
    expect(source).toContain('sceneCache.shouldRender');
  });

  it('does not draw cyan-gray directional arm lines over roads', () => {
    const source = readFileSync(new URL('../src/rendering/renderer.ts', import.meta.url), 'utf8');
    expect(source).not.toContain("'#7fa5ad'");
  });
});
