import { describe, expect, it } from 'vitest';
import type { TerrainFaceDirection } from '../src/core/contracts';
import { setPaletteColor, surfaceColor } from '../src/rendering/palette';
import { faceDirectionFromCornerElevations } from '../src/rendering/primitives';

const face = (top: number, right: number, bottom: number, left: number) =>
  faceDirectionFromCornerElevations({ top, right, bottom, left });

describe('terrain face direction classification', () => {
  it('maps a level quad to up', () => expect(face(1, 1, 1, 1)).toBe('up'));
  it('maps downhill south', () => expect(face(2, 1, 0, 1)).toBe('south'));
  it('maps downhill southwest', () => expect(face(2, 2, 0, 0)).toBe('southwest'));
  it('maps downhill west', () => expect(face(1, 2, 1, 0)).toBe('west'));
  it('maps downhill northwest', () => expect(face(0, 2, 2, 0)).toBe('northwest'));
  it('maps downhill northeast', () => expect(face(0, 0, 2, 2)).toBe('northeast'));
  it('maps downhill east', () => expect(face(1, 0, 1, 2)).toBe('east'));
  it('maps downhill southeast', () => expect(face(2, 0, 0, 2)).toBe('southeast'));
});

describe('face direction palette mapping', () => {
  it('maps every enum to only its own color and keeps water independent', () => {
    const colors: Record<TerrainFaceDirection, string> = { up: '#110001', south: '#220002', southwest: '#330003', west: '#440004', northwest: '#550005', northeast: '#660006', east: '#770007', southeast: '#880008' };
    for (const [direction, color] of Object.entries(colors) as [TerrainFaceDirection, string][]) setPaletteColor(`face${direction[0].toUpperCase()}${direction.slice(1)}`, color);
    setPaletteColor('waterSurface', '#0000ff');
    for (const [direction, color] of Object.entries(colors) as [TerrainFaceDirection, string][]) expect(surfaceColor('grass', direction)).toBe(color);
    expect(surfaceColor('lake', 'up')).toBe('#0000ff');
    expect(surfaceColor('ocean', 'south')).toBe('#0000ff');
  });
});
