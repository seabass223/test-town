import type { EntityState } from '../core/contracts';

export const ENERGY_BALANCE = {
  residentialPerBlock: 8,
  commercialPerBlock: 16,
  solarGeneration: 40,
  windGeneration: 72,
  industrialPerBlock: 16,
  schoolPerBlock: 16,
} as const;

export interface PowerBreakdown {
  available: number;
  residential: number;
  commercial: number;
  other: number;
  totalDemand: number;
  reserve: number;
}

export const generationFor = (type: string) => type === 'solar-panel'
  ? ENERGY_BALANCE.solarGeneration
  : type === 'wind-turbine' ? ENERGY_BALANCE.windGeneration : 0;

export const powerDemandFor = (type: string) => type === 'residential-starter'
  ? ENERGY_BALANCE.residentialPerBlock
  : type === 'residential-townhouse' ? 12
    : type === 'residential-apartment' ? 16
  : type === 'commercial-lowrise' || type === 'commercial-tower' || type === 'commercial-starter'
    ? ENERGY_BALANCE.commercialPerBlock
    : type === 'industrial-office' || type === 'industrial-starter' ? ENERGY_BALANCE.industrialPerBlock
      : type === 'school' || type === 'police-station' || type === 'fire-station' || type === 'clinic' ? ENERGY_BALANCE.schoolPerBlock : 0;

export const powerBreakdown = (entities: readonly EntityState[]): PowerBreakdown => {
  const completed = entities.filter(entity => entity.progress >= 1);
  const available = completed.reduce((total, entity) => total + generationFor(entity.type), 0);
  const residential = completed.reduce((total, entity) => total + (entity.type.startsWith('residential-') ? powerDemandFor(entity.type) : 0), 0);
  const commercial = completed.reduce((total, entity) => total + (entity.type.startsWith('commercial-') ? powerDemandFor(entity.type) : 0), 0);
  const totalDemand = completed.reduce((total, entity) => total + powerDemandFor(entity.type), 0);
  const other = totalDemand - residential - commercial;
  return { available, residential, commercial, other, totalDemand, reserve: available - totalDemand };
};
