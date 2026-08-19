import { describe, expect, it } from 'vitest';
import { keyboardSelectionPoints, moveKeyboardCursor } from '../src/editor/keyboard-cursor';

describe('keyboard map construction cursor', () => {
  it('moves cardinally and remains inside world bounds', () => {
    expect(moveKeyboardCursor({ x: 0, y: 0 }, 'ArrowLeft', 8, 6)).toEqual({ x: 0, y: 0 });
    expect(moveKeyboardCursor({ x: 0, y: 0 }, 'ArrowUp', 8, 6)).toEqual({ x: 0, y: 0 });
    expect(moveKeyboardCursor({ x: 0, y: 0 }, 'ArrowRight', 8, 6)).toEqual({ x: 1, y: 0 });
    expect(moveKeyboardCursor({ x: 7, y: 5 }, 'ArrowDown', 8, 6)).toEqual({ x: 7, y: 5 });
  });

  it('builds cardinal routes and rectangular zone selections from an anchor', () => {
    expect(keyboardSelectionPoints('road', { x: 2, y: 2 }, { x: 4, y: 3 })).toEqual([
      { x: 2, y: 2 }, { x: 3, y: 2 }, { x: 4, y: 2 }, { x: 4, y: 3 },
    ]);
    expect(keyboardSelectionPoints('residential', { x: 2, y: 2 }, { x: 3, y: 3 })).toEqual([
      { x: 2, y: 2 }, { x: 3, y: 2 }, { x: 2, y: 3 }, { x: 3, y: 3 },
    ]);
    expect(keyboardSelectionPoints('fire', { x: 2, y: 2 }, { x: 4, y: 3 })).toEqual([{ x: 4, y: 3 }]);
  });
});
