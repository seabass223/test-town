import { describe, expect, it } from 'vitest';
import { rotorAnglesForFrame, windRotorFrame } from '../src/rendering/renewable-animation';

describe('wind turbine sprite animation', () => {
  it('alternates between two deterministic rotor sprites on simulation ticks', () => {
    expect([0, 1, 2, 3, 4].map(windRotorFrame)).toEqual([0, 1, 0, 1, 0]);
  });

  it('authors two distinct three-blade poses offset by sixty degrees', () => {
    const first = rotorAnglesForFrame(0);
    const second = rotorAnglesForFrame(1);
    expect(first).toHaveLength(3);
    expect(second).toHaveLength(3);
    expect(first).not.toEqual(second);
    expect(second.map((angle, index) => angle - first[index])).toEqual([60, 60, 60]);
  });
});
