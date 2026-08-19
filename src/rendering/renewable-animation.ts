export type WindRotorFrame = 0 | 1;

export const windRotorFrame = (simulationTick: number): WindRotorFrame => Math.abs(Math.floor(simulationTick)) % 2 === 0 ? 0 : 1;

const ROTOR_POSES = [
  [-90, 30, 150],
  [-30, 90, 210],
] as const;

export const rotorAnglesForFrame = (frame: WindRotorFrame): readonly number[] => ROTOR_POSES[frame];
