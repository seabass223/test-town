import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  FACADE_EMISSIVE_CELLS,
  FACADE_EMISSIVE_CELL_SIZE,
  FACADE_EMISSIVE_COLUMNS,
  facadeEmissiveAtlasIndex,
  facadeEmissiveAtlasRect,
} from '../src/assets/facade-emissive-atlas';

interface Manifest {
  asset: string;
  cellSize: number;
  columns: number;
  rows: number;
  semantics: string[];
  sha256: string;
  verification: {
    mode: string;
    size: number[];
    transparentRgbViolations: number;
    isolatedStrongPixels: number;
    partialAlphaPixels: number;
    cells: Array<{ index: number; semantic: string; edgeAlpha: number }>;
  };
}

const root = join(import.meta.dirname, '..');
let firstDirectory = '';
let secondDirectory = '';
let firstManifest: Manifest;
let secondManifest: Manifest;

function generate(directory: string): Manifest {
  execFileSync('python', ['scripts/generate-facade-emissive-atlas.py', '--output-dir', directory], {
    cwd: root,
    stdio: 'pipe',
  });
  return JSON.parse(readFileSync(join(directory, 'facade-emissive-atlas.json'), 'utf8')) as Manifest;
}

function sha256(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

beforeAll(() => {
  firstDirectory = mkdtempSync(join(tmpdir(), 'facade-atlas-a-'));
  secondDirectory = mkdtempSync(join(tmpdir(), 'facade-atlas-b-'));
  firstManifest = generate(firstDirectory);
  secondManifest = generate(secondDirectory);
});

afterAll(() => {
  rmSync(firstDirectory, { recursive: true, force: true });
  rmSync(secondDirectory, { recursive: true, force: true });
});

describe('facade/emissive atlas generation', () => {
  it('is byte-identical across independent regenerations', () => {
    const first = join(firstDirectory, firstManifest.asset);
    const second = join(secondDirectory, secondManifest.asset);
    expect(readFileSync(first).equals(readFileSync(second))).toBe(true);
    expect(sha256(first)).toBe(firstManifest.sha256);
    expect(firstManifest.sha256).toBe(secondManifest.sha256);
  });

  it('is RGBA, antialiased, transparent-black clean, and free of isolated strong pixels', () => {
    expect(firstManifest.verification).toMatchObject({
      mode: 'RGBA',
      size: [256, 256],
      transparentRgbViolations: 0,
      isolatedStrongPixels: 0,
    });
    expect(firstManifest.verification.partialAlphaPixels).toBeGreaterThan(0);
    expect(firstManifest.verification.cells.slice(0, 12).every((cell) => cell.edgeAlpha === 0)).toBe(true);
    expect(firstManifest.verification.cells.slice(12).every((cell) => cell.edgeAlpha > 0)).toBe(true);
  });
});

describe('facade/emissive atlas semantic contract', () => {
  it('pins all cells to unique row-major positions shared with the manifest', () => {
    expect(firstManifest.semantics).toEqual([...FACADE_EMISSIVE_CELLS]);
    expect(firstManifest.cellSize).toBe(FACADE_EMISSIVE_CELL_SIZE);
    expect(firstManifest.columns).toBe(FACADE_EMISSIVE_COLUMNS);
    expect(FACADE_EMISSIVE_CELLS.map(facadeEmissiveAtlasIndex)).toEqual([...Array(16).keys()]);
    expect(new Set(FACADE_EMISSIVE_CELLS).size).toBe(16);
    expect(facadeEmissiveAtlasRect('window-warm-sparse')).toEqual({ x: 0, y: 0, width: 64, height: 64 });
    expect(facadeEmissiveAtlasRect('sign-amber-wide')).toEqual({ x: 192, y: 64, width: 64, height: 64 });
    expect(facadeEmissiveAtlasRect('rail-safety-endcaps')).toEqual({ x: 192, y: 192, width: 64, height: 64 });
  });
});