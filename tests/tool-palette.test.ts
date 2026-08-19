import { describe, expect, it } from 'vitest';
import { toolDefinitions, toolGroups } from '../src/ui/tool-palette';

describe('bulldozer tool modes', () => {
  it('exposes separate raise, lower, and level buttons', () => {
    const tools = toolDefinitions.map(tool => tool.kind);
    expect(tools).toContain('bulldoze-up');
    expect(tools).toContain('bulldoze-down');
    expect(tools).toContain('bulldoze-level');
    expect(tools).not.toContain('bulldoze');
  });

  it('exposes dedicated resource management for electrical and water balance', () => {
    const monitor = toolDefinitions.find(tool => tool.kind === 'grid-monitor');
    expect(monitor).toMatchObject({ label: 'Resources', icon: 'grid-monitor' });
    expect(monitor?.description).toContain('electrical and water');
  });

  it('exposes a dedicated building upgrade tool', () => {
    const upgrade = toolDefinitions.find(tool => (tool.kind as string) === 'upgrade');
    expect(upgrade).toMatchObject({ label: 'Upgrade', shortcut: 'U', icon: 'upgrade' });
  });

  it('exposes a dedicated rail tool with cost and unlock-oriented guidance', () => {
    const rail = toolDefinitions.find(tool => tool.kind === 'rail');
    expect(rail).toMatchObject({ label: 'Rail', shortcut: 'T', icon: 'rail' });
    expect(rail?.description).toContain('unlocks');
  });

  it('exposes distinct police, fire, and clinic service facilities', () => {
    expect(toolDefinitions.filter(tool => ['police', 'fire', 'clinic'].includes(tool.kind)).map(tool => tool.kind)).toEqual(['police', 'fire', 'clinic']);
  });

  it('exposes distinct coastal pump and four-storey tower water facilities', () => {
    expect(toolDefinitions.find(tool => tool.kind === 'water-pump')).toMatchObject({ label: 'Pump', shortcut: 'K', icon: 'water-pump' });
    expect(toolDefinitions.find(tool => tool.kind === 'water-tower')).toMatchObject({ label: 'Tower', shortcut: 'Y', icon: 'water-tower' });
  });

  it('exposes a non-destructive Scope building inspection tool', () => {
    expect(toolDefinitions[0]).toMatchObject({ kind: 'select', label: 'Scope', shortcut: 'Q', icon: 'scope' });
    expect(toolDefinitions[0].description).toContain('Building Information');
  });

  it('preserves all commands while organizing them into labeled civic groups', () => {
    expect(toolDefinitions).toHaveLength(22);
    expect(toolGroups).toEqual(['Site & terrain', 'Networks & zones', 'Civic systems']);
    expect(new Set(toolDefinitions.map(tool => tool.group))).toEqual(new Set(toolGroups));
    expect(toolDefinitions.every(tool => tool.description.length >= 20)).toBe(true);
    expect(new Set(toolDefinitions.map(tool => tool.kind)).size).toBe(toolDefinitions.length);
  });
});
