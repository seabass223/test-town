import type { PowerHistorySample, WorldState } from '../core/contracts';
import { analyzeWaterNetwork, type WaterNetworkAnalysis } from '../simulation/water-network';
import { powerBreakdownForWorld } from '../simulation/power-network';
import { WATER_BALANCE } from '../simulation/water-balance';

type SeriesKey = 'available' | 'commercial' | 'residential';
export type ResourceTab = 'electrical' | 'water';
interface ChartPoint { x: number; y: number; }
export interface ChartSeries { key: SeriesKey; label: string; color: string; points: ChartPoint[]; }
export interface ResourceCard { label: string; value: number; }

export const nextResourceTab = (current: ResourceTab, key: string): ResourceTab => {
  if (key === 'Home') return 'electrical';
  if (key === 'End') return 'water';
  if (key === 'ArrowRight' || key === 'ArrowLeft') return current === 'electrical' ? 'water' : 'electrical';
  return current;
};

interface ElectricalStatusInput { available: number; totalDemand: number; reserve: number; }
export interface ElectricalResourceStatus { kind: 'empty' | 'deficit' | 'stable'; message: string; }

export const electricalResourceStatus = (breakdown: ElectricalStatusInput): ElectricalResourceStatus => {
  if (breakdown.available === 0 && breakdown.totalDemand === 0) return {
    kind: 'empty',
    message: 'NO ELECTRICAL NETWORK: build a Solar Plant or Wind Turbine, then connect buildings with power lines.',
  };
  if (breakdown.reserve < 0) return {
    kind: 'deficit',
    message: `ELECTRICAL DEFICIT: demand exceeds supply by ${Math.abs(breakdown.reserve)} kWh/tick.`,
  };
  return { kind: 'stable', message: `ELECTRICAL STABLE: ${breakdown.reserve} kWh/tick reserve available.` };
};

type WaterResourceTotals = Pick<WaterNetworkAnalysis,
  'totalGeneration' | 'totalDemand' | 'totalConsumption' | 'reserve' |
  'residentialConsumption' | 'commercialConsumption' | 'industrialConsumption' | 'otherConsumption'>;

const SERIES: readonly Omit<ChartSeries, 'points'>[] = [
  { key: 'available', label: 'Total electrical available', color: '#ffd84a' },
  { key: 'commercial', label: 'Commercial consumption', color: '#4a9ee8' },
  { key: 'residential', label: 'Residential consumption', color: '#58d26f' },
];

export const buildChartSeries = (samples: readonly PowerHistorySample[], width: number, height: number): ChartSeries[] => {
  const maximum = Math.max(16, ...samples.flatMap(sample => [sample.available, sample.commercial, sample.residential]));
  return SERIES.map(definition => ({
    ...definition,
    points: samples.map((sample, index) => ({
      x: samples.length <= 1 ? 0 : index / (samples.length - 1) * width,
      y: height - sample[definition.key] / maximum * height,
    })),
  }));
};

export const deficitColumns = (samples: readonly PowerHistorySample[], width: number) => {
  const columnWidth = samples.length ? width / samples.length : 0;
  return samples.flatMap((sample, index) => sample.totalDemand > sample.available ? [{ x: index * columnWidth, width: columnWidth }] : []);
};

export const buildWaterResourceCards = (analysis: WaterResourceTotals): ResourceCard[] => [
  { label: 'PUMP CAPACITY', value: analysis.totalGeneration },
  { label: 'TOTAL DEMAND', value: analysis.totalDemand },
  { label: 'ACTUAL USE', value: analysis.totalConsumption },
  { label: 'UNUSED CAPACITY', value: analysis.reserve },
  { label: 'RESIDENTIAL', value: analysis.residentialConsumption },
  { label: 'COMMERCIAL', value: analysis.commercialConsumption },
  { label: 'INDUSTRIAL', value: analysis.industrialConsumption },
  { label: 'CIVIC / OTHER', value: analysis.otherConsumption },
];

export class PowerChart {
  readonly element: HTMLDialogElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly summary: HTMLElement;
  private readonly status: HTMLElement;
  private readonly explanation: HTMLElement;
  private readonly legend: HTMLElement;
  private readonly tabPanels: Record<ResourceTab, HTMLElement>;
  private tab: ResourceTab = 'electrical';
  private returnFocus: HTMLElement | null = null;
  private inerted = new Map<HTMLElement, boolean>();

  constructor(private world: WorldState, root: HTMLElement = document.body) {
    this.element = document.createElement('dialog');
    this.element.className = 'power-chart resource-management';
    this.element.dataset.resourceTab = this.tab;
    this.element.hidden = true;
    this.element.setAttribute('aria-labelledby', 'power-chart-title');
    this.element.innerHTML = `<div class="power-chart__window panel-bevel"><header><div><small>TEST TOWN RESOURCE CONTROL</small><h2 id="power-chart-title">RESOURCE MANAGEMENT</h2></div><button type="button" class="power-chart__close" aria-label="Close resource management">×</button></header><nav class="resource-tabs" role="tablist" aria-label="Resource type"><button id="resource-tab-electrical" type="button" role="tab" data-resource-tab="electrical" aria-selected="true" aria-controls="resource-panel-electrical" tabindex="0">Electrical</button><button id="resource-tab-water" type="button" role="tab" data-resource-tab="water" aria-selected="false" aria-controls="resource-panel-water" tabindex="-1">Water</button></nav><div id="resource-panel-electrical" role="tabpanel" aria-labelledby="resource-tab-electrical" tabindex="0"><p class="power-chart__explanation"></p><div class="power-chart__summary"></div><div class="power-chart__status" role="status"></div><canvas width="760" height="320" aria-label="Line graph of electrical supply and residential and commercial consumption over the latest 120 simulation ticks"></canvas><div class="power-chart__legend"><span><i class="legend-yellow"></i>Total electrical available</span><span><i class="legend-blue"></i>Commercial consumption</span><span><i class="legend-green"></i>Residential consumption</span></div></div><div id="resource-panel-water" role="tabpanel" aria-labelledby="resource-tab-water" tabindex="0" hidden></div></div>`;
    this.canvas = this.element.querySelector('canvas')!;
    this.summary = this.element.querySelector('.power-chart__summary')!;
    this.status = this.element.querySelector('.power-chart__status')!;
    this.explanation = this.element.querySelector('.power-chart__explanation')!;
    this.legend = this.element.querySelector('.power-chart__legend')!;
    this.tabPanels = {
      electrical: this.element.querySelector('#resource-panel-electrical')!,
      water: this.element.querySelector('#resource-panel-water')!,
    };
    this.element.querySelector<HTMLButtonElement>('.power-chart__close')!.addEventListener('click', () => this.close());
    this.element.addEventListener('click', event => { if (event.target === this.element) this.close(); });
    this.element.addEventListener('cancel', event => { event.preventDefault(); this.close(); });
    this.element.addEventListener('keydown', event => this.handleDialogKeydown(event));
    for (const button of this.element.querySelectorAll<HTMLButtonElement>('[data-resource-tab]')) {
      button.addEventListener('click', () => this.setTab(button.dataset.resourceTab as ResourceTab));
      button.addEventListener('keydown', event => this.handleTabKeydown(event, button));
    }
    root.append(this.element);
  }

  setWorld(world: WorldState) { this.world = world; if (this.isOpen) this.update(); }
  open() {
    if (this.isOpen) return;
    this.returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const parent = this.element.parentElement;
    if (parent) for (const sibling of [...parent.children]) {
      if (!(sibling instanceof HTMLElement) || sibling === this.element) continue;
      this.inerted.set(sibling, sibling.inert);
      sibling.inert = true;
    }
    parent?.classList.add('resource-modal-open');
    this.element.hidden = false;
    this.element.showModal();
    this.update();
    this.selectedTabButton.focus();
  }
  close() {
    if (!this.isOpen) return;
    this.element.close();
    this.element.hidden = true;
    this.element.parentElement?.classList.remove('resource-modal-open');
    for (const [sibling, wasInert] of this.inerted) if (sibling.isConnected) sibling.inert = wasInert;
    this.inerted.clear();
    const target = this.returnFocus;
    this.returnFocus = null;
    if (target?.isConnected) target.focus();
  }
  toggle() { this.isOpen ? this.close() : this.open(); }
  get isOpen() { return this.element.open; }

  private get selectedTabButton() {
    return this.element.querySelector<HTMLButtonElement>('[data-resource-tab][aria-selected="true"]')!;
  }

  private setTab(tab: ResourceTab) {
    this.tab = tab;
    this.element.dataset.resourceTab = tab;
    for (const button of this.element.querySelectorAll<HTMLButtonElement>('[data-resource-tab]')) {
      const selected = button.dataset.resourceTab === tab;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
    for (const [name, panel] of Object.entries(this.tabPanels) as [ResourceTab, HTMLElement][]) panel.hidden = name !== tab;
    this.tabPanels[tab].append(this.explanation, this.summary, this.status, this.canvas, this.legend);
    this.update();
  }

  private handleTabKeydown(event: KeyboardEvent, button: HTMLButtonElement) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    this.setTab(nextResourceTab(button.dataset.resourceTab as ResourceTab, event.key));
    this.selectedTabButton.focus();
  }

  private handleDialogKeydown(event: KeyboardEvent) {
    if (event.key !== 'Tab') return;
    const focusable = [...this.element.querySelectorAll<HTMLElement>('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')]
      .filter(candidate => !candidate.closest('[hidden]'));
    if (!focusable.length) { event.preventDefault(); return; }
    const first = focusable[0], last = focusable.at(-1)!;
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    else if (!this.element.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
  }

  update() {
    if (this.tab === 'water') this.updateWater();
    else this.updateElectrical();
  }

  private updateElectrical() {
    const breakdown = powerBreakdownForWorld(this.world);
    const share = (value: number) => breakdown.totalDemand ? Math.round(value / breakdown.totalDemand * 100) : 0;
    this.explanation.textContent = 'Each value is kWh per simulation tick. Red graph bands mark historical electrical deficits.';
    this.summary.innerHTML = `<div><b>SUPPLY</b><strong>${breakdown.available}</strong><small>kWh / tick</small></div><div><b>TOTAL LOAD</b><strong>${breakdown.totalDemand}</strong><small>kWh / tick</small></div><div class="sector-residential"><b>RESIDENTIAL</b><strong>${breakdown.residential}</strong><small>${share(breakdown.residential)}% of total</small></div><div class="sector-commercial"><b>COMMERCIAL</b><strong>${breakdown.commercial}</strong><small>${share(breakdown.commercial)}% of total</small></div><div><b>OTHER LOAD</b><strong>${breakdown.other}</strong><small>${share(breakdown.other)}% of total</small></div><div class="sector-reserve"><b>RESERVE</b><strong>${breakdown.reserve}</strong><small>kWh / tick</small></div>`;
    const resourceStatus = electricalResourceStatus(breakdown);
    this.element.classList.toggle('has-deficit', resourceStatus.kind === 'deficit');
    this.element.classList.toggle('has-warning', resourceStatus.kind === 'empty');
    this.status.textContent = resourceStatus.message;
    this.canvas.hidden = false; this.legend.hidden = false; this.draw();
  }

  private updateWater() {
    const analysis = analyzeWaterNetwork(this.world);
    const unserved = Math.max(0, analysis.totalDemand - analysis.totalConsumption);
    this.explanation.textContent = `Each source-connected Pump supplies ${WATER_BALANCE.pumpCapacity} water units. Towers distribute that finite capacity. Sector cards report actual consumption, not merely requested demand.`;
    this.summary.innerHTML = buildWaterResourceCards(analysis).map((card, index) => `<div class="${index === 3 ? 'sector-reserve' : index === 4 ? 'sector-residential' : index === 5 ? 'sector-commercial' : ''}"><b>${card.label}</b><strong>${card.value}</strong><small>${index >= 4 ? 'water units consumed' : index === 1 ? 'water units requested' : 'water units'}</small></div>`).join('');
    const deficit = unserved > 0;
    const missingNetwork = analysis.totalGeneration === 0 && analysis.totalDemand === 0;
    this.element.classList.toggle('has-deficit', deficit);
    this.element.classList.toggle('has-warning', missingNetwork);
    this.status.textContent = missingNetwork
      ? 'NO WATER NETWORK: connect an intake, completed Pump, Tower, and distribution pipes.'
      : deficit ? `WATER SHORTFALL: ${unserved} units are unserved. Add Pump capacity or connect isolated pipe components.`
        : `WATER BALANCED: ${analysis.reserve} units of unused Pump capacity; ${analysis.coveragePercent}% building coverage.`;
    this.canvas.hidden = true; this.legend.hidden = true;
  }

  private draw() {
    const context = this.canvas.getContext('2d')!;
    const width = this.canvas.width, height = this.canvas.height;
    const plot = { left: 54, top: 18, width: width - 72, height: height - 64 };
    const maximum = Math.max(16, ...this.world.powerHistory.flatMap(sample => [sample.available, sample.commercial, sample.residential]));
    context.clearRect(0, 0, width, height); context.fillStyle = '#13242d'; context.fillRect(0, 0, width, height);
    context.fillStyle = 'rgba(240,74,67,.42)'; for (const column of deficitColumns(this.world.powerHistory, plot.width)) context.fillRect(plot.left + column.x, plot.top, Math.max(6, column.width), plot.height);
    context.font = '11px Courier New'; context.textAlign = 'right'; context.textBaseline = 'middle';
    for (let row = 0; row <= 4; row++) {
      const y = plot.top + row / 4 * plot.height; const value = Math.round(maximum * (1 - row / 4));
      context.strokeStyle = '#34505a'; context.lineWidth = 1; context.beginPath(); context.moveTo(plot.left, y); context.lineTo(plot.left + plot.width, y); context.stroke();
      context.fillStyle = '#a9bcc0'; context.fillText(String(value), plot.left - 8, y);
    }
    context.textAlign = 'left'; context.fillStyle = '#839da5'; context.fillText('LATEST 120 SIMULATION TICKS', plot.left, height - 18);
    const history = this.world.powerHistory; if (history.length) { context.textAlign = 'left'; context.fillText(`TICK ${history[0].tick}`, plot.left, height - 34); context.textAlign = 'center'; context.fillText(`TICK ${history[Math.floor(history.length / 2)].tick}`, plot.left + plot.width / 2, height - 34); context.textAlign = 'right'; context.fillText(`TICK ${history.at(-1)!.tick}`, plot.left + plot.width - 2, height - 34); }
    for (const series of buildChartSeries(this.world.powerHistory, plot.width, plot.height)) {
      if (!series.points.length) continue;
      context.beginPath(); series.points.forEach((point, index) => { const x = plot.left + point.x, y = plot.top + point.y; if (index === 0) context.moveTo(x, y); else context.lineTo(x, y); });
      context.strokeStyle = series.color; context.lineWidth = 4; context.lineJoin = 'round'; context.lineCap = 'round'; context.stroke();
      const last = series.points.at(-1)!; context.fillStyle = series.color; context.beginPath(); context.arc(plot.left + last.x, plot.top + last.y, 4, 0, Math.PI * 2); context.fill();
      context.font = 'bold 11px Courier New'; context.textAlign = 'right'; const offset = series.key === 'commercial' ? -12 : series.key === 'residential' ? 13 : 12; const label = series.key === 'available' ? `SUPPLY ${this.world.powerCapacity}` : series.key === 'commercial' ? `C ${this.world.powerHistory.at(-1)?.commercial ?? 0}` : `R ${this.world.powerHistory.at(-1)?.residential ?? 0}`; context.fillText(label, plot.left + last.x - 14, plot.top + last.y + offset);
    }
  }
}
