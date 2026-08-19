import type { DisasterIncidentRecord } from '../core/contracts';

export const DISASTER_TICKS_PER_MONTH = 30;

export const incidentRecoveryMonths = (
  incident: DisasterIncidentRecord,
  currentTick: number,
): number => {
  const endTick = incident.status === 'recovered' ? incident.updatedTick : currentTick;
  return Math.max(0, Math.ceil((Math.max(incident.startedTick, endTick) - incident.startedTick) / DISASTER_TICKS_PER_MONTH));
};

export const longestIndividualRecoveryMonths = (
  incidents: readonly DisasterIncidentRecord[],
  currentTick: number,
): number => incidents.reduce(
  (longest, incident) => Math.max(longest, incidentRecoveryMonths(incident, currentTick)),
  0,
);
