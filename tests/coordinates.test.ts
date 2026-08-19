import { describe, expect, it } from 'vitest';
import { gridToScreen, screenToGrid } from '../src/world/coordinates';
describe('isometric coordinates', () => { it('round trips tile centers', () => { const c = { x: 400, y: 80, zoom: 1, tileW: 32, tileH: 16 }; const p = gridToScreen({ x: 12, y: 7 }, c); expect(screenToGrid(p, c)).toEqual({ x: 12, y: 7 }); }); });
