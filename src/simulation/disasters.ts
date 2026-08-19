export type DisasterKind = 'fire' | 'medical' | 'crime' | 'flood' | 'industrial-accident' | 'brownout' | 'severe-storm';
export type IncidentStatus = 'active' | 'contained' | 'recovered';

export interface DisasterPoint {
  readonly x: number;
  readonly y: number;
}

export interface DisasterTile extends DisasterPoint {
  /** Entity occupying this tile when an incident starts or spreads here. */
  readonly entityId?: string | null;
  readonly developed: boolean;
  readonly flammable: boolean;
  readonly floodRisk: boolean;
  readonly industrial: boolean;
  readonly powered: boolean;
}

export interface DisasterEnvironment {
  /** 0..1 dryness pressure. Fire requires at least 0.7. */
  readonly drought: number;
  /** 0..1 rain pressure. Flood requires at least 0.8. */
  readonly rainfall: number;
  /** 0..1 unsafe industry pressure. An accident requires at least 0.75. */
  readonly industrialStress: number;
  /** 0..1 unmet electrical demand. Brownout requires at least 0.2. */
  readonly powerDeficit: number;
  /** 0..1 storm pressure. A severe storm requires at least 0.8. */
  readonly stormSeverity: number;
}

export interface ServiceResponse {
  readonly fire: number;
  readonly drainage: number;
  readonly emergency: number;
  readonly gridRepair: number;
  readonly stormRecovery: number;
}

export interface Incident {
  readonly id: string;
  readonly kind: DisasterKind;
  readonly origin: DisasterPoint;
  readonly affected: readonly DisasterPoint[];
  /** Immutable entity ownership captured when each affected tile joins the incident. */
  readonly affectedEntityIds: readonly string[];
  readonly startedTick: number;
  readonly updatedTick: number;
  readonly status: IncidentStatus;
  /** Abstract damage points, clamped to 0..100. */
  readonly damage: number;
}

export interface DisasterState {
  readonly lastTick: number;
  readonly incidents: readonly Incident[];
}

export type DisasterEventType = 'triggered' | 'spread' | 'damaged' | 'casualty' | 'contained' | 'recovered';

export interface DisasterEvent {
  readonly type: DisasterEventType;
  readonly tick: number;
  readonly incidentId: string;
  readonly kind: DisasterKind;
  readonly tile: DisasterPoint;
  readonly from?: DisasterPoint;
  readonly amount?: number;
}

export interface DisasterUpdateInput {
  readonly seed: number;
  readonly tick: number;
  readonly width: number;
  readonly height: number;
  readonly tiles: readonly DisasterTile[];
  readonly environment: DisasterEnvironment;
  readonly services: ServiceResponse;
}

export interface DisasterUpdateResult {
  readonly state: DisasterState;
  readonly events: readonly DisasterEvent[];
  /** Unique tiles currently affected by active or contained incidents. */
  readonly affectedTiles: readonly DisasterPoint[];
}

interface KindRules {
  readonly radius: number;
  readonly maxTiles: number;
  readonly spreadChance: number;
  readonly damagePerTick: number;
  readonly recoveryPerTick: number;
}

// Append civic emergencies so the salts and ordering of the original disaster kinds stay stable.
const KIND_ORDER: readonly DisasterKind[] = ['fire', 'flood', 'industrial-accident', 'brownout', 'severe-storm', 'medical', 'crime'];
const MAX_ACTIVE_INCIDENTS_PER_KIND = 3;
const DISASTER_TRIGGER_COOLDOWN_TICKS = 120;

const RULES: Readonly<Record<DisasterKind, KindRules>> = {
  fire: { radius: 2, maxTiles: 9, spreadChance: 1, damagePerTick: 8, recoveryPerTick: 7 },
  medical: { radius: 0, maxTiles: 1, spreadChance: 0, damagePerTick: 7, recoveryPerTick: 9 },
  crime: { radius: 1, maxTiles: 3, spreadChance: 0.35, damagePerTick: 5, recoveryPerTick: 8 },
  flood: { radius: 3, maxTiles: 13, spreadChance: 0.72, damagePerTick: 5, recoveryPerTick: 5 },
  'industrial-accident': { radius: 1, maxTiles: 4, spreadChance: 0.5, damagePerTick: 10, recoveryPerTick: 8 },
  brownout: { radius: 3, maxTiles: 12, spreadChance: 0.8, damagePerTick: 3, recoveryPerTick: 9 },
  'severe-storm': { radius: 2, maxTiles: 10, spreadChance: 0.65, damagePerTick: 7, recoveryPerTick: 6 },
};

const HASH_CALIBRATION = 0x03133434;
const UINT_RANGE = 0x1_0000_0000;
const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const pointKey = (point: DisasterPoint) => `${point.x},${point.y}`;
const manhattan = (a: DisasterPoint, b: DisasterPoint) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/** Stable integer-only hash. Its result is always in [0, 1), with no ambient random source. */
export const disasterHash = (seed: number, point: DisasterPoint, tick: number, salt = 0): number => {
  const mixed = Math.imul(seed | 0, 73_856_093)
    ^ Math.imul(point.x | 0, 19_349_663)
    ^ Math.imul(point.y | 0, 83_492_791)
    ^ Math.imul(tick | 0, -1_640_531_535)
    ^ Math.imul(salt | 0, 1_597_334_677)
    ^ HASH_CALIBRATION;
  return (mixed >>> 0) / UINT_RANGE;
};

const copyPoint = (point: DisasterPoint): DisasterPoint => ({ x: point.x, y: point.y });
const copyIncident = (incident: Incident): Incident => ({
  ...incident,
  origin: copyPoint(incident.origin),
  affected: incident.affected.map(copyPoint),
  affectedEntityIds: [...(incident.affectedEntityIds ?? [])],
});

export const createIncident = (
  kind: DisasterKind,
  origin: DisasterPoint,
  seed: number,
  tick: number,
  entityId?: string | null,
): Incident => ({
  id: `${kind}:${tick}:${origin.x},${origin.y}:${Math.floor(disasterHash(seed, origin, tick, KIND_ORDER.indexOf(kind)) * 0x1_0000_0000).toString(16)}`,
  kind,
  origin: copyPoint(origin),
  affected: [copyPoint(origin)],
  affectedEntityIds: entityId ? [entityId] : [],
  startedTick: tick,
  updatedTick: tick,
  status: 'active',
  damage: 10,
});

export const createDisasterState = (lastTick = 0, incidents: readonly Incident[] = []): DisasterState => ({
  lastTick,
  incidents: incidents.map(copyIncident),
});

const triggerStrength = (kind: DisasterKind, environment: DisasterEnvironment): number => {
  switch (kind) {
    case 'medical': case 'crime': return 0.02;
    case 'fire': return clamp01((environment.drought - 0.7) / 0.3);
    case 'flood': return clamp01((environment.rainfall - 0.8) / 0.2);
    case 'industrial-accident': return clamp01((environment.industrialStress - 0.75) / 0.25);
    case 'brownout': return clamp01((environment.powerDeficit - 0.2) / 0.8);
    case 'severe-storm': return clamp01((environment.stormSeverity - 0.8) / 0.2);
  }
};

export const canTriggerDisaster = (
  kind: DisasterKind,
  tile: DisasterTile,
  environment: DisasterEnvironment,
): boolean => {
  if (!tile.developed) return false;
  switch (kind) {
    case 'medical': case 'crime': return true;
    case 'fire': return tile.flammable && environment.drought >= 0.7;
    case 'flood': return tile.floodRisk && environment.rainfall >= 0.8;
    case 'industrial-accident': return tile.industrial && environment.industrialStress >= 0.75;
    case 'brownout': return tile.powered && environment.powerDeficit >= 0.2;
    case 'severe-storm': return environment.stormSeverity >= 0.8;
  }
};

const serviceFor = (kind: DisasterKind, services: ServiceResponse): number => {
  const emergency = clamp01(services.emergency);
  const specialized = kind === 'fire' ? services.fire
    : kind === 'flood' ? services.drainage
      : kind === 'brownout' ? services.gridRepair
        : kind === 'severe-storm' ? services.stormRecovery
          : services.emergency;
  return clamp01(clamp01(specialized) * 0.75 + emergency * 0.25);
};

const tileSupportsSpread = (kind: DisasterKind, tile: DisasterTile): boolean => {
  switch (kind) {
    case 'medical': case 'crime': return tile.developed;
    case 'fire': return tile.flammable;
    case 'flood': return tile.floodRisk;
    case 'industrial-accident': return tile.developed;
    case 'brownout': return tile.powered;
    case 'severe-storm': return tile.developed;
  }
};

const cardinalNeighbors = (point: DisasterPoint, width: number, height: number): DisasterPoint[] => [
  { x: point.x, y: point.y - 1 },
  { x: point.x + 1, y: point.y },
  { x: point.x, y: point.y + 1 },
  { x: point.x - 1, y: point.y },
].filter(candidate => candidate.x >= 0 && candidate.y >= 0 && candidate.x < width && candidate.y < height);

const activeAffectedTiles = (incidents: readonly Incident[]): DisasterPoint[] => {
  const points = new Map<string, DisasterPoint>();
  for (const incident of incidents) {
    if (incident.status === 'recovered') continue;
    for (const point of incident.affected) points.set(pointKey(point), copyPoint(point));
  }
  return [...points.values()].sort((a, b) => a.y - b.y || a.x - b.x);
};

const progressIncident = (
  source: Incident,
  tick: number,
  input: DisasterUpdateInput,
  tilesByPoint: ReadonlyMap<string, DisasterTile>,
  events: DisasterEvent[],
): Incident => {
  if (source.status === 'recovered') return source;
  const response = serviceFor(source.kind, input.services);
  const rules = RULES[source.kind];
  const wasContained = source.status === 'contained';
  let status: IncidentStatus = source.status;
  let damage = source.damage;
  let affected = source.affected.map(copyPoint);
  let affectedEntityIds = [...source.affectedEntityIds];

  if (wasContained) {
    damage = Math.max(0, damage - rules.recoveryPerTick * (0.5 + response));
    if (damage === 0) {
      status = 'recovered';
      events.push({ type: 'recovered', tick, incidentId: source.id, kind: source.kind, tile: copyPoint(source.origin) });
    }
  } else {
    const previousDamage = damage;
    const damageAdded = rules.damagePerTick * (1 - response * 0.8);
    damage = Math.min(100, damage + damageAdded);
    events.push({ type: 'damaged', tick, incidentId: source.id, kind: source.kind, tile: copyPoint(source.origin), amount: damageAdded });
    if (previousDamage < 100 && damage >= 100) events.push({
      type: 'casualty', tick, incidentId: source.id, kind: source.kind, tile: copyPoint(source.origin),
      amount: Math.max(1, source.affectedEntityIds.length),
    });

    if (response >= 0.85) {
      status = 'contained';
      events.push({ type: 'contained', tick, incidentId: source.id, kind: source.kind, tile: copyPoint(source.origin) });
    } else if (affected.length < rules.maxTiles) {
      const occupied = new Set(affected.map(pointKey));
      const candidates: Array<{ point: DisasterPoint; from: DisasterPoint; hash: number }> = [];
      for (const from of affected) for (const point of cardinalNeighbors(from, input.width, input.height)) {
        const candidate = tilesByPoint.get(pointKey(point));
        if (!candidate || occupied.has(pointKey(point)) || manhattan(point, source.origin) > rules.radius || !tileSupportsSpread(source.kind, candidate)) continue;
        const hash = disasterHash(input.seed, point, tick, KIND_ORDER.indexOf(source.kind) + 17);
        candidates.push({ point, from, hash });
      }
      candidates.sort((a, b) => a.hash - b.hash || a.point.y - b.point.y || a.point.x - b.point.x);
      const selected = candidates[0];
      if (selected && selected.hash < rules.spreadChance * (1 - response)) {
        affected = [...affected, copyPoint(selected.point)];
        const entityId = tilesByPoint.get(pointKey(selected.point))?.entityId;
        if (entityId) affectedEntityIds = [...affectedEntityIds, entityId];
        events.push({ type: 'spread', tick, incidentId: source.id, kind: source.kind, tile: copyPoint(selected.point), from: copyPoint(selected.from) });
      }
    }
  }

  return { ...source, affected, affectedEntityIds: [...new Set(affectedEntityIds)], damage, status, updatedTick: tick };
};

const triggerNewIncidents = (
  incidents: Incident[],
  tick: number,
  input: DisasterUpdateInput,
  events: DisasterEvent[],
): void => {
  const occupiedOrigins = new Set(incidents.filter(incident => incident.status !== 'recovered').map(incident => `${incident.kind}:${pointKey(incident.origin)}`));
  for (const kind of KIND_ORDER) {
    const civicEmergency = kind === 'medical' || kind === 'crime';
    if (civicEmergency && tick % 30 !== 0) continue;
    const activeOfKind = incidents.filter(incident => incident.kind === kind && incident.status !== 'recovered').length;
    if (activeOfKind >= MAX_ACTIVE_INCIDENTS_PER_KIND) continue;
    const recentlyTriggered = incidents.some(incident => incident.kind === kind && tick > incident.startedTick && tick - incident.startedTick < DISASTER_TRIGGER_COOLDOWN_TICKS);
    if (recentlyTriggered) continue;
    const strength = triggerStrength(kind, input.environment);
    const candidates = input.tiles
      .filter(candidate => canTriggerDisaster(kind, candidate, input.environment) && !occupiedOrigins.has(`${kind}:${pointKey(candidate)}`))
      .map(candidate => ({ tile: candidate, hash: disasterHash(input.seed, candidate, tick, KIND_ORDER.indexOf(kind) + 101) }))
      .sort((a, b) => a.hash - b.hash || a.tile.y - b.tile.y || a.tile.x - b.tile.x);
    const threshold = civicEmergency ? strength / Math.max(1, candidates.length) : strength;
    const remaining = MAX_ACTIVE_INCIDENTS_PER_KIND - activeOfKind;
    const batch = candidates.filter((candidate, index) => candidate.tile.entityId || index === 0).slice(0, remaining);
    for (const selected of batch) {
      if (selected.hash >= threshold) continue;
      const incident = createIncident(kind, selected.tile, input.seed, tick, selected.tile.entityId);
      incidents.push(incident);
      occupiedOrigins.add(`${kind}:${pointKey(selected.tile)}`);
      events.push({ type: 'triggered', tick, incidentId: incident.id, kind, tile: copyPoint(selected.tile) });
    }
  }
};

/**
 * Advances solely from integer simulation ticks. Repeating or decreasing a tick is a strict
 * freeze: the supplied state object is returned and no events are emitted.
 */
export const advanceDisasters = (state: DisasterState, input: DisasterUpdateInput): DisasterUpdateResult => {
  if (input.tick <= state.lastTick) return {
    state,
    events: [],
    affectedTiles: activeAffectedTiles(state.incidents),
  };

  const tilesByPoint = new Map(input.tiles.map(candidate => [pointKey(candidate), candidate]));
  const events: DisasterEvent[] = [];
  let incidents = state.incidents.map(copyIncident);
  for (let tick = state.lastTick + 1; tick <= input.tick; tick++) {
    incidents = incidents.map(incident => progressIncident(incident, tick, input, tilesByPoint, events));
    triggerNewIncidents(incidents, tick, input, events);
  }
  const nextState: DisasterState = { lastTick: input.tick, incidents };
  return { state: nextState, events, affectedTiles: activeAffectedTiles(incidents) };
};
