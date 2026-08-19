import type { DisasterIncidentRecord, DisasterKindRecord, EntityState, GridPoint, WorldState } from '../core/contracts';
import { indexOf, inBounds } from '../core/contracts';
import { getBuildingDefinition } from '../entities/definitions';
import { analyzeCityServices, type ServiceKind } from './city-services';
import { powerDemandFor } from './energy-balance';
import { analyzePowerNetwork, isTilePowered } from './power-network';
import { SERVICE_FACILITY_SPECS } from './service-facilities';
import { analyzeWaterNetwork } from './water-network';
import { waterDemandFor } from './water-balance';

export type DispatchableEmergency = 'fire' | 'medical' | 'crime';
export type DispatchServiceType = 'fire-station' | 'clinic' | 'police-station';

export interface BuildingEmergencyDetails {
  id: string;
  kind: DisasterKindRecord;
  label: string;
  status: DisasterIncidentRecord['status'];
  damage: number;
}

export interface BuildingInspection {
  id: string;
  type: string;
  name: string;
  status: 'Completed' | 'Under construction';
  power: boolean;
  electricityConsumption: number;
  water: boolean;
  waterConsumption: number;
  emergencies: BuildingEmergencyDetails[];
}

export interface EmergencyBuildingMarker {
  entityId: string;
  buildingName: string;
  point: GridPoint;
  kind: DispatchableEmergency;
  incidentId: string;
}

export type DispatchResult =
  | { resolved: true; incidentId: string; message: string }
  | { resolved: false; reason: 'service-not-found' | 'service-incomplete' | 'service-inoperable' | 'target-not-found' | 'no-emergency' | 'unsupported-emergency' | 'wrong-service'; message: string };

const EMERGENCY_LABELS: Record<DisasterKindRecord, string> = {
  fire: 'Fire', medical: 'Medical emergency', crime: 'Crime', flood: 'Flood',
  'industrial-accident': 'Industrial medical emergency', brownout: 'Brownout', 'severe-storm': 'Severe storm',
};


const entityAt = (world: WorldState, point: GridPoint): EntityState | undefined => {
  if (!inBounds(point, world.width, world.height)) return undefined;
  const id = world.tiles[indexOf(point, world.width)]?.entityId;
  return id ? world.entities.find(entity => entity.id === id) : undefined;
};

const incidentEntityIds = (incident: DisasterIncidentRecord): Set<string> => {
  if (!Array.isArray(incident.affectedEntityIds)) return new Set();
  return new Set(incident.affectedEntityIds);
};

export const waterConsumptionFor = waterDemandFor;

export const classifyDispatchableEmergency = (kind: DisasterKindRecord): DispatchableEmergency | null => {
  if (kind === 'fire' || kind === 'medical' || kind === 'crime') return kind;
  if (kind === 'industrial-accident') return 'medical';
  return null;
};

export const serviceRequiredForEmergency = (kind: DisasterKindRecord): DispatchServiceType | null => {
  const emergency = classifyDispatchableEmergency(kind);
  return emergency === 'fire' ? 'fire-station' : emergency === 'medical' ? 'clinic' : emergency === 'crime' ? 'police-station' : null;
};

export const inspectBuilding = (world: WorldState, point: GridPoint): BuildingInspection | null => {
  const entity = entityAt(world, point);
  const definition = entity ? getBuildingDefinition(entity.type) : undefined;
  if (!entity || !definition) return null;
  const powerAnalysis = analyzePowerNetwork(world);
  const waterAnalysis = analyzeWaterNetwork(world);
  const emergencies = world.disasterState.incidents
    .filter(incident => incident.status !== 'recovered' && incidentEntityIds(incident).has(entity.id))
    .sort((a, b) => a.startedTick - b.startedTick || a.id.localeCompare(b.id))
    .map(incident => ({
      id: incident.id,
      kind: incident.kind,
      label: EMERGENCY_LABELS[incident.kind],
      status: incident.status,
      damage: incident.damage,
    }));
  return {
    id: entity.id,
    type: entity.type,
    name: definition.label,
    status: entity.progress >= 1 ? 'Completed' : 'Under construction',
    power: entity.progress >= 1 && isTilePowered(world, entity.tile, powerAnalysis),
    electricityConsumption: powerDemandFor(entity.type),
    water: entity.progress >= 1 && waterAnalysis.suppliedEntities.has(entity.id),
    waterConsumption: waterConsumptionFor(entity.type),
    emergencies,
  };
};

export const emergencyBuildingMarkers = (world: WorldState): EmergencyBuildingMarker[] => {
  const markers = new Map<string, EmergencyBuildingMarker>();
  const incidents = world.disasterState.incidents
    .filter(incident => incident.status !== 'recovered')
    .sort((a, b) => a.startedTick - b.startedTick || a.id.localeCompare(b.id));
  for (const incident of incidents) {
    const kind = classifyDispatchableEmergency(incident.kind);
    if (!kind) continue;
    const ids = incidentEntityIds(incident);
    for (const entityId of ids) {
      const entity = world.entities.find(candidate => candidate.id === entityId);
      if (!entity) continue;
      const key = `${incident.id}:${entityId}`;
      if (!markers.has(key)) markers.set(key, { entityId, buildingName: getBuildingDefinition(entity.type)?.label ?? entity.type, point: { ...entity.tile }, kind, incidentId: incident.id });
    }
  }
  return [...markers.values()];
};

export const dispatchEmergency = (world: WorldState, serviceEntityId: string, targetEntityId: string): DispatchResult => {
  const service = world.entities.find(entity => entity.id === serviceEntityId);
  if (!service) return { resolved: false, reason: 'service-not-found', message: 'Select a service facility first.' };
  if (service.progress < 1) return { resolved: false, reason: 'service-incomplete', message: 'The selected service facility is not completed.' };
  const target = world.entities.find(entity => entity.id === targetEntityId);
  if (!target) return { resolved: false, reason: 'target-not-found', message: 'Select an affected building.' };
  const incidents = world.disasterState.incidents
    .filter(incident => incident.status !== 'recovered' && incidentEntityIds(incident).has(target.id))
    .sort((a, b) => a.startedTick - b.startedTick || a.id.localeCompare(b.id));
  if (!incidents.length) return { resolved: false, reason: 'no-emergency', message: 'The selected building has no current emergency.' };
  const selected = incidents.find(incident => serviceRequiredForEmergency(incident.kind) === service.type);
  if (!selected) {
    const required = incidents.map(incident => serviceRequiredForEmergency(incident.kind)).find((type): type is DispatchServiceType => type !== null);
    if (!required) return { resolved: false, reason: 'unsupported-emergency', message: 'This emergency cannot be manually dispatched.' };
    const label = required === 'fire-station' ? 'fire station' : required === 'clinic' ? 'clinic / hospital' : 'police station';
    return { resolved: false, reason: 'wrong-service', message: `Wrong service. Select a completed ${label}; the emergency remains active.` };
  }
  const required = serviceRequiredForEmergency(selected.kind)!;
  const spec = SERVICE_FACILITY_SPECS[required];
  const serviceKind: ServiceKind = spec.service;
  const analysis = analyzeCityServices(world, [{
    id: service.id,
    tile: service.tile,
    ...spec,
    active: isTilePowered(world, service.tile, analyzePowerNetwork(world)),
  }], { budgets: world.serviceBudgets });
  const operational = analysis.services[serviceKind];
  if (operational.operationalCapacity <= 0 || operational.effectiveness <= 0
    || !operational.coveredTileIndices.includes(indexOf(target.tile, world.width))) {
    return { resolved: false, reason: 'service-inoperable', message: 'The selected service is not powered, funded, and road-connected to the affected building.' };
  }
  selected.status = 'recovered';
  selected.damage = 0;
  selected.updatedTick = world.tick;
  world.disasterStats.survived += 1;
  const serviceName = getBuildingDefinition(service.type)?.label ?? service.type;
  const targetName = getBuildingDefinition(target.type)?.label ?? target.type;
  return { resolved: true, incidentId: selected.id, message: `${serviceName} dispatched. ${EMERGENCY_LABELS[selected.kind]} resolved at ${targetName}.` };
};
