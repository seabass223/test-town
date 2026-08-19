import type { GridPoint, ScreenPoint } from '../core/contracts';
export interface IsoCamera { x: number; y: number; zoom: number; tileW: number; tileH: number; }
export const gridToScreen = (grid: GridPoint, camera: IsoCamera): ScreenPoint => ({ x: camera.x + (grid.x - grid.y) * camera.tileW * camera.zoom, y: camera.y + (grid.x + grid.y) * camera.tileH * camera.zoom });
export const screenToGrid = (screen: ScreenPoint, camera: IsoCamera): GridPoint => { const sx = (screen.x - camera.x) / camera.zoom; const sy = (screen.y - camera.y) / camera.zoom; return { x: Math.floor((sy / camera.tileH + sx / camera.tileW) / 2), y: Math.floor((sy / camera.tileH - sx / camera.tileW) / 2) }; };
