import { describe, expect, it } from 'vitest';
import { buildChartSeries, buildWaterResourceCards, deficitColumns, electricalResourceStatus, nextResourceTab } from '../src/ui/power-chart';

const samples = [
  { tick: 1, available: 48, residential: 8, commercial: 0, totalDemand: 8 },
  { tick: 2, available: 48, residential: 16, commercial: 16, totalDemand: 56 },
  { tick: 3, available: 96, residential: 24, commercial: 32, totalDemand: 72 },
];

describe('power chart series', () => {
  it('builds exactly the requested labeled color lines', () => {
    const series = buildChartSeries(samples, 600, 240);
    expect(series.map(line => ({ key: line.key, label: line.label, color: line.color }))).toEqual([
      { key: 'available', label: 'Total electrical available', color: '#ffd84a' },
      { key: 'commercial', label: 'Commercial consumption', color: '#4a9ee8' },
      { key: 'residential', label: 'Residential consumption', color: '#58d26f' },
    ]);
    expect(series.every(line => line.points.length === samples.length)).toBe(true);
  });

  it('keeps every plotted point inside the chart bounds', () => {
    const series = buildChartSeries(samples, 600, 240);
    for (const line of series) for (const point of line.points) {
      expect(point.x).toBeGreaterThanOrEqual(0); expect(point.x).toBeLessThanOrEqual(600);
      expect(point.y).toBeGreaterThanOrEqual(0); expect(point.y).toBeLessThanOrEqual(240);
    }
  });

  it('marks over-capacity history without adding a fourth line', () => {
    expect(deficitColumns(samples, 300)).toEqual([{ x: 100, width: 100 }]);
    expect(buildChartSeries(samples, 300, 100)).toHaveLength(3);
  });
});

describe('resource tab keyboard navigation', () => {
  it('moves right/left between tabs and wraps', () => {
    expect(nextResourceTab('electrical', 'ArrowRight')).toBe('water');
    expect(nextResourceTab('water', 'ArrowRight')).toBe('electrical');
    expect(nextResourceTab('water', 'ArrowLeft')).toBe('electrical');
    expect(nextResourceTab('electrical', 'ArrowLeft')).toBe('water');
  });

  it('moves to the first or last tab with Home or End', () => {
    expect(nextResourceTab('water', 'Home')).toBe('electrical');
    expect(nextResourceTab('electrical', 'End')).toBe('water');
  });
});

describe('electrical resource status', () => {
  it('explains how to start an empty electrical network instead of calling zero reserve stable', () => {
    expect(electricalResourceStatus({ available: 0, totalDemand: 0, reserve: 0 })).toEqual({
      kind: 'empty',
      message: 'NO ELECTRICAL NETWORK: build a Solar Plant or Wind Turbine, then connect buildings with power lines.',
    });
  });
});

describe('water resource summary', () => {
  it('reports finite supply, actual sector consumption, demand, and unused capacity', () => {
    const cards = buildWaterResourceCards({
      totalGeneration: 240, totalDemand: 180, totalConsumption: 150, reserve: 90,
      residentialConsumption: 64, commercialConsumption: 36,
      industrialConsumption: 32, otherConsumption: 18,
    });
    expect(cards.map(card => [card.label, card.value])).toEqual([
      ['PUMP CAPACITY', 240], ['TOTAL DEMAND', 180], ['ACTUAL USE', 150], ['UNUSED CAPACITY', 90],
      ['RESIDENTIAL', 64], ['COMMERCIAL', 36], ['INDUSTRIAL', 32], ['CIVIC / OTHER', 18],
    ]);
  });
});
