import type { GridPoint } from '../core/contracts';
import { detailVariant } from './visual-variants';

export const NIGHT_PALETTE = {
  sky: '#071326',
  terrain: '#122638',
  terrainRaised: '#193044',
  road: '#111b28',
  roadEdge: '#28394a',
  roof: '#26394a',
  wallLight: '#385064',
  wallShadow: '#172838',
  warm: '#ffb33c',
  warmHot: '#ffe6a3',
  cyan: '#54e8ff',
  magenta: '#ff5bd7',
  haze: '#1a4265',
} as const;

export type SilhouetteTier = 'low' | 'mid' | 'high';
export type RooflineKind = 'flat' | 'stepped' | 'crowned';
export type EmissiveKind = 'off' | 'warm' | 'cool';

export interface BuildingNightProfile {
  tier: SilhouetteTier;
  heightScale: number;
  footprintScale: number;
  roofline: RooflineKind;
  sign: 'cyan' | 'magenta' | 'amber' | null;
  windowColumns: number;
}

/** Stable authored-looking massing variation derived only from saved world data. */
export const buildingNightProfile = (
  seed: number,
  point: GridPoint,
  type: string,
  stories: number,
): BuildingNightProfile => {
  const tier: SilhouetteTier = stories >= 4 ? 'high' : stories >= 2 ? 'mid' : 'low';
  const variation = detailVariant(seed, point, type.length + stories * 11, 4);
  const heightScale = tier === 'high' ? 1.22 + variation * .045 : tier === 'mid' ? 1.02 + variation * .035 : .82 + variation * .035;
  const footprintScale = .74 + detailVariant(seed, point, type.length + 71, 4) * .04;
  const roofline: RooflineKind = tier === 'high' ? (variation % 2 ? 'crowned' : 'stepped') : tier === 'mid' && variation === 3 ? 'stepped' : 'flat';
  const commercial = type.startsWith('commercial');
  const office = type.includes('office');
  const signChoice = detailVariant(seed, point, type.length + 131, 3);
  const sign = commercial || office ? (signChoice === 0 ? 'cyan' : signChoice === 1 ? 'magenta' : 'amber') : null;
  return { tier, heightScale, footprintScale, roofline, sign, windowColumns: tier === 'high' ? 4 : tier === 'mid' ? 3 : 2 };
};

/** Sparse, deterministic occupancy lighting. Unpowered buildings fail dark. */
export const emissiveWindow = (
  seed: number,
  point: GridPoint,
  face: number,
  floor: number,
  column: number,
  powered: boolean,
): EmissiveKind => {
  if (!powered) return 'off';
  const salt = 211 + face * 97 + floor * 29 + column * 13;
  const choice = detailVariant(seed, point, salt, 20);
  if (choice < 8) return 'warm';
  if (choice < 12) return 'cool';
  return 'off';
};

/** Center-band contrast envelope for a tilt-shift miniature treatment. */
export const miniatureFocus = (screenY: number, canvasHeight: number): number => {
  const height = Math.max(1, canvasHeight);
  const distance = Math.abs(screenY / height - .5) * 2;
  return Math.max(.3, Math.min(1, 1 - distance * .78));
};
