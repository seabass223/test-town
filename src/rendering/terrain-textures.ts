import type { TerrainKind } from '../core/contracts';

const CELLS: Record<TerrainKind, number> = { grass: 0, hill: 1, mountain: 2, beach: 3, forest: 4, river: 5, lake: 6, ocean: 7 };
export const terrainAtlasCell = (terrain: TerrainKind) => CELLS[terrain];

let atlasImage: HTMLImageElement | null = null;
export const getTerrainAtlasImage = (): HTMLImageElement | null => {
  if (typeof Image === 'undefined') return null;
  if (!atlasImage) {
    atlasImage = new Image();
    atlasImage.onload = () => globalThis.dispatchEvent(new Event('terrain-atlas-ready'));
    atlasImage.src = '/assets/terrain-atlas.png';
  }
  return atlasImage.complete && atlasImage.naturalWidth > 0 ? atlasImage : null;
};
