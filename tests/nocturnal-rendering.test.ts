import { describe, expect, it } from 'vitest';
import {
  NIGHT_PALETTE,
  buildingNightProfile,
  emissiveWindow,
  miniatureFocus,
} from '../src/rendering/night-visuals';

describe('nocturnal miniature visual policy', () => {
  it('keeps the structural palette dark while reserving high luminance for emissives', () => {
    expect(NIGHT_PALETTE.sky).toBe('#071326');
    expect(NIGHT_PALETTE.terrain).toBe('#122638');
    expect(NIGHT_PALETTE.warm).toBe('#ffb33c');
    expect(NIGHT_PALETTE.cyan).toBe('#54e8ff');
    expect(NIGHT_PALETTE.magenta).toBe('#ff5bd7');
  });

  it('creates deterministic low mid and high-rise silhouette tiers', () => {
    const point = { x: 7, y: 9 };
    const low = buildingNightProfile(404, point, 'residential-starter', 1);
    const mid = buildingNightProfile(404, point, 'commercial-lowrise', 2);
    const high = buildingNightProfile(404, point, 'commercial-tower', 4);

    expect(buildingNightProfile(404, point, 'commercial-tower', 4)).toEqual(high);
    expect(low.tier).toBe('low');
    expect(mid.tier).toBe('mid');
    expect(high.tier).toBe('high');
    expect(low.heightScale).toBeLessThan(mid.heightScale);
    expect(mid.heightScale).toBeLessThan(high.heightScale);
    expect(high.footprintScale).toBeGreaterThanOrEqual(0.72);
    expect(high.footprintScale).toBeLessThanOrEqual(0.9);
  });

  it('selects a stable inhabited mix of warm and cool windows only for powered buildings', () => {
    const point = { x: 3, y: 5 };
    expect(emissiveWindow(88, point, 1, 2, 0, true)).toBe(emissiveWindow(88, point, 1, 2, 0, true));
    expect(emissiveWindow(88, point, 1, 2, 0, false)).toBe('off');

    const samples = Array.from({ length: 120 }, (_, index) => emissiveWindow(
      88,
      { x: index % 12, y: Math.floor(index / 12) },
      index % 2,
      index % 6,
      index % 4,
      true,
    ));
    const warm = samples.filter(value => value === 'warm');
    const cool = samples.filter(value => value === 'cool');
    const lit = samples.filter(value => value !== 'off');
    expect(lit.length).toBeGreaterThanOrEqual(60);
    expect(lit.length).toBeLessThanOrEqual(78);
    expect(warm.length).toBeGreaterThan(cool.length);
    expect(cool.length).toBeGreaterThanOrEqual(18);
  });

  it('keeps the focal city band sharper than near and far depth bands', () => {
    expect(miniatureFocus(0, 900)).toBeLessThan(miniatureFocus(450, 900));
    expect(miniatureFocus(900, 900)).toBeLessThan(miniatureFocus(450, 900));
    expect(miniatureFocus(450, 900)).toBe(1);
    expect(miniatureFocus(-200, 900)).toBeGreaterThanOrEqual(0);
    expect(miniatureFocus(1200, 900)).toBeGreaterThanOrEqual(0);
  });
});
