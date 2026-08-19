import { describe, expect, it } from 'vitest';
import type { DisasterIncidentRecord, EntityState, GridPoint, WorldState } from '../src/core/contracts';
import { EntityFactory } from '../src/entities/factory';
import { generateWorld } from '../src/world/generator';
import {
  dispatchEmergency,
  emergencyBuildingMarkers,
  inspectBuilding,
  serviceRequiredForEmergency,
} from '../src/simulation/building-inspection';

const prepareWorld = (): WorldState => {
  const world = generateWorld(91, 8, 8);
  for (const tile of world.tiles) {
    tile.terrain = 'grass'; tile.elevation = 0; tile.slope = 'none';
    tile.road = false; tile.rail = false; tile.zone = null; tile.pipe = false;
    tile.power = false; tile.entityId = null;
  }
  return world;
};

const occupy = (world: WorldState, entity: EntityState) => {
  world.tiles[entity.tile.y * world.width + entity.tile.x].entityId = entity.id;
};

const powerAndConnect = (world: WorldState, service: EntityState, target: EntityState) => {
  const panel = EntityFactory.create(world, 'solar-panel', { x: 0, y: service.tile.y }, { progress: 1 });
  occupy(world, panel);
  world.tiles[service.tile.y * world.width].power = true;
  world.tiles[service.tile.y * world.width + service.tile.x].power = true;
  const roadY = service.tile.y + 1;
  for (let x = service.tile.x; x <= target.tile.x; x++) world.tiles[roadY * world.width + x].road = true;
};

const incident = (kind: DisasterIncidentRecord['kind'], origin: GridPoint, id = `incident-${kind}`): DisasterIncidentRecord => ({
  id, kind, origin, affected: [{ ...origin }], startedTick: 4, updatedTick: 4,
  affectedEntityIds: [], status: 'active', damage: 35,
});

describe('building Scope inspection', () => {
  it('returns identity, lifecycle, utility yes/no and consumption, and current emergency details', () => {
    const world = prepareWorld();
    const building = EntityFactory.create(world, 'residential-starter', { x: 3, y: 3 }, { progress: 1 });
    occupy(world, building);
    world.disasterState.incidents = [{ ...incident('fire', building.tile), affectedEntityIds: [building.id] }];

    expect(inspectBuilding(world, building.tile)).toEqual({
      id: building.id,
      type: 'residential-starter',
      name: 'Starter House',
      status: 'Completed',
      power: false,
      electricityConsumption: 8,
      water: false,
      waterConsumption: 8,
      emergencies: [{ id: 'incident-fire', kind: 'fire', label: 'Fire', status: 'active', damage: 35 }],
    });
    expect(inspectBuilding(world, { x: 0, y: 0 })).toBeNull();
  });

  it('reports active electricity and water from the authoritative network analyses', () => {
    const world = prepareWorld();
    world.tiles[0].terrain = 'river';
    for (let x = 0; x <= 6; x++) world.tiles[2 * world.width + x].pipe = true;
    world.tiles[0].pipe = true;
    world.tiles[world.width].pipe = true;
    const pump = EntityFactory.create(world, 'water-pump', { x: 2, y: 2 }, { progress: 1 });
    const tower = EntityFactory.create(world, 'water-tower', { x: 4, y: 2 }, { progress: 1 });
    const building = EntityFactory.create(world, 'clinic', { x: 6, y: 2 }, { progress: 1 });
    occupy(world, pump); occupy(world, tower); occupy(world, building);
    for (let x = 0; x <= 6; x++) world.tiles[3 * world.width + x].power = true;
    const generator = EntityFactory.create(world, 'solar-panel', { x: 0, y: 3 }, { progress: 1 });
    occupy(world, generator);

    const details = inspectBuilding(world, building.tile)!;
    expect(details.power).toBe(true);
    expect(details.electricityConsumption).toBe(16);
    expect(details.water).toBe(true);
    expect(details.waterConsumption).toBe(18);
  });
});

describe('deterministic emergency dispatch', () => {
  it('maps fire, medical and crime emergencies to the required completed service', () => {
    expect(serviceRequiredForEmergency('fire')).toBe('fire-station');
    expect(serviceRequiredForEmergency('medical')).toBe('clinic');
    expect(serviceRequiredForEmergency('industrial-accident')).toBe('clinic');
    expect(serviceRequiredForEmergency('crime')).toBe('police-station');
  });

  it('anchors a high-priority marker to the exact affected building and deduplicates spread tiles', () => {
    const world = prepareWorld();
    const affected = EntityFactory.create(world, 'commercial-starter', { x: 5, y: 4 }, { progress: 1 });
    occupy(world, affected);
    world.disasterState.incidents = [{ ...incident('crime', affected.tile, 'crime-1'), affected: [affected.tile, affected.tile], affectedEntityIds: [affected.id] }];
    expect(emergencyBuildingMarkers(world)).toEqual([{ entityId: affected.id, point: affected.tile, kind: 'crime', incidentId: 'crime-1', buildingName: 'Corner Shop' }]);
  });

  it('does not transfer an incident to a replacement building at the same coordinates', () => {
    const world = prepareWorld();
    const original = EntityFactory.create(world, 'residential-starter', { x: 4, y: 4 }, { progress: 1 });
    occupy(world, original);
    world.disasterState.incidents = [incident('fire', original.tile, 'owned-fire')];
    (world.disasterState.incidents[0] as DisasterIncidentRecord & { affectedEntityIds: string[] }).affectedEntityIds = [original.id];

    world.entities = world.entities.filter(entity => entity.id !== original.id);
    const replacement = EntityFactory.create(world, 'commercial-starter', original.tile, { progress: 1 });
    world.entities.push(replacement);
    world.tiles[original.tile.y * world.width + original.tile.x].entityId = replacement.id;

    expect(inspectBuilding(world, replacement.tile)?.emergencies).toEqual([]);
    expect(emergencyBuildingMarkers(world)).toEqual([]);
  });

  it('fails closed when malformed in-memory incident ownership is absent', () => {
    const world = prepareWorld();
    const current = EntityFactory.create(world, 'residential-starter', { x: 4, y: 4 }, { progress: 1 });
    occupy(world, current);
    world.disasterState.incidents = [incident('fire', current.tile, 'legacy-unowned')];
    delete (world.disasterState.incidents[0] as Partial<DisasterIncidentRecord>).affectedEntityIds;
    expect(inspectBuilding(world, current.tile)?.emergencies).toEqual([]);
    expect(emergencyBuildingMarkers(world)).toEqual([]);
  });

  it('rejects the wrong or incomplete service without mutating or clearing the emergency', () => {
    const world = prepareWorld();
    const target = EntityFactory.create(world, 'residential-starter', { x: 4, y: 4 }, { progress: 1 });
    const clinic = EntityFactory.create(world, 'clinic', { x: 2, y: 2 }, { progress: 1 });
    const fire = EntityFactory.create(world, 'fire-station', { x: 1, y: 2 }, { progress: .5 });
    occupy(world, target); occupy(world, clinic); occupy(world, fire);
    world.disasterState.incidents = [{ ...incident('fire', target.tile), affectedEntityIds: [target.id] }];
    const before = JSON.stringify(world.disasterState);

    expect(dispatchEmergency(world, clinic.id, target.id)).toMatchObject({ resolved: false, reason: 'wrong-service' });
    expect(JSON.stringify(world.disasterState)).toBe(before);
    expect(dispatchEmergency(world, fire.id, target.id)).toMatchObject({ resolved: false, reason: 'service-incomplete' });
    expect(JSON.stringify(world.disasterState)).toBe(before);
  });

  it('rejects a completed service that is not operational', () => {
    const world = prepareWorld();
    const target = EntityFactory.create(world, 'residential-starter', { x: 4, y: 4 }, { progress: 1 });
    const station = EntityFactory.create(world, 'fire-station', { x: 1, y: 2 }, { progress: 1 });
    occupy(world, target); occupy(world, station);
    world.disasterState.incidents = [{ ...incident('fire', target.tile), affectedEntityIds: [target.id] }];
    const before = JSON.stringify(world.disasterState);

    expect(dispatchEmergency(world, station.id, target.id)).toMatchObject({ resolved: false, reason: 'service-inoperable' });
    expect(JSON.stringify(world.disasterState)).toBe(before);
  });

  it('resolves the stable oldest matching emergency only with the correct completed service', () => {
    const world = prepareWorld();
    const target = EntityFactory.create(world, 'residential-starter', { x: 4, y: 4 }, { progress: 1 });
    const station = EntityFactory.create(world, 'fire-station', { x: 1, y: 2 }, { progress: 1 });
    occupy(world, target); occupy(world, station);
    powerAndConnect(world, station, target);
    world.disasterState.incidents = [
      { ...incident('fire', target.tile, 'fire-b'), affectedEntityIds: [target.id] },
      { ...incident('fire', target.tile, 'fire-a'), startedTick: 2, affectedEntityIds: [target.id] },
    ];

    expect(dispatchEmergency(world, station.id, target.id)).toEqual({
      resolved: true,
      incidentId: 'fire-a',
      message: 'Engine House dispatched. Fire resolved at Starter House.',
    });
    expect(world.disasterState.incidents.find(item => item.id === 'fire-a')).toMatchObject({ status: 'recovered', damage: 0, updatedTick: world.tick });
    expect(world.disasterState.incidents.find(item => item.id === 'fire-b')?.status).toBe('active');
  });

  it('resolves the oldest incident matching the selected service when another emergency is older', () => {
    const world = prepareWorld();
    const target = EntityFactory.create(world, 'residential-starter', { x: 4, y: 4 }, { progress: 1 });
    const station = EntityFactory.create(world, 'fire-station', { x: 1, y: 2 }, { progress: 1 });
    occupy(world, target); occupy(world, station); powerAndConnect(world, station, target);
    world.disasterState.incidents = [
      { ...incident('crime', target.tile, 'older-crime'), startedTick: 1, affectedEntityIds: [target.id] },
      { ...incident('fire', target.tile, 'matching-fire'), startedTick: 2, affectedEntityIds: [target.id] },
    ];
    expect(dispatchEmergency(world, station.id, target.id)).toMatchObject({ resolved: true, incidentId: 'matching-fire' });
    expect(world.disasterState.incidents.find(item => item.id === 'older-crime')?.status).toBe('active');
  });
});
