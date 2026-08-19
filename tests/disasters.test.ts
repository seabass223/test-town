import { describe, expect, it } from 'vitest';
import {
  advanceDisasters,
  createDisasterState,
  createIncident,
  disasterHash,
  type DisasterEnvironment,
  type DisasterTile,
  type ServiceResponse,
} from '../src/simulation/disasters';

const environment = (overrides: Partial<DisasterEnvironment> = {}): DisasterEnvironment => ({
  drought: 0,
  rainfall: 0,
  industrialStress: 0,
  powerDeficit: 0,
  stormSeverity: 0,
  ...overrides,
});

const services = (overrides: Partial<ServiceResponse> = {}): ServiceResponse => ({
  fire: 0,
  drainage: 0,
  emergency: 0,
  gridRepair: 0,
  stormRecovery: 0,
  ...overrides,
});

const tile = (x: number, y: number, overrides: Partial<DisasterTile> = {}): DisasterTile => ({
  x,
  y,
  developed: true,
  flammable: false,
  floodRisk: false,
  industrial: false,
  powered: false,
  ...overrides,
});

const input = (tick: number, tiles: readonly DisasterTile[], env = environment(), response = services()) => ({
  seed: 715,
  tick,
  width: 8,
  height: 8,
  tiles,
  environment: env,
  services: response,
});

describe('deterministic disaster engine', () => {
  it('uses seed, coordinate, tick, and salt in a stable normalized hash', () => {
    expect(disasterHash(42, { x: 3, y: 7 }, 11, 5)).toBe(0.5400362517684698);
    expect(disasterHash(42, { x: 3, y: 7 }, 11, 5)).toBe(disasterHash(42, { x: 3, y: 7 }, 11, 5));
    expect(disasterHash(42, { x: 4, y: 7 }, 11, 5)).not.toBe(disasterHash(42, { x: 3, y: 7 }, 11, 5));
    expect(disasterHash(43, { x: 3, y: 7 }, 11, 5)).not.toBe(disasterHash(42, { x: 3, y: 7 }, 11, 5));
  });

  it('triggers each hazard only when its explicit tile and environment conditions are met', () => {
    const tiles = [
      tile(1, 1, { flammable: true }),
      tile(2, 1, { floodRisk: true }),
      tile(3, 1, { industrial: true }),
      tile(4, 1, { powered: true }),
      tile(5, 1),
    ];
    const quiet = advanceDisasters(createDisasterState(0), input(1, tiles));
    expect(quiet.state.incidents).toHaveLength(0);

    const hazardous = advanceDisasters(createDisasterState(0), input(1, tiles, environment({
      drought: 1,
      rainfall: 1,
      industrialStress: 1,
      powerDeficit: 1,
      stormSeverity: 1,
    })));
    expect(hazardous.state.incidents.map(incident => incident.kind)).toEqual([
      'fire', 'flood', 'industrial-accident', 'brownout', 'severe-storm',
    ]);
    expect(hazardous.events.filter(event => event.type === 'triggered')).toHaveLength(5);
  });

  it('captures entity ownership when an incident is triggered', () => {
    const ownedTile = { ...tile(1, 1, { flammable: true }), entityId: 'house-original' };
    const result = advanceDisasters(createDisasterState(0), input(1, [ownedTile], environment({ drought: 1 })));
    expect(result.state.incidents.find(incident => incident.kind === 'fire')?.affectedEntityIds).toEqual(['house-original']);
  });

  it('can deterministically trigger medical and crime incidents on developed tiles', () => {
    const developed = [tile(3, 3)];
    const triggered = new Set<string>();
    for (let tick = 1; tick <= 300; tick++) {
      const result = advanceDisasters(createDisasterState(tick - 1), input(tick, developed));
      for (const event of result.events) if (event.type === 'triggered') triggered.add(event.kind);
    }
    expect([...triggered].sort()).toEqual(['crime', 'medical']);
  });

  it('allows bounded same-kind incidents at distinct occupied origins through normal triggering', () => {
    const tiles = [
      tile(1, 1, { flammable: true, entityId: 'house-a' }),
      tile(6, 6, { flammable: true, entityId: 'house-b' }),
    ];
    const result = advanceDisasters(createDisasterState(0), input(2, tiles, environment({ drought: 1 })));
    const fires = result.state.incidents.filter(item => item.kind === 'fire' && item.status !== 'recovered');
    expect(fires).toHaveLength(2);
    expect(new Set(fires.map(item => item.origin.x + ',' + item.origin.y)).size).toBe(2);
    expect(new Set(fires.flatMap(item => item.affectedEntityIds))).toEqual(new Set(['house-a', 'house-b']));
  });

  it('returns byte-for-byte equivalent outcomes for identical state and input', () => {
    const initial = createDisasterState(4, [createIncident('fire', { x: 3, y: 3 }, 715, 3)]);
    const args = input(12, [
      tile(3, 3, { flammable: true }), tile(3, 2, { flammable: true }), tile(4, 3, { flammable: true }),
      tile(3, 4, { flammable: true }), tile(2, 3, { flammable: true }), tile(4, 4, { flammable: true }),
    ]);
    const first = advanceDisasters(initial, args);
    const second = advanceDisasters(initial, args);
    expect(second).toEqual(first);
    expect(initial.incidents[0].affected).toEqual([{ x: 3, y: 3 }]);
  });

  it('spreads through cardinal adjacency only and remains inside per-kind radius and tile caps', () => {
    const tiles = Array.from({ length: 64 }, (_, index) => tile(index % 8, Math.floor(index / 8), { flammable: true }));
    const initial = createDisasterState(0, [createIncident('fire', { x: 3, y: 3 }, 715, 0)]);
    const result = advanceDisasters(initial, input(30, tiles));
    const fire = result.state.incidents[0];
    expect(fire.affected.length).toBeLessThanOrEqual(9);
    for (const point of fire.affected) {
      expect(Math.abs(point.x - 3) + Math.abs(point.y - 3)).toBeLessThanOrEqual(2);
    }
    const spreadEvents = result.events.filter(event => event.type === 'spread');
    for (const event of spreadEvents) {
      expect(event.from).toBeDefined();
      expect(Math.abs(event.tile.x - event.from!.x) + Math.abs(event.tile.y - event.from!.y)).toBe(1);
    }
  });

  it('service response reduces spread and damage progression', () => {
    const tiles = Array.from({ length: 25 }, (_, index) => tile(index % 5, Math.floor(index / 5), { flammable: true }));
    const initial = createDisasterState(0, [createIncident('fire', { x: 2, y: 2 }, 715, 0)]);
    const unmitigated = advanceDisasters(initial, { ...input(1, tiles), width: 5, height: 5 });
    const mitigated = advanceDisasters(initial, { ...input(1, tiles, environment(), services({ fire: 1, emergency: 1 })), width: 5, height: 5 });
    expect(unmitigated.state.incidents[0].affected.length).toBeGreaterThan(mitigated.state.incidents[0].affected.length);
    expect(unmitigated.state.incidents[0].damage).toBeGreaterThan(mitigated.state.incidents[0].damage);
    expect(mitigated.state.incidents[0].status).toBe('contained');
  });

  it('keeps an unmitigated catastrophic incident active and emits casualty only at the first damage boundary crossing', () => {
    const source = { ...createIncident('fire', { x: 2, y: 2 }, 715, 0, 'house-1'), damage: 96 };
    const fireTile = tile(2, 2, { flammable: true, entityId: 'house-1' });
    const first = advanceDisasters(createDisasterState(0, [source]), { ...input(1, [fireTile]), width: 5, height: 5 });
    expect(first.state.incidents[0]).toMatchObject({ status: 'active', damage: 100 });
    expect(first.events.filter(event => event.type === 'casualty')).toHaveLength(1);
    const second = advanceDisasters(first.state, { ...input(2, [fireTile]), width: 5, height: 5 });
    expect(second.state.incidents[0]).toMatchObject({ status: 'active', damage: 100 });
    expect(second.events.filter(event => event.type === 'casualty')).toHaveLength(0);
  });

  it('progresses contained damage through deterministic recovery and removes recovered tiles from the active projection', () => {
    const initial = createDisasterState(0, [createIncident('industrial-accident', { x: 2, y: 2 }, 715, 0)]);
    const args = { ...input(20, [tile(2, 2, { industrial: true })], environment(), services({ emergency: 1 })), width: 5, height: 5 };
    const result = advanceDisasters(initial, args);
    expect(result.state.incidents[0].status).toBe('recovered');
    expect(result.state.incidents[0].damage).toBe(0);
    expect(result.events.some(event => event.type === 'recovered')).toBe(true);
    expect(result.affectedTiles).toEqual([]);
  });

  it('freezes completely when called again without a newer simulation tick', () => {
    const initial = createDisasterState(7, [createIncident('flood', { x: 1, y: 1 }, 715, 3)]);
    const result = advanceDisasters(initial, input(7, [tile(1, 1, { floodRisk: true })], environment({ rainfall: 1 })));
    expect(result.state).toBe(initial);
    expect(result.events).toEqual([]);
    expect(result.affectedTiles).toEqual([{ x: 1, y: 1 }]);
  });
});
