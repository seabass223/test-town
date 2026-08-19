import type { GridPoint } from '../core/contracts';

const mix = (value: number) => {
  let result = value | 0;
  result = Math.imul(result ^ (result >>> 16), 0x7feb352d);
  result = Math.imul(result ^ (result >>> 15), 0x846ca68b);
  return (result ^ (result >>> 16)) >>> 0;
};

/** Stable per-tile visual choice. It never mutates or enters saved simulation state. */
export const detailVariant = (seed: number, point: GridPoint, salt = 0, count = 4) => {
  const limit = Math.max(1, Math.floor(count));
  return mix(seed ^ Math.imul(point.x + 1, 0x1f123bb5) ^ Math.imul(point.y + 1, 0x6c8e9cf5) ^ Math.imul(salt + 1, 0x45d9f3b)) % limit;
};

/** Simulation-tick animation phase; naturally freezes while the game is paused. */
export const motionPhase = (tick: number, frames: number) => ((Math.floor(tick) % Math.max(1, Math.floor(frames))) + Math.max(1, Math.floor(frames))) % Math.max(1, Math.floor(frames));
