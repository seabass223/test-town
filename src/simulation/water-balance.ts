import type { EntityState } from '../core/contracts';

/**
 * Water is measured in abstract monthly units. One source-connected pump can
 * support roughly 7–10 mixed starter blocks; larger/dense buildings consume
 * proportionally more so adding pumps remains a meaningful network decision.
 */
export const WATER_BALANCE = {
  pumpCapacity: 120,
  residentialStarter: 8,
  residentialTownhouse: 10,
  residentialApartment: 16,
  commercialStarter: 12,
  commercialTower: 16,
  industrialStarter: 20,
  civic: 12,
} as const;

const DEMAND_BY_TYPE: Readonly<Record<string, number>> = {
  'residential-starter': WATER_BALANCE.residentialStarter,
  'residential-townhouse': WATER_BALANCE.residentialTownhouse,
  'residential-apartment': WATER_BALANCE.residentialApartment,
  'residential-courtyard': 12,
  'residential-walkup': 14,
  'residential-gable-row': 10,
  'residential-mixed-slab': 20,
  'commercial-starter': WATER_BALANCE.commercialStarter,
  'commercial-lowrise': WATER_BALANCE.commercialStarter,
  'commercial-tower': WATER_BALANCE.commercialTower,
  'commercial-night-cafe': 10,
  'commercial-workshop-row': 12,
  'commercial-mixed-slab': 20,
  'commercial-lantern-tower': 28,
  'commercial-slate-tower': 32,
  'commercial-market-hall': 16,
  'industrial-starter': WATER_BALANCE.industrialStarter,
  'industrial-office': 16,
  'industrial-warehouse': 18,
  'industrial-service-bay': 16,
  'industrial-logistics-loft': 24,
  school: 14,
  'civic-library': 14,
  'police-station': WATER_BALANCE.civic,
  'fire-station': WATER_BALANCE.civic,
  clinic: 18,
};

export type WaterDemandCategory = 'residential' | 'commercial' | 'industrial' | 'other';

export const waterDemandFor = (type: string): number => DEMAND_BY_TYPE[type] ?? 0;

export const waterDemandCategoryFor = (entity: Pick<EntityState, 'type'>): WaterDemandCategory =>
  entity.type.startsWith('residential-') ? 'residential'
    : entity.type.startsWith('commercial-') ? 'commercial'
      : entity.type.startsWith('industrial-') ? 'industrial' : 'other';
