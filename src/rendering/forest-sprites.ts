export interface ForestTreeLayout {
  dx: number;
  dy: number;
  crownScale: number;
  highlighted: boolean;
}

export const FOREST_SPRITE_WIDTH = 72;
export const FOREST_SPRITE_HEIGHT = 56;
const BASE_X = FOREST_SPRITE_WIDTH / 2;
const BASE_Y = FOREST_SPRITE_HEIGHT - 4;

export const forestClusterLayout = (rawVariant: number): readonly ForestTreeLayout[] => {
  const variant = Math.max(0, Math.min(3, Math.trunc(rawVariant)));
  const treeCount = 2 + variant;
  return Array.from({ length: treeCount }, (_, tree) => ({
    dx: (tree - (treeCount - 1) / 2) * (4.5 + variant * .7) + ((tree + variant) % 2 ? 2 : -2),
    dy: (tree * 3 + variant) % 7 - 4,
    crownScale: .78 + ((tree + variant) % 3) * .13,
    highlighted: tree === 1,
  }));
};

const spriteCache = new Map<number, HTMLCanvasElement>();

export const getForestClusterSprite = (rawVariant: number): HTMLCanvasElement | null => {
  if (typeof document === 'undefined') return null;
  const variant = Math.max(0, Math.min(3, Math.trunc(rawVariant)));
  const cached = spriteCache.get(variant);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = FOREST_SPRITE_WIDTH;
  canvas.height = FOREST_SPRITE_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;

  for (const tree of forestClusterLayout(variant)) {
    const x = BASE_X + tree.dx;
    const trunkY = BASE_Y + tree.dy - 2;
    ctx.fillStyle = '#18242b';
    ctx.fillRect(Math.round(x - 1), Math.round(trunkY - 8), 2, 10);
    ctx.fillStyle = tree.highlighted ? '#14353c' : '#1a4143';
    for (const [ox, oy, radius] of [[0, -13, 6], [-4, -9, 5], [4, -9, 5]] as const) {
      ctx.beginPath();
      ctx.arc(x + ox * tree.crownScale, trunkY + oy * tree.crownScale, radius * tree.crownScale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#37615b';
    ctx.beginPath();
    ctx.arc(x - 2, trunkY - 14, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  spriteCache.set(variant, canvas);
  return canvas;
};
