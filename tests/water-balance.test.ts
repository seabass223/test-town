import { describe, expect, it } from 'vitest';
import { WATER_BALANCE, waterDemandFor } from '../src/simulation/water-balance';

describe('municipal water balance', () => {
  it('uses finite pump capacity and type-specific building demand', () => {
    expect(WATER_BALANCE.pumpCapacity).toBe(120);
    expect(waterDemandFor('residential-starter')).toBe(8);
    expect(waterDemandFor('residential-apartment')).toBe(16);
    expect(waterDemandFor('commercial-starter')).toBe(12);
    expect(waterDemandFor('commercial-slate-tower')).toBe(32);
    expect(waterDemandFor('industrial-starter')).toBe(20);
    expect(waterDemandFor('clinic')).toBe(18);
    expect(waterDemandFor('water-tower')).toBe(0);
    expect(waterDemandFor('unknown')).toBe(0);
  });
});
