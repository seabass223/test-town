export type TerrainKind = 'grass' | 'hill' | 'mountain' | 'river' | 'lake' | 'ocean' | 'beach' | 'forest';
export type ZoneKind = 'residential' | 'commercial' | 'industrial';
export type ToolKind = 'select' | 'road' | 'rail' | 'bulldoze-up' | 'bulldoze-down' | 'bulldoze-level' | 'delete' | 'power' | 'water' | 'water-pump' | 'water-tower' | 'school' | 'police' | 'fire' | 'clinic' | 'solar' | 'wind' | 'upgrade' | 'grid-monitor' | ZoneKind;
export type EntityKind = 'building' | 'utility' | 'decoration';
export type SlopeDirection = 'none' | 'north' | 'east' | 'south' | 'west';
export type BridgeKind = 'concrete' | 'suspension';
export type TerrainFaceDirection = 'up' | 'south' | 'southwest' | 'west' | 'northwest' | 'northeast' | 'east' | 'southeast';
export interface GridPoint { readonly x: number; readonly y: number; }
export interface ScreenPoint { readonly x: number; readonly y: number; }
export interface Tile { terrain: TerrainKind; elevation: number; slope: SlopeDirection; road: boolean; bridge?: BridgeKind | null; rail: boolean; railStation: boolean; zone: ZoneKind | null; pipe: boolean; power: boolean; entityId: string | null; }
export interface PowerHistorySample { tick: number; available: number; residential: number; commercial: number; totalDemand: number; }
export interface TaxRates { residential: number; commercial: number; industrial: number; }
export interface ServiceBudgets { police: number; fire: number; health: number; education: number; }
export type DisasterKindRecord = 'fire' | 'medical' | 'crime' | 'flood' | 'industrial-accident' | 'brownout' | 'severe-storm';
export interface DisasterIncidentRecord { id: string; kind: DisasterKindRecord; origin: GridPoint; affected: GridPoint[]; affectedEntityIds: string[]; startedTick: number; updatedTick: number; status: 'active' | 'contained' | 'recovered'; damage: number; }
export interface DisasterStateRecord { lastTick: number; incidents: DisasterIncidentRecord[]; }
export interface DisasterStatistics { survived: number; populationLost: number; longestRecoveryMonths: number; }
export interface WorldState { seed: number; width: number; height: number; tiles: Tile[]; money: number; population: number; jobs: number; happiness: number; powerCapacity: number; powerDemand: number; powerHistory: PowerHistorySample[]; rawMaterials: number; finishedGoods: number; experience: number; pollution: number; residentialDemand: number; commercialDemand: number; industrialDemand: number; landValue: number; taxRates: TaxRates; monthlyTaxIncome: number; serviceBudgets: ServiceBudgets; disasterState: DisasterStateRecord; disasterStats: DisasterStatistics; monthsWithPowerReserve: number; tick: number; year: number; month: number; entities: EntityState[]; }
export interface EntityState { id: string; kind: EntityKind; type: string; tile: GridPoint; progress: number; upkeep: number; income: number; }
export const indexOf = (p: GridPoint, width: number) => p.y * width + p.x;
export const inBounds = (p: GridPoint, width: number, height: number) => p.x >= 0 && p.y >= 0 && p.x < width && p.y < height;
