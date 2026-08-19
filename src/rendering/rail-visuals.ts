/** Rail is a compact visual/state slice, not a passenger-routing simulation. */
export const RAIL_COST = 220;
export { RAIL_UNLOCK_POPULATION } from '../simulation/progression';

/** Stable loop phase driven only by persisted simulation ticks. */
export const railMovementPhase = (tick: number, period = 24): number => {
  const safePeriod = Math.max(1, Math.floor(period));
  return ((Math.floor(tick) % safePeriod) + safePeriod) % safePeriod / safePeriod;
};