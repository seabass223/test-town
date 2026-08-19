export type RoadSegmentKind = 'isolated' | 'endpoint' | 'straight-ne-sw' | 'straight-nw-se' | 'corner' | 't-junction' | 'intersection';

/** Neighbor mask bits are north=1, east=2, south=4, west=8. */
export const roadSegmentKind = (mask: number): RoadSegmentKind => {
  const normalized = mask & 15;
  const count = ((normalized & 1) ? 1 : 0) + ((normalized & 2) ? 1 : 0) + ((normalized & 4) ? 1 : 0) + ((normalized & 8) ? 1 : 0);
  if (count === 0) return 'isolated';
  if (count === 1) return 'endpoint';
  if (count === 4) return 'intersection';
  if (count === 3) return 't-junction';
  if (normalized === (1 | 4)) return 'straight-ne-sw';
  if (normalized === (2 | 8)) return 'straight-nw-se';
  return 'corner';
};

/** The atlas contains one 64x64 cell for every cardinal neighbor mask. */
export const roadAtlasCell = (mask: number) => mask & 15;

let atlasImage: HTMLImageElement | null = null;
export const getRoadAtlasImage = (): HTMLImageElement | null => {
  if (typeof Image === 'undefined') return null;
  if (!atlasImage) {
    atlasImage = new Image();
    atlasImage.onload = () => globalThis.dispatchEvent(new Event('road-atlas-ready'));
    atlasImage.src = '/assets/road-atlas.png';
  }
  return atlasImage.complete && atlasImage.naturalWidth > 0 ? atlasImage : null;
};
