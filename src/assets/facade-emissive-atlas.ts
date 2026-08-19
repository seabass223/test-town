/** Stable cell mapping for public/assets/facade-emissive-atlas.png. */
export const FACADE_EMISSIVE_CELL_SIZE = 64;
export const FACADE_EMISSIVE_COLUMNS = 4;

export const FACADE_EMISSIVE_CELLS = [
  'window-warm-sparse',
  'window-warm-bands',
  'window-cool-sparse',
  'window-cool-bands',
  'sign-cyan-wide',
  'sign-cyan-tall',
  'sign-magenta-wide',
  'sign-amber-wide',
  'rooftop-hvac-cluster',
  'rooftop-vent-bank',
  'rooftop-service-box',
  'rooftop-aerial-rail',
  'rail-amber-dashes',
  'rail-cyan-nodes',
  'rail-mixed-platform',
  'rail-safety-endcaps',
] as const;

export type FacadeEmissiveCell = (typeof FACADE_EMISSIVE_CELLS)[number];

export interface AtlasPixelRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export function facadeEmissiveAtlasIndex(cell: FacadeEmissiveCell): number {
  return FACADE_EMISSIVE_CELLS.indexOf(cell);
}

export function facadeEmissiveAtlasRect(cell: FacadeEmissiveCell): AtlasPixelRect {
  const index = facadeEmissiveAtlasIndex(cell);
  return {
    x: (index % FACADE_EMISSIVE_COLUMNS) * FACADE_EMISSIVE_CELL_SIZE,
    y: Math.floor(index / FACADE_EMISSIVE_COLUMNS) * FACADE_EMISSIVE_CELL_SIZE,
    width: FACADE_EMISSIVE_CELL_SIZE,
    height: FACADE_EMISSIVE_CELL_SIZE,
  };
}