import type { ToolKind } from '../core/contracts';

export interface ShortcutCallbacks {
  onTool: (tool: ToolKind) => void;
  onToggleRunning?: () => void;
  onSpeed?: (speed: 1 | 2 | 3) => void;
}

const KEY_TO_TOOL: Readonly<Record<string, ToolKind>> = {
  r: 'road', t: 'rail', b: 'bulldoze-up', l: 'bulldoze-level', p: 'power', w: 'water', z: 'residential', c: 'commercial', i: 'industrial',
};

export const installKeyboardShortcuts = (callbacks: ShortcutCallbacks, target: Window = window): (() => void) => {
  const onKeyDown = (event: KeyboardEvent) => {
    const targetElement = event.target as HTMLElement | null;
    if (targetElement?.matches('input, textarea, select, [contenteditable="true"]')) return;
    if (event.key === 'Escape') { event.preventDefault(); callbacks.onTool('select'); return; }
    if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); callbacks.onTool('delete'); return; }
    const key = event.key.toLowerCase();
    const tool = KEY_TO_TOOL[key];
    if (tool) { event.preventDefault(); callbacks.onTool(tool); return; }
    if (key === ' ') { event.preventDefault(); callbacks.onToggleRunning?.(); return; }
    if (key === '1' || key === '2' || key === '3') callbacks.onSpeed?.(Number(key) as 1 | 2 | 3);
  };
  target.addEventListener('keydown', onKeyDown);
  return () => target.removeEventListener('keydown', onKeyDown);
};
