import type { ServiceFacility } from './city-services';

export const SERVICE_FACILITY_SPECS = {
  school: { service: 'education', reach: 14, capacity: 32, monthlyCost: 12 },
  'police-station': { service: 'police', reach: 18, capacity: 250, monthlyCost: 36 },
  'fire-station': { service: 'fire', reach: 16, capacity: 200, monthlyCost: 30 },
  clinic: { service: 'health', reach: 14, capacity: 180, monthlyCost: 40 },
} as const satisfies Readonly<Record<string, Omit<ServiceFacility, 'id' | 'tile' | 'active'>>>;

export type ServiceFacilityType = keyof typeof SERVICE_FACILITY_SPECS;
export const SERVICE_FACILITY_TYPES = new Set<ServiceFacilityType>(
  Object.keys(SERVICE_FACILITY_SPECS) as ServiceFacilityType[],
);

export const isServiceFacilityType = (type: string): type is ServiceFacilityType =>
  SERVICE_FACILITY_TYPES.has(type as ServiceFacilityType);
