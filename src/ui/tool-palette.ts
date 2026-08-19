import type { ToolKind } from '../core/contracts';

export interface ToolPaletteCallbacks {
  onToolSelected: (tool: ToolKind) => void;
}

export interface ToolPaletteOptions {
  root?: HTMLElement;
  activeTool?: ToolKind;
  callbacks: ToolPaletteCallbacks;
}

export type ToolGroup = 'Site & terrain' | 'Networks & zones' | 'Civic systems';
export interface ToolDefinition {
  kind: ToolKind;
  label: string;
  shortcut: string;
  icon: string;
  group: ToolGroup;
  description: string;
}

const TOOLS: readonly ToolDefinition[] = [
  { kind: 'select', label: 'Scope', shortcut: 'Q', icon: 'scope', group: 'Site & terrain', description: 'Open accessible Building Information without changing the city.' },
  { kind: 'road', label: 'Road', shortcut: 'R', icon: 'road', group: 'Site & terrain', description: 'Lay a connected transport tile.' },
  { kind: 'rail', label: 'Rail', shortcut: 'T', icon: 'rail', group: 'Site & terrain', description: 'Lay connected rail after it unlocks at 120 residents.' },
  { kind: 'bulldoze-up', label: 'Raise', shortcut: 'B', icon: 'bulldoze-up', group: 'Site & terrain', description: 'Raise and grade nearby terrain.' },
  { kind: 'bulldoze-down', label: 'Lower', shortcut: '⇧B', icon: 'bulldoze-down', group: 'Site & terrain', description: 'Lower and grade nearby terrain.' },
  { kind: 'bulldoze-level', label: 'Level', shortcut: 'L', icon: 'bulldoze-level', group: 'Site & terrain', description: 'Level terrain to the selected tile.' },
  { kind: 'delete', label: 'Remove', shortcut: 'Del', icon: 'delete', group: 'Site & terrain', description: 'Remove built infrastructure or zoning.' },
  { kind: 'power', label: 'Power', shortcut: 'P', icon: 'power', group: 'Networks & zones', description: 'Extend the electrical distribution grid.' },
  { kind: 'water', label: 'Water', shortcut: 'W', icon: 'water', group: 'Networks & zones', description: 'Route underground pipes, including intake pipes beneath natural water.' },
  { kind: 'water-pump', label: 'Pump', shortcut: 'K', icon: 'water-pump', group: 'Networks & zones', description: 'Build on clear land; source flow begins when its pipe reaches natural water.' },
  { kind: 'water-tower', label: 'Tower', shortcut: 'Y', icon: 'water-tower', group: 'Networks & zones', description: 'Build a compact elevated tank on one tile to enable building service.' },
  { kind: 'residential', label: 'Residential', shortcut: 'Z', icon: 'residential', group: 'Networks & zones', description: 'Designate land for homes.' },
  { kind: 'commercial', label: 'Commercial', shortcut: 'C', icon: 'commercial', group: 'Networks & zones', description: 'Designate land for shops and offices.' },
  { kind: 'industrial', label: 'Industrial', shortcut: 'I', icon: 'industrial', group: 'Networks & zones', description: 'Designate land for industry.' },
  { kind: 'upgrade', label: 'Upgrade', shortcut: 'U', icon: 'upgrade', group: 'Civic systems', description: 'Modernize an eligible developed building.' },
  { kind: 'school', label: 'School', shortcut: 'S', icon: 'school', group: 'Civic systems', description: 'Place a public school when unlocked.' },
  { kind: 'police', label: 'Police', shortcut: 'J', icon: 'police', group: 'Civic systems', description: 'Build a road-linked district safety office.' },
  { kind: 'fire', label: 'Fire', shortcut: 'F', icon: 'fire', group: 'Civic systems', description: 'Build an engine house for fire response.' },
  { kind: 'clinic', label: 'Clinic', shortcut: 'H', icon: 'clinic', group: 'Civic systems', description: 'Build a community clinic for health coverage.' },
  { kind: 'solar', label: 'Solar', shortcut: 'O', icon: 'solar', group: 'Civic systems', description: 'Build clean daytime generation.' },
  { kind: 'wind', label: 'Wind', shortcut: 'N', icon: 'wind', group: 'Civic systems', description: 'Build renewable wind generation.' },
  { kind: 'grid-monitor', label: 'Resources', shortcut: 'G', icon: 'grid-monitor', group: 'Civic systems', description: 'Open Resource Management for electrical and water supply, demand, and consumption.' },
];

const GROUPS: readonly ToolGroup[] = ['Site & terrain', 'Networks & zones', 'Civic systems'];

export class ToolPalette {
  readonly element: HTMLElement;
  private readonly buttons = new Map<ToolKind, HTMLButtonElement>();
  private activeTool: ToolKind;
  private readonly callbacks: ToolPaletteCallbacks;

  constructor(options: ToolPaletteOptions) {
    this.callbacks = options.callbacks;
    this.activeTool = options.activeTool ?? 'road';
    this.element = document.createElement('nav');
    this.element.className = 'tool-palette panel-bevel';
    this.element.setAttribute('aria-labelledby', 'tool-palette-title');
    this.render();
    options.root?.append(this.element);
  }

  setActiveTool(tool: ToolKind): void {
    this.activeTool = tool;
    for (const [kind, button] of this.buttons) {
      const active = kind === tool;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    }
  }

  getActiveTool(): ToolKind {
    return this.activeTool;
  }

  setToolEnabled(tool: ToolKind, enabled: boolean, reason = ''): void {
    const button = this.buttons.get(tool);
    if (!button) return;
    const definition = TOOLS.find(item => item.kind === tool);
    button.disabled = !enabled;
    button.setAttribute('aria-disabled', String(!enabled));
    button.dataset.tooltip = enabled ? definition?.description ?? '' : `Unavailable — ${reason}`;
    button.title = button.dataset.tooltip;
  }

  private render(): void {
    const header = document.createElement('div');
    header.className = 'tool-palette__header';
    header.innerHTML = '<div><span class="eyebrow">PUBLIC WORKS</span><h2 class="tool-palette__heading" id="tool-palette-title">Command tools</h2></div><div class="tool-palette__header-actions"><span class="tool-palette__lamp" aria-label="Workstation ready"></span><button class="tool-palette__toggle" type="button" aria-expanded="true" title="Collapse Public Works"><span aria-hidden="true">‹</span><span class="sr-only">Collapse Public Works</span></button></div>';
    const toggle = header.querySelector<HTMLButtonElement>('.tool-palette__toggle')!;
    toggle.addEventListener('click', () => {
      const collapsed = this.element.classList.toggle('is-collapsed');
      toggle.setAttribute('aria-expanded', String(!collapsed));
      toggle.title = collapsed ? 'Expand Public Works' : 'Collapse Public Works';
      toggle.querySelector('.sr-only')!.textContent = toggle.title;
    });
    this.element.append(header);

    for (const group of GROUPS) {
      const section = document.createElement('section');
      section.className = 'tool-group';
      section.setAttribute('aria-labelledby', `tool-group-${group.replaceAll(/\W/g, '-').toLowerCase()}`);
      const heading = document.createElement('h3');
      heading.id = `tool-group-${group.replaceAll(/\W/g, '-').toLowerCase()}`;
      heading.textContent = group;
      section.append(heading);
      const list = document.createElement('div');
      list.className = 'tool-palette__grid';
      for (const definition of TOOLS.filter(tool => tool.group === group)) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'tool-button';
        button.dataset.tool = definition.kind;
        button.dataset.tooltip = definition.description;
        button.title = definition.description;
        button.setAttribute('aria-label', `${definition.label}. ${definition.description} Shortcut ${definition.shortcut}.`);
        button.setAttribute('aria-pressed', 'false');
        button.setAttribute('aria-disabled', 'false');
        button.innerHTML = `<span class="tool-icon tool-icon--${definition.icon}" aria-hidden="true"><i></i><b></b></span><span class="tool-button__label">${definition.label}</span><kbd aria-hidden="true">${definition.shortcut}</kbd>`;
        button.addEventListener('click', () => {
          this.setActiveTool(definition.kind);
          this.callbacks.onToolSelected(definition.kind);
        });
        this.buttons.set(definition.kind, button);
        list.append(button);
      }
      section.append(list);
      this.element.append(section);
    }
    this.setActiveTool(this.activeTool);
  }
}

export const toolDefinitions = TOOLS;
export const toolGroups = GROUPS;
