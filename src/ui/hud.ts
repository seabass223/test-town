import type { ToolKind } from '../core/contracts';
import { ToolPalette, type ToolPaletteCallbacks } from './tool-palette';

export interface HudState {
  money: number;
  year: number;
  month: number;
  activeTool: ToolKind;
  cost: number;
  status: string;
  running: boolean;
  speed: 1 | 2 | 3;
  seed: number;
  overlays: boolean;
  debug: boolean;
  muted: boolean;
}

export interface HudCallbacks extends ToolPaletteCallbacks {
  onToggleRunning: (running: boolean) => void;
  onSpeedChanged: (speed: 1 | 2 | 3) => void;
  onNew: (seed: number) => void;
  onSave: () => void;
  onLoad: () => void;
  onOverlaysChanged: (visible: boolean) => void;
  onHelp: () => void;
  onDebugChanged: (enabled: boolean) => void;
  onMuteChanged: (muted: boolean) => void;
}

export interface HudOptions {
  root: HTMLElement;
  state: HudState;
  callbacks: HudCallbacks;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const money = (value: number) => `$${Math.max(0, value).toLocaleString('en-US')}`;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export class CityHud {
  readonly element: HTMLElement;
  readonly palette: ToolPalette;
  private state: HudState;
  private readonly callbacks: HudCallbacks;
  private readonly refs = new Map<string, HTMLElement>();

  constructor(options: HudOptions) {
    this.state = { ...options.state };
    this.callbacks = options.callbacks;
    this.element = el('section', 'city-hud');
    this.element.setAttribute('aria-label', 'City control panel');
    options.root.append(this.element);
    this.render();
    const toolRoot = this.element.querySelector<HTMLElement>('.city-hud__tools');
    this.palette = new ToolPalette({ root: toolRoot ?? undefined, activeTool: this.state.activeTool, callbacks: {
      onToolSelected: (tool) => { this.update({ activeTool: tool }); this.callbacks.onToolSelected(tool); },
    } });
  }

  update(next: Partial<HudState>): void {
    this.state = { ...this.state, ...next };
    this.palette.setActiveTool(this.state.activeTool);
    this.updateFields();
  }

  private render(): void {
    const top = el('header', 'city-hud__top panel-bevel');
    const brand = el('div', 'brand');
    brand.append(el('span', 'brand__mark', 'TT'), el('div', 'brand__copy', 'TEST TOWN'));
    top.append(brand);
    const stats = el('div', 'city-stats');
    stats.append(this.stat('FUNDS', 'money'), this.stat('DATE', 'date'), this.stat('TOOL', 'active-tool'), this.stat('COST', 'cost'));
    top.append(stats);
    this.element.append(top);

    const tools = el('div', 'city-hud__tools');
    this.element.append(tools);

    const lower = el('div', 'city-hud__lower');
    const status = el('div', 'status-bar panel-bevel');
    status.append(el('span', 'status-bar__lamp'), this.store('status', el('span', 'status-bar__text')));
    lower.append(status, this.makeTransport(), this.makeActions(), this.makeToggles());
    this.element.append(lower);
    this.updateFields();
  }

  private stat(label: string, key: string): HTMLElement {
    const item = el('div', 'stat');
    item.append(el('span', 'stat__label', label), this.store(key, el('strong', `stat__value stat__value--${key}`)));
    return item;
  }

  private makeTransport(): HTMLElement {
    const transport = el('div', 'transport panel-bevel');
    const play = el('button', 'transport__play') as HTMLButtonElement;
    play.type = 'button';
    play.addEventListener('click', () => { this.state.running = !this.state.running; this.updateFields(); this.callbacks.onToggleRunning(this.state.running); });
    this.store('play', play);
    transport.append(play);
    const speeds = el('div', 'transport__speeds');
    for (const speed of [1, 2, 3] as const) {
      const button = el('button', 'speed-button', `×${speed}`) as HTMLButtonElement;
      button.type = 'button';
      button.dataset.speed = String(speed);
      button.addEventListener('click', () => { this.state.speed = speed; this.updateFields(); this.callbacks.onSpeedChanged(speed); });
      speeds.append(button);
    }
    transport.append(speeds);
    return transport;
  }

  private makeActions(): HTMLElement {
    const actions = el('div', 'quick-actions panel-bevel');
    const seed = el('input', 'seed-input') as HTMLInputElement;
    seed.type = 'number'; seed.min = '0'; seed.max = '999999'; seed.step = '1'; seed.value = String(this.state.seed);
    seed.title = 'World seed'; seed.setAttribute('aria-label', 'World seed');
    const newButton = this.actionButton('NEW', 'new');
    newButton.addEventListener('click', () => this.callbacks.onNew(Number(seed.value) || 0));
    const save = this.actionButton('SAVE', 'save'); save.addEventListener('click', () => this.callbacks.onSave());
    const load = this.actionButton('LOAD', 'load'); load.addEventListener('click', () => this.callbacks.onLoad());
    actions.append(el('label', 'seed-label', 'SEED'), seed, newButton, save, load);
    return actions;
  }

  private makeToggles(): HTMLElement {
    const toggles = el('div', 'hud-toggles panel-bevel');
    const overlay = this.toggle('MAP', 'overlays', this.callbacks.onOverlaysChanged);
    const help = this.actionButton('?', 'help'); help.setAttribute('aria-label', 'Open help'); help.addEventListener('click', () => this.callbacks.onHelp());
    const debug = this.toggle('DBG', 'debug', this.callbacks.onDebugChanged);
    const mute = this.toggle('SND', 'muted', (muted) => this.callbacks.onMuteChanged(muted));
    toggles.append(overlay, help, debug, mute);
    return toggles;
  }

  private toggle(label: string, key: 'overlays' | 'debug' | 'muted', callback: (value: boolean) => void): HTMLButtonElement {
    const button = this.actionButton(label, key);
    button.addEventListener('click', () => { this.state[key] = !this.state[key]; this.updateFields(); callback(this.state[key]); });
    return button;
  }

  private actionButton(text: string, key: string): HTMLButtonElement {
    const button = el('button', `hud-button hud-button--${key}`, text) as HTMLButtonElement;
    button.type = 'button'; button.dataset.action = key;
    return button;
  }

  private store(key: string, node: HTMLElement): HTMLElement { this.refs.set(key, node); return node; }

  private updateFields(): void {
    this.refs.get('money')!.textContent = money(this.state.money);
    this.refs.get('date')!.textContent = `${MONTHS[Math.max(0, this.state.month - 1) % 12]} ${this.state.year}`;
    this.refs.get('active-tool')!.textContent = this.state.activeTool.toUpperCase();
    this.refs.get('cost')!.textContent = this.state.cost ? money(this.state.cost) : '—';
    this.refs.get('status')!.textContent = this.state.status;
    const play = this.refs.get('play')!;
    play.textContent = this.state.running ? 'Ⅱ' : '▶';
    play.setAttribute('aria-label', this.state.running ? 'Pause simulation' : 'Play simulation');
    play.setAttribute('aria-pressed', String(this.state.running));
    this.element.querySelectorAll<HTMLButtonElement>('.speed-button').forEach((button) => button.classList.toggle('is-active', button.dataset.speed === String(this.state.speed)));
    for (const key of ['overlays', 'debug', 'muted']) {
      const button = this.element.querySelector<HTMLButtonElement>(`[data-action="${key}"]`);
      button?.classList.toggle('is-active', this.state[key as 'overlays' | 'debug' | 'muted']);
      button?.setAttribute('aria-pressed', String(this.state[key as 'overlays' | 'debug' | 'muted']));
    }
  }
}
