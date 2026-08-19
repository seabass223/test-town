import { describe, expect, it } from 'vitest';
import { ambienceNotes, cueProfile } from '../src/audio/city-audio';

describe('original procedural city audio', () => {
  it('provides distinct bounded synthesis profiles for core player feedback', () => {
    const build = cueProfile('build');
    const success = cueProfile('success');
    const error = cueProfile('error');
    expect(build.frequencies).not.toEqual(success.frequencies);
    expect(error.frequencies.every(value => value >= 55 && value <= 1760)).toBe(true);
    expect(success.duration).toBeLessThanOrEqual(.8);
  });

  it('generates a stable city ambience motif from a seed', () => {
    expect(ambienceNotes(424242, 8)).toEqual(ambienceNotes(424242, 8));
    expect(new Set(ambienceNotes(424242, 8)).size).toBeGreaterThan(2);
  });
});
