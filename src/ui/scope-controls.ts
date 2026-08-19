import type { WorldState } from '../core/contracts';
import { getBuildingDefinition } from '../entities/definitions';
import { emergencyBuildingMarkers } from '../simulation/building-inspection';

export interface ScopeOption { id: string; label: string }
export interface ScopeOptions { facilities: ScopeOption[]; buildings: ScopeOption[] }

const responseTypes = new Set(['fire-station', 'clinic', 'police-station']);
const emergencyLabel = (kind: 'fire' | 'medical' | 'crime') => kind === 'fire' ? 'ACTIVE FIRE' : kind === 'medical' ? 'MEDICAL EMERGENCY' : 'ACTIVE CRIME';

export const buildScopeOptions = (world: WorldState): ScopeOptions => {
  const emergencyByEntity = new Map(emergencyBuildingMarkers(world).map(marker => [marker.entityId, marker.kind]));
  const labelFor = (type: string) => getBuildingDefinition(type)?.label ?? type;
  const facilities = world.entities
    .filter(entity => responseTypes.has(entity.type) && entity.progress >= 1)
    .map(entity => ({ id: entity.id, label: `${labelFor(entity.type)} — completed` }))
    .sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
  const buildings = world.entities
    .filter(entity => entity.kind === 'building')
    .map(entity => {
      const emergency = emergencyByEntity.get(entity.id);
      return { id: entity.id, label: `${labelFor(entity.type)}${emergency ? ` — ${emergencyLabel(emergency)}` : entity.progress >= 1 ? ' — completed' : ' — under construction'}` };
    })
    .sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
  return { facilities, buildings };
};
