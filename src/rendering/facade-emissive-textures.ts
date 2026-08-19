import type { FacadeEmissiveCell } from '../assets/facade-emissive-atlas';
import { facadeEmissiveAtlasRect } from '../assets/facade-emissive-atlas';

let atlasImage: HTMLImageElement | null = null;

export const facadeEmissiveCellRect = (cell: FacadeEmissiveCell) => facadeEmissiveAtlasRect(cell);

export const getFacadeEmissiveAtlasImage = (): HTMLImageElement | null => {
  if (typeof Image === 'undefined') return null;
  if (!atlasImage) {
    atlasImage = new Image();
    atlasImage.onload = () => globalThis.dispatchEvent(new Event('facade-emissive-atlas-ready'));
    atlasImage.src = '/assets/facade-emissive-atlas.png';
  }
  return atlasImage.complete && atlasImage.naturalWidth > 0 ? atlasImage : null;
};
