import type { TerrainFaceDirection } from '../core/contracts';

export const PALETTE = {
  grass: '#183448', hill: '#26394a', mountain: '#303c49', river: '#17435c', lake: '#153b55', ocean: '#102f49', beach: '#594e43', forest: '#142f37', road: '#111b28', roadMark: '#8d7b54', residential: '#42d47a', commercial: '#d08d67', industrial: '#4f8fc5', power: '#ffc65c', water: '#61c9db', selection: '#ffe778', invalid: '#ff7169', outline: '#0b1825', shadow: 'rgba(2, 9, 18, .48)', ink: '#152b3b', white: '#f4f5db', dark: '#091724',
  waterSurface: '#153b55', faceUp: '#1c3548', faceSouth: '#1a3042', faceSouthwest: '#122638', faceWest: '#172c3e', faceNorthwest: '#13283a', faceNortheast: '#193144', faceEast: '#1a3245', faceSoutheast: '#1b3346',
} as Record<string, string>;

let slopeStroke = 'rgba(62, 91, 111, .24)';
let flatStroke = 'rgba(54, 82, 103, .14)';
const waterTerrains = new Set(['river', 'lake', 'ocean']);
export const isWaterTerrain = (terrain: string) => waterTerrains.has(terrain);
export const surfaceColor = (terrain: string, direction: TerrainFaceDirection): string => isWaterTerrain(terrain) ? PALETTE.waterSurface : PALETTE[`face${direction.replace(/^./, letter => letter.toUpperCase())}`] ?? PALETTE.faceUp;
export const surfaceStroke = (terrain: string, slope: string | undefined): string | null => isWaterTerrain(terrain) ? null : slope && slope !== 'none' ? slopeStroke : flatStroke;
export const setPaletteColor = (key: string, color: string) => { PALETTE[key] = color; };
export const setSlopeStroke = (color: string) => { slopeStroke = color; };
export const setFlatStroke = (color: string) => { flatStroke = color; };
export const getSlopeStroke = () => slopeStroke;
export const getFlatStroke = () => flatStroke;
