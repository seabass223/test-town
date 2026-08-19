import { describe, expect, it } from 'vitest';
import { BUILDINGS } from '../src/entities/definitions';

const SUPPORTED_STYLES = new Set([
  'house',
  'shop',
  'factory',
  'utility',
  'tree',
  'construction',
  'school',
  'office',
  'solar',
  'wind',
]);

const nonUtilityBuildings = Object.values(BUILDINGS).filter((definition) => definition.kind === 'building');

describe('building definition content', () => {
  it('keeps registry keys and definition IDs unique and aligned', () => {
    const entries = Object.entries(BUILDINGS);
    const ids = entries.map(([, definition]) => definition.type);

    expect(new Set(ids).size).toBe(ids.length);
    for (const [id, definition] of entries) expect(definition.type).toBe(id);
  });

  it('uses supported visual styles and valid footprints', () => {
    for (const definition of Object.values(BUILDINGS)) {
      expect(SUPPORTED_STYLES.has(definition.visual.style), definition.type).toBe(true);
      expect(Number.isInteger(definition.footprint.width), definition.type).toBe(true);
      expect(Number.isInteger(definition.footprint.height), definition.type).toBe(true);
      expect(definition.footprint.width, definition.type).toBeGreaterThan(0);
      expect(definition.footprint.height, definition.type).toBeGreaterThan(0);
    }

    for (const definition of nonUtilityBuildings) {
      expect(definition.footprint, definition.type).toEqual({ width: 1, height: 1 });
    }
  });

  it('offers a broad set of non-utility families across low, mid, and high rises', () => {
    const storyBands = {
      low: nonUtilityBuildings.filter((definition) => definition.visual.stories <= 2),
      mid: nonUtilityBuildings.filter((definition) => definition.visual.stories >= 3 && definition.visual.stories <= 6),
      high: nonUtilityBuildings.filter((definition) => definition.visual.stories >= 7),
    };

    expect(nonUtilityBuildings.length).toBeGreaterThanOrEqual(12);
    expect(storyBands.low.length).toBeGreaterThanOrEqual(6);
    expect(storyBands.mid.length).toBeGreaterThanOrEqual(4);
    expect(storyBands.high.length).toBeGreaterThanOrEqual(2);
  });

  it('includes original ordinary, mixed-use, landmark, hall, service, and civic forms', () => {
    const expectedFamilies = [
      'residential-courtyard',
      'residential-walkup',
      'commercial-mixed-slab',
      'residential-mixed-slab',
      'commercial-lantern-tower',
      'commercial-slate-tower',
      'commercial-market-hall',
      'industrial-warehouse',
      'industrial-service-bay',
      'civic-library',
    ];

    for (const id of expectedFamilies) expect(BUILDINGS[id], id).toBeDefined();
  });
});
