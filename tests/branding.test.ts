import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

describe('Test Town branding', () => {
  it('uses Test Town in package and browser document metadata', () => {
    expect(JSON.parse(read('package.json')).name).toBe('test-town');
    expect(JSON.parse(read('package-lock.json')).name).toBe('test-town');
    expect(read('index.html')).toContain('<title>Test Town</title>');
    expect(read('index.html')).toContain('Test Town city-building simulation');
  });

  it('removes the former visible product and city names from app UI sources', () => {
    for (const path of ['src/main.ts', 'src/ui/hud.ts', 'src/ui/power-chart.ts']) {
      const source = read(path);
      expect(source).toContain('TEST TOWN');
      expect(source).not.toMatch(/CIVICWORKS|NEW HORIZON|New Horizon/);
    }
  });

  it('brands the readme as Test Town', () => {
    expect(read('README.md')).toMatch(/^# Test Town/m);
  });
});
