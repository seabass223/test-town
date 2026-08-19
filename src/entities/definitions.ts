import type { EntityKind, ZoneKind } from '../core/contracts';

export interface EntityVisual {
  body: string;
  roof: string;
  accent: string;
  shadow: string;
  height: number;
  stories: number;
  style: 'house' | 'shop' | 'factory' | 'utility' | 'tree' | 'construction' | 'school' | 'office' | 'solar' | 'wind';
}

export interface BuildingDefinition {
  type: string;
  kind: EntityKind;
  label: string;
  zone?: ZoneKind;
  footprint: { width: number; height: number };
  cost: number;
  upkeep: number;
  income: number;
  visual: EntityVisual;
}

const house: EntityVisual = { body: '#b7b08d', roof: '#594b54', accent: '#d9c47a', shadow: '#4e514c', height: 12, stories: 1, style: 'house' };
const townhouse: EntityVisual = { body: '#c7b899', roof: '#754d4d', accent: '#f0cf78', shadow: '#5a514a', height: 21, stories: 2, style: 'house' };
const apartment: EntityVisual = { body: '#b8c2b2', roof: '#465b61', accent: '#f2d68a', shadow: '#52615d', height: 36, stories: 4, style: 'house' };
const shop: EntityVisual = { body: '#9b9f91', roof: '#425768', accent: '#d49a61', shadow: '#4e514c', height: 16, stories: 2, style: 'shop' };
const tower: EntityVisual = { body: '#718d9c', roof: '#344d5e', accent: '#c0dce2', shadow: '#354852', height: 30, stories: 4, style: 'shop' };
const factory: EntityVisual = { body: '#8e918a', roof: '#535c5a', accent: '#c78359', shadow: '#4e514c', height: 13, stories: 2, style: 'factory' };
const office: EntityVisual = { body: '#7694ad', roof: '#334f69', accent: '#c9e4ee', shadow: '#394c5c', height: 22, stories: 4, style: 'office' };
const school: EntityVisual = { body: '#d1c49b', roof: '#884d45', accent: '#f1d36c', shadow: '#4e514c', height: 15, stories: 2, style: 'school' };
const courtyardBlock: EntityVisual = { body: '#a99d88', roof: '#4d4650', accent: '#d9b86c', shadow: '#48474a', height: 19, stories: 2, style: 'house' };
const walkupBlock: EntityVisual = { body: '#9f8278', roof: '#493f49', accent: '#e2bf78', shadow: '#4a4143', height: 27, stories: 3, style: 'house' };
const gableRow: EntityVisual = { body: '#8e9990', roof: '#3e4b54', accent: '#d4c17f', shadow: '#424b49', height: 18, stories: 2, style: 'house' };
const nightCafe: EntityVisual = { body: '#7e7774', roof: '#354755', accent: '#e7a768', shadow: '#3d4247', height: 15, stories: 2, style: 'shop' };
const workshopRow: EntityVisual = { body: '#858f8a', roof: '#3e5057', accent: '#d58b5d', shadow: '#404949', height: 17, stories: 2, style: 'shop' };
const mixedSlab: EntityVisual = { body: '#71878b', roof: '#324852', accent: '#e1bd72', shadow: '#37484b', height: 38, stories: 5, style: 'shop' };
const residentialSlab: EntityVisual = { body: '#78898f', roof: '#3b4654', accent: '#d7c98d', shadow: '#3f474e', height: 43, stories: 6, style: 'house' };
const lanternTower: EntityVisual = { body: '#587681', roof: '#243c4b', accent: '#d8c778', shadow: '#2c3e46', height: 70, stories: 10, style: 'office' };
const slateTower: EntityVisual = { body: '#536b7d', roof: '#293747', accent: '#9ed5d1', shadow: '#2c3843', height: 82, stories: 12, style: 'office' };
const marketHall: EntityVisual = { body: '#9a8974', roof: '#41505a', accent: '#e4ae65', shadow: '#484744', height: 16, stories: 2, style: 'shop' };
const warehouse: EntityVisual = { body: '#747c79', roof: '#39464b', accent: '#be8158', shadow: '#3d4241', height: 11, stories: 1, style: 'factory' };
const serviceBay: EntityVisual = { body: '#687675', roof: '#35454a', accent: '#d39a5e', shadow: '#384342', height: 10, stories: 1, style: 'factory' };
const logisticsLoft: EntityVisual = { body: '#69797c', roof: '#35464e', accent: '#c58b61', shadow: '#394548', height: 29, stories: 4, style: 'factory' };
const civicLibrary: EntityVisual = { body: '#a9a083', roof: '#49505a', accent: '#e3c979', shadow: '#4b4b48', height: 24, stories: 3, style: 'school' };
const policeStation: EntityVisual = { body: '#7895aa', roof: '#273f56', accent: '#72e6f1', shadow: '#314552', height: 24, stories: 3, style: 'office' };
const fireStation: EntityVisual = { body: '#a96d61', roof: '#4b3840', accent: '#ffb45a', shadow: '#4f3f40', height: 18, stories: 2, style: 'factory' };
const clinicVisual: EntityVisual = { body: '#a9c0ba', roof: '#3d5961', accent: '#71e5cb', shadow: '#485b59', height: 25, stories: 3, style: 'school' };

export const BUILDINGS: Record<string, BuildingDefinition> = {
  'residential-starter': { type: 'residential-starter', kind: 'building', label: 'Starter House', zone: 'residential', footprint: { width: 1, height: 1 }, cost: 120, upkeep: 4, income: 16, visual: house },
  'residential-townhouse': { type: 'residential-townhouse', kind: 'building', label: 'Townhouse', zone: 'residential', footprint: { width: 1, height: 1 }, cost: 370, upkeep: 6, income: 28, visual: townhouse },
  'residential-apartment': { type: 'residential-apartment', kind: 'building', label: 'Garden Apartment', zone: 'residential', footprint: { width: 1, height: 1 }, cost: 870, upkeep: 10, income: 52, visual: apartment },
  'commercial-starter': { type: 'commercial-starter', kind: 'building', label: 'Corner Shop', zone: 'commercial', footprint: { width: 1, height: 1 }, cost: 180, upkeep: 5, income: 22, visual: shop },
  'commercial-lowrise': { type: 'commercial-lowrise', kind: 'building', label: 'Two-Storey Shop', zone: 'commercial', footprint: { width: 1, height: 1 }, cost: 180, upkeep: 5, income: 22, visual: shop },
  'commercial-tower': { type: 'commercial-tower', kind: 'building', label: 'Four-Storey Commerce Block', zone: 'commercial', footprint: { width: 1, height: 1 }, cost: 320, upkeep: 9, income: 48, visual: tower },
  'industrial-starter': { type: 'industrial-starter', kind: 'building', label: 'Small Factory', zone: 'industrial', footprint: { width: 1, height: 1 }, cost: 160, upkeep: 7, income: 25, visual: factory },
  'industrial-office': { type: 'industrial-office', kind: 'building', label: 'Work Office', zone: 'industrial', footprint: { width: 1, height: 1 }, cost: 220, upkeep: 10, income: 70, visual: office },
  school: { type: 'school', kind: 'building', label: 'Neighborhood School', zone: 'residential', footprint: { width: 1, height: 1 }, cost: 1000, upkeep: 12, income: 0, visual: school },
  'residential-courtyard': { type: 'residential-courtyard', kind: 'building', label: 'Mooncourt Homes', zone: 'residential', footprint: { width: 1, height: 1 }, cost: 460, upkeep: 7, income: 34, visual: courtyardBlock },
  'residential-walkup': { type: 'residential-walkup', kind: 'building', label: 'Ember Walkup', zone: 'residential', footprint: { width: 1, height: 1 }, cost: 650, upkeep: 9, income: 44, visual: walkupBlock },
  'residential-gable-row': { type: 'residential-gable-row', kind: 'building', label: 'Quiet Gable Row', zone: 'residential', footprint: { width: 1, height: 1 }, cost: 410, upkeep: 6, income: 31, visual: gableRow },
  'commercial-night-cafe': { type: 'commercial-night-cafe', kind: 'building', label: 'Afterglow Cafe', zone: 'commercial', footprint: { width: 1, height: 1 }, cost: 230, upkeep: 6, income: 27, visual: nightCafe },
  'commercial-workshop-row': { type: 'commercial-workshop-row', kind: 'building', label: 'Laneway Workshops', zone: 'commercial', footprint: { width: 1, height: 1 }, cost: 250, upkeep: 7, income: 30, visual: workshopRow },
  'commercial-mixed-slab': { type: 'commercial-mixed-slab', kind: 'building', label: 'Juniper Mixed Slab', zone: 'commercial', footprint: { width: 1, height: 1 }, cost: 760, upkeep: 15, income: 64, visual: mixedSlab },
  'residential-mixed-slab': { type: 'residential-mixed-slab', kind: 'building', label: 'Mica Terrace Slab', zone: 'residential', footprint: { width: 1, height: 1 }, cost: 920, upkeep: 16, income: 70, visual: residentialSlab },
  'commercial-lantern-tower': { type: 'commercial-lantern-tower', kind: 'building', label: 'Lantern Crown', zone: 'commercial', footprint: { width: 1, height: 1 }, cost: 1750, upkeep: 31, income: 132, visual: lanternTower },
  'commercial-slate-tower': { type: 'commercial-slate-tower', kind: 'building', label: 'Slate Needle', zone: 'commercial', footprint: { width: 1, height: 1 }, cost: 2150, upkeep: 38, income: 158, visual: slateTower },
  'commercial-market-hall': { type: 'commercial-market-hall', kind: 'building', label: 'Platform Market Hall', zone: 'commercial', footprint: { width: 1, height: 1 }, cost: 540, upkeep: 11, income: 49, visual: marketHall },
  'industrial-warehouse': { type: 'industrial-warehouse', kind: 'building', label: 'Bluehour Warehouse', zone: 'industrial', footprint: { width: 1, height: 1 }, cost: 290, upkeep: 8, income: 34, visual: warehouse },
  'industrial-service-bay': { type: 'industrial-service-bay', kind: 'building', label: 'Nightshift Service Bay', zone: 'industrial', footprint: { width: 1, height: 1 }, cost: 210, upkeep: 7, income: 29, visual: serviceBay },
  'industrial-logistics-loft': { type: 'industrial-logistics-loft', kind: 'building', label: 'Signal Freight Loft', zone: 'industrial', footprint: { width: 1, height: 1 }, cost: 610, upkeep: 14, income: 58, visual: logisticsLoft },
  'civic-library': { type: 'civic-library', kind: 'building', label: 'Lamplight Library', zone: 'residential', footprint: { width: 1, height: 1 }, cost: 1280, upkeep: 16, income: 0, visual: civicLibrary },
  'police-station': { type: 'police-station', kind: 'building', label: 'District Safety Office', footprint: { width: 1, height: 1 }, cost: 1500, upkeep: 35, income: 0, visual: policeStation },
  'fire-station': { type: 'fire-station', kind: 'building', label: 'Engine House', footprint: { width: 1, height: 1 }, cost: 1200, upkeep: 30, income: 0, visual: fireStation },
  clinic: { type: 'clinic', kind: 'building', label: 'Community Clinic', footprint: { width: 1, height: 1 }, cost: 1800, upkeep: 40, income: 0, visual: clinicVisual },
  'solar-panel': { type: 'solar-panel', kind: 'utility', label: 'Solar Array', footprint: { width: 1, height: 1 }, cost: 700, upkeep: 4, income: 0, visual: { body: '#31566f', roof: '#17364f', accent: '#87c9da', shadow: '#20323d', height: 5, stories: 1, style: 'solar' } },
  'wind-turbine': { type: 'wind-turbine', kind: 'utility', label: 'Wind Turbine', footprint: { width: 1, height: 1 }, cost: 1100, upkeep: 7, income: 0, visual: { body: '#d5ded9', roof: '#768b91', accent: '#ecf4e9', shadow: '#697579', height: 24, stories: 2, style: 'wind' } },
  'power-plant': { type: 'power-plant', kind: 'utility', label: 'Power Plant', footprint: { width: 2, height: 2 }, cost: 900, upkeep: 18, income: 0, visual: { body: '#777c7a', roof: '#3d4b52', accent: '#e2a34e', shadow: '#464b4b', height: 20, stories: 3, style: 'utility' } },
  'water-pump': { type: 'water-pump', kind: 'utility', label: 'Water Pump', footprint: { width: 1, height: 1 }, cost: 650, upkeep: 12, income: 0, visual: { body: '#718b91', roof: '#3f5964', accent: '#b6d2c9', shadow: '#465457', height: 15, stories: 2, style: 'utility' } },
  'water-tower': { type: 'water-tower', kind: 'utility', label: 'Water Tower', footprint: { width: 1, height: 1 }, cost: 1400, upkeep: 18, income: 0, visual: { body: '#718891', roof: '#314b58', accent: '#68dbe8', shadow: '#3f5158', height: 34, stories: 2, style: 'utility' } },
  tree: { type: 'tree', kind: 'decoration', label: 'Tree', footprint: { width: 1, height: 1 }, cost: 20, upkeep: 0, income: 0, visual: { body: '#405d49', roof: '#77915b', accent: '#b3a66a', shadow: '#48554a', height: 18, stories: 1, style: 'tree' } },
};

export const getBuildingDefinition = (type: string) => BUILDINGS[type];
