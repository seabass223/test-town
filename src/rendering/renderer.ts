import type { BridgeKind, EntityState, GridPoint, ToolKind, WorldState, ZoneKind } from '../core/contracts';
import { indexOf, inBounds } from '../core/contracts';
import type { IsoCamera } from '../world/coordinates';
import { getBuildingDefinition } from '../entities/definitions';
import { isWaterTerrain, PALETTE, surfaceColor, surfaceStroke } from './palette';
import { drawDiamond, drawPixelLine, surfaceCorners, surfaceCornersAtElevation, surfaceElevation, surfaceFaceDirection, tileCenter } from './primitives';
import { railNeighborMask, roadNeighborMask } from '../world/generator';
import { getRoadAtlasImage, roadAtlasCell } from './road-topology';
import { buildingVolume } from './building-geometry';
import { rotorAnglesForFrame, windRotorFrame } from './renewable-animation';
import { analyzePowerNetwork, isTilePowered, unpoweredZoneGroups, type PowerNetworkAnalysis } from '../simulation/power-network';
import { detailVariant, motionPhase } from './visual-variants';
import { getTerrainAtlasImage, terrainAtlasCell } from './terrain-textures';
import { FOREST_SPRITE_HEIGHT, FOREST_SPRITE_WIDTH, getForestClusterSprite } from './forest-sprites';
import { NIGHT_PALETTE, buildingNightProfile, emissiveWindow, miniatureFocus } from './night-visuals';
import type { FacadeEmissiveCell } from '../assets/facade-emissive-atlas';
import { facadeEmissiveCellRect, getFacadeEmissiveAtlasImage } from './facade-emissive-textures';
import { railMovementPhase } from './rail-visuals';
import { railSurfaceGeometry } from './rail-geometry';
import { analyzeWaterNetwork, orientWaterFlowEdge } from '../simulation/water-network';
import { emergencyBuildingMarkers, type DispatchableEmergency } from '../simulation/building-inspection';
import { bridgeDeckElevation, bridgeSpanGeometry, bridgeVisualSpec } from './bridge-visuals';
import { emergencyBuildingGeometry } from './emergency-visuals';

export interface RenderOptions {
  hover?: GridPoint | null;
  selected?: GridPoint | null;
  previewTile?: GridPoint | null;
  previewTool?: ToolKind | null;
  showGrid?: boolean;
  showZones?: boolean;
  showWater?: boolean;
  zoneFocus?: ZoneKind | null;
  marquee?: readonly { point: GridPoint; valid: boolean; color?: string }[];
}


// tileW/tileH are the half-extents used by the isometric projection. A full
// diamond is therefore twice those values; this makes shared edges coincide.
const size = (camera: IsoCamera) => ({ width: camera.tileW * camera.zoom * 2, height: camera.tileH * camera.zoom * 2 });

const orderCache = new Map<string, GridPoint[]>();
const painterOrder = (width: number, height: number) => {
  const key = `${width}x${height}`; const existing = orderCache.get(key); if (existing) return existing;
  const points: GridPoint[] = [];
  for (let diagonal = 0; diagonal < width + height - 1; diagonal++) {
    const yStart = Math.max(0, diagonal - width + 1); const yEnd = Math.min(height - 1, diagonal);
    for (let y = yStart; y <= yEnd; y++) points.push({ x: diagonal - y, y });
  }
  orderCache.set(key, points); return points;
};

const isVisible = (ctx: CanvasRenderingContext2D, point: GridPoint, camera: IsoCamera) => {
  const center = tileCenter(point, camera); const s = size(camera); const width = ctx.canvas.clientWidth || ctx.canvas.width; const height = ctx.canvas.clientHeight || ctx.canvas.height;
  return center.x + s.width / 2 >= 0 && center.x - s.width / 2 <= width && center.y + s.height / 2 >= 0 && center.y - s.height / 2 <= height;
};

const drawSlopeSurface = (ctx: CanvasRenderingContext2D, world: WorldState, point: GridPoint, width: number, height: number, base: string, camera: IsoCamera) => {
  const corners = surfaceCorners(point, camera, world, width, height);
  ctx.beginPath(); ctx.moveTo(corners.top.x, corners.top.y); ctx.lineTo(corners.right.x, corners.right.y); ctx.lineTo(corners.bottom.x, corners.bottom.y); ctx.lineTo(corners.left.x, corners.left.y); ctx.closePath();
  ctx.fillStyle = base; ctx.fill();
  const tile = world.tiles[indexOf(point, world.width)];
  const stroke = surfaceStroke(tile.terrain, tile.slope);
  if (stroke && tile.slope && tile.slope !== 'none') {
    ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(1, camera.zoom); ctx.stroke();
  }
};

const drawCliffFaces = (_ctx: CanvasRenderingContext2D, _world: WorldState, _point: GridPoint, _camera: IsoCamera) => {
  // Adjacent terrain is constrained to one elevation step. Those transitions
  // are rendered by slope sprites; the old wall pass created detached seams.
};

const drawTerrain = (ctx: CanvasRenderingContext2D, world: WorldState, point: GridPoint, camera: IsoCamera, showGrid: boolean) => {
  const tile = world.tiles[indexOf(point, world.width)];
  const center = tileCenter(point, camera, surfaceElevation(world, point));
  const tileSize = size(camera);
  drawSlopeSurface(ctx, world, point, tileSize.width, tileSize.height, surfaceColor(tile.terrain, surfaceFaceDirection(world, point)), camera);
  const stroke = surfaceStroke(tile.terrain, tile.slope);
  if (showGrid && stroke) { const corners = surfaceCorners(point, camera, world, tileSize.width, tileSize.height); ctx.beginPath(); ctx.moveTo(corners.top.x, corners.top.y); ctx.lineTo(corners.right.x, corners.right.y); ctx.lineTo(corners.bottom.x, corners.bottom.y); ctx.lineTo(corners.left.x, corners.left.y); ctx.closePath(); ctx.strokeStyle = stroke; ctx.stroke(); }
  drawCliffFaces(ctx, world, point, camera);
  const corners = surfaceCorners(point, camera, world, tileSize.width, tileSize.height);
  const materialTint: Partial<Record<typeof tile.terrain, string>> = {
    grass: '#17394a', forest: '#102f36', hill: '#29394a', mountain: '#34414d', beach: '#615044',
  };
  const tint = materialTint[tile.terrain];
  if (tint) {
    ctx.save(); ctx.globalAlpha = tile.terrain === 'forest' ? .72 : tile.terrain === 'mountain' ? .66 : tile.terrain === 'beach' ? .56 : .64;
    polygon(ctx, [corners.top, corners.right, corners.bottom, corners.left], tint);
    ctx.restore();
  }
  const terrainAtlas = getTerrainAtlasImage();
  if (terrainAtlas) {
    const cell = terrainAtlasCell(tile.terrain);
    ctx.save(); ctx.globalAlpha = .26;
    drawAtlasTriangle(ctx, terrainAtlas, cell, [[0, 0], [64, 0], [64, 64]], [corners.top, corners.right, corners.bottom]);
    drawAtlasTriangle(ctx, terrainAtlas, cell, [[0, 0], [64, 64], [0, 64]], [corners.top, corners.bottom, corners.left]);
    ctx.restore();
  }
  if (tile.terrain === 'ocean' || tile.terrain === 'lake' || tile.terrain === 'river') {
    const phase = motionPhase(world.tick + detailVariant(world.seed, point, 2, 4), 4);
    ctx.save(); ctx.globalAlpha = tile.terrain === 'ocean' ? .13 : .1;
    for (const offset of [0.46]) {
      const t = Math.min(.84, offset + phase * .025);
      drawPixelLine(ctx, [mixPoint(corners.left, corners.bottom, t), mixPoint(corners.top, corners.right, t)], tile.terrain === 'river' ? '#b7d9cf' : '#c6e8dc', Math.max(1, camera.zoom));
    }
    ctx.restore();
    const shoreEdges: readonly [GridPoint, { x: number; y: number }[]][] = [
      [{ x: point.x, y: point.y - 1 }, [corners.top, corners.right]],
      [{ x: point.x + 1, y: point.y }, [corners.right, corners.bottom]],
      [{ x: point.x, y: point.y + 1 }, [corners.bottom, corners.left]],
      [{ x: point.x - 1, y: point.y }, [corners.left, corners.top]],
    ];
    for (const [neighbor, edge] of shoreEdges) if (inBounds(neighbor, world.width, world.height) && !isWaterTerrain(world.tiles[indexOf(neighbor, world.width)].terrain)) {
      ctx.save(); ctx.globalAlpha = .58; drawPixelLine(ctx, edge, '#d8e5c2', Math.max(1, camera.zoom * 1.35)); ctx.restore();
    }
  }
  if (tile.terrain === 'beach' && detailVariant(world.seed, point, 4, 3) === 0) {
    ctx.save(); ctx.globalAlpha = .28; drawPixelLine(ctx, [mixPoint(corners.left, corners.bottom, .2), mixPoint(corners.top, corners.right, .2)], '#fff0bd', Math.max(1, camera.zoom)); ctx.restore();
  }
  if (tile.terrain === 'forest') {
    const variant = detailVariant(world.seed, point, 9, 4);
    const sprite = getForestClusterSprite(variant);
    if (sprite) ctx.drawImage(sprite, center.x - FOREST_SPRITE_WIDTH * camera.zoom / 2, center.y - (FOREST_SPRITE_HEIGHT - 4) * camera.zoom, FOREST_SPRITE_WIDTH * camera.zoom, FOREST_SPRITE_HEIGHT * camera.zoom);
    else {
      ctx.fillStyle = '#18242b'; ctx.fillRect(center.x - camera.zoom, center.y - 12 * camera.zoom, 2 * camera.zoom, 12 * camera.zoom);
      polygon(ctx, [{ x: center.x, y: center.y - 27 * camera.zoom }, { x: center.x - 10 * camera.zoom, y: center.y - 8 * camera.zoom }, { x: center.x + 10 * camera.zoom, y: center.y - 8 * camera.zoom }], '#1a4143');
    }
  }
};

const drawAtlasTriangle = (ctx: CanvasRenderingContext2D, image: HTMLImageElement, cell: number, source: readonly [number, number][], destination: readonly GridPoint[]) => {
  const [s0, s1, s2] = source; const [d0, d1, d2] = destination; const atlasSize = 64;
  const denominator = s0[0] * (s1[1] - s2[1]) + s1[0] * (s2[1] - s0[1]) + s2[0] * (s0[1] - s1[1]);
  const coefficient = (v0: number, v1: number, v2: number) => ({
    a: (v0 * (s1[1] - s2[1]) + v1 * (s2[1] - s0[1]) + v2 * (s0[1] - s1[1])) / denominator,
    c: (v0 * (s2[0] - s1[0]) + v1 * (s0[0] - s2[0]) + v2 * (s1[0] - s0[0])) / denominator,
    e: (v0 * (s1[0] * s2[1] - s2[0] * s1[1]) + v1 * (s2[0] * s0[1] - s0[0] * s2[1]) + v2 * (s0[0] * s1[1] - s1[0] * s0[1])) / denominator,
  });
  const x = coefficient(d0.x, d1.x, d2.x); const y = coefficient(d0.y, d1.y, d2.y);
  ctx.save(); ctx.beginPath(); ctx.moveTo(d0.x, d0.y); ctx.lineTo(d1.x, d1.y); ctx.lineTo(d2.x, d2.y); ctx.closePath(); ctx.clip();
  ctx.transform(x.a, y.a, x.c, y.c, x.e, y.e); ctx.drawImage(image, cell * atlasSize, 0, atlasSize, atlasSize, 0, 0, atlasSize, atlasSize); ctx.restore();
};

const drawAtlasTriangleRect = (ctx: CanvasRenderingContext2D, image: HTMLImageElement, cell: FacadeEmissiveCell, source: readonly [number, number][], destination: readonly GridPoint[]) => {
  const [s0, s1, s2] = source; const [d0, d1, d2] = destination;
  const denominator = s0[0] * (s1[1] - s2[1]) + s1[0] * (s2[1] - s0[1]) + s2[0] * (s0[1] - s1[1]);
  const coefficient = (v0: number, v1: number, v2: number) => ({
    a: (v0 * (s1[1] - s2[1]) + v1 * (s2[1] - s0[1]) + v2 * (s0[1] - s1[1])) / denominator,
    c: (v0 * (s2[0] - s1[0]) + v1 * (s0[0] - s2[0]) + v2 * (s1[0] - s0[0])) / denominator,
    e: (v0 * (s1[0] * s2[1] - s2[0] * s1[1]) + v1 * (s2[0] * s0[1] - s0[0] * s2[1]) + v2 * (s0[0] * s1[1] - s1[0] * s0[1])) / denominator,
  });
  const x = coefficient(d0.x, d1.x, d2.x); const y = coefficient(d0.y, d1.y, d2.y);
  const rect = facadeEmissiveCellRect(cell);
  ctx.save(); ctx.beginPath(); ctx.moveTo(d0.x, d0.y); ctx.lineTo(d1.x, d1.y); ctx.lineTo(d2.x, d2.y); ctx.closePath(); ctx.clip();
  ctx.transform(x.a, y.a, x.c, y.c, x.e, y.e); ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height, 0, 0, 64, 64); ctx.restore();
};

/** Warp one semantic atlas cell onto a world-facing facade or roof quad. */
const drawAtlasQuad = (ctx: CanvasRenderingContext2D, image: HTMLImageElement, cell: FacadeEmissiveCell, quad: readonly [GridPoint, GridPoint, GridPoint, GridPoint]) => {
  drawAtlasTriangleRect(ctx, image, cell, [[0, 0], [64, 0], [64, 64]], [quad[0], quad[1], quad[2]]);
  drawAtlasTriangleRect(ctx, image, cell, [[0, 0], [64, 64], [0, 64]], [quad[0], quad[2], quad[3]]);
};

const drawBridge = (ctx: CanvasRenderingContext2D, world: WorldState, point: GridPoint, camera: IsoCamera, kind: BridgeKind, mask: number) => {
  const spec = bridgeVisualSpec(kind); const tileSize = size(camera);
  const deckElevation = bridgeDeckElevation(world, point);
  const surface = surfaceCornersAtElevation(point, camera, tileSize.width, tileSize.height, deckElevation);
  const lift = (kind === 'suspension' ? 20 : 9) * camera.zoom;
  const corners = {
    top: { x: surface.top.x, y: surface.top.y - lift }, right: { x: surface.right.x, y: surface.right.y - lift },
    bottom: { x: surface.bottom.x, y: surface.bottom.y - lift }, left: { x: surface.left.x, y: surface.left.y - lift },
  };
  const center = { x: (corners.top.x + corners.bottom.x) / 2, y: (corners.left.y + corners.right.y) / 2 };
  const surfaceCenter = tileCenter(point, camera, surfaceElevation(world, point));
  if (kind === 'suspension') {
    polygon(ctx, [surface.top, surface.right, surface.bottom, surface.left], 'rgba(39,103,128,.68)', '#4d98ad');
    drawPixelLine(ctx, [mixPoint(surface.left, surfaceCenter, .4), mixPoint(surfaceCenter, surface.right, .4)], 'rgba(139,216,225,.72)', Math.max(1.5, 1.5 * camera.zoom));
    const shadowEnds = (Boolean(mask & (1 | 4)) && !(mask & (2 | 8)))
      ? [{ x: surfaceCenter.x, y: surface.top.y }, { x: surfaceCenter.x, y: surface.bottom.y }]
      : [{ x: surface.left.x, y: surfaceCenter.y }, { x: surface.right.x, y: surfaceCenter.y }];
    drawPixelLine(ctx, shadowEnds, 'rgba(4,15,22,.72)', Math.max(16, 16 * camera.zoom));
  }
  const sideDrop = (kind === 'suspension' ? 10 : 5) * camera.zoom;
  polygon(ctx, [corners.left, corners.bottom, corners.right,
    { x: corners.right.x, y: corners.right.y + sideDrop },
    { x: corners.bottom.x, y: corners.bottom.y + sideDrop },
    { x: corners.left.x, y: corners.left.y + sideDrop }], kind === 'suspension' ? '#722e2b' : '#58676b', '#17242a');
  polygon(ctx, [corners.top, corners.right, corners.bottom, corners.left], spec.deck, spec.edge);
  const northSouth = Boolean(mask & (1 | 4)) && !(mask & (2 | 8));
  const ends = northSouth ? [corners.top, corners.bottom] : [corners.left, corners.right];
  drawPixelLine(ctx, ends, '#202b31', Math.max(12, 12 * camera.zoom));
  drawPixelLine(ctx, ends, kind === 'suspension' ? '#f0ba6e' : '#d3d6cb', Math.max(3, 3 * camera.zoom));
  if (spec.pillars) {
    for (const base of [mixPoint(center, corners.left, .46), mixPoint(center, corners.right, .46)]) {
      drawPixelLine(ctx, [base, { x: base.x, y: base.y + 19 * camera.zoom }], '#273b43', Math.max(7, 7 * camera.zoom));
      drawPixelLine(ctx, [base, { x: base.x, y: base.y + 19 * camera.zoom }], '#87999b', Math.max(4, 4 * camera.zoom));
    }
    drawPixelLine(ctx, [corners.left, corners.bottom, corners.right], spec.edge, Math.max(3, 3 * camera.zoom));
  } else if (spec.tower && spec.cable) {
    const span = bridgeSpanGeometry(world, point);
    if (!span) return;
    const component = span.component;
    const lastPainterTile = component.reduce((best, candidate) => indexOf(candidate, world.width) > indexOf(best, world.width) ? candidate : best, component[0]);
    if (point.x !== lastPainterTile.x || point.y !== lastPainterTile.y) return;
    const alongX = span.axis === 'x';
    const liftedCorners = (tile: GridPoint) => {
      const raw = surfaceCornersAtElevation(tile, camera, tileSize.width, tileSize.height, deckElevation);
      return { top: { x: raw.top.x, y: raw.top.y - lift }, right: { x: raw.right.x, y: raw.right.y - lift }, bottom: { x: raw.bottom.x, y: raw.bottom.y - lift }, left: { x: raw.left.x, y: raw.left.y - lift } };
    };
    const first = liftedCorners(component[0]);
    const last = liftedCorners(component[component.length - 1]);
    const firstCenter = alongX ? mixPoint(first.left, first.right, .5) : mixPoint(first.top, first.bottom, .5);
    const lastCenter = alongX ? mixPoint(last.left, last.right, .5) : mixPoint(last.top, last.bottom, .5);
    const firstSides = alongX ? [mixPoint(firstCenter, first.top, .82), mixPoint(firstCenter, first.bottom, .82)] : [mixPoint(firstCenter, first.left, .82), mixPoint(firstCenter, first.right, .82)];
    const lastSides = alongX ? [mixPoint(lastCenter, last.top, .82), mixPoint(lastCenter, last.bottom, .82)] : [mixPoint(lastCenter, last.left, .82), mixPoint(lastCenter, last.right, .82)];
    const outerStart = alongX ? first.left : first.top;
    const outerEnd = alongX ? last.right : last.bottom;
    const anchorPoints = span.approaches.map((approach, index) => {
      if (!approach) return index === 0 ? outerStart : outerEnd;
      const landCenter = tileCenter(approach, camera, surfaceElevation(world, approach));
      const raised = { x: landCenter.x, y: landCenter.y - lift };
      const halfWidth = 8 * camera.zoom; const halfHeight = 5 * camera.zoom;
      polygon(ctx, [
        { x: raised.x, y: raised.y - halfHeight }, { x: raised.x + halfWidth, y: raised.y },
        { x: raised.x, y: raised.y + halfHeight }, { x: raised.x - halfWidth, y: raised.y },
      ], '#d4b17a', '#251d1b');
      drawPixelLine(ctx, [{ x: raised.x, y: raised.y + halfHeight }, landCenter], '#243239', Math.max(10, 10 * camera.zoom));
      drawPixelLine(ctx, [{ x: raised.x, y: raised.y + halfHeight }, landCenter], '#8d7860', Math.max(5, 5 * camera.zoom));
      return raised;
    }) as [GridPoint, GridPoint];
    drawPixelLine(ctx, anchorPoints, '#111a20', Math.max(14, 14 * camera.zoom));
    drawPixelLine(ctx, anchorPoints, '#f5c57b', Math.max(3, 3 * camera.zoom));
    const towerHeight = 48 * camera.zoom;
    const firstTops = firstSides.map(base => ({ x: base.x, y: base.y - towerHeight }));
    const lastTops = lastSides.map(base => ({ x: base.x, y: base.y - towerHeight }));
    for (let side = 0; side < 2; side++) {
      const cableStart = firstTops[side]; const cableEnd = lastTops[side];
      const control = { x: (firstSides[side].x + lastSides[side].x) / 2, y: (firstSides[side].y + lastSides[side].y) / 2 - 5 * camera.zoom };
      ctx.save(); ctx.strokeStyle = '#fff0c5'; ctx.lineWidth = Math.max(2.25, 2.25 * camera.zoom);
      ctx.beginPath(); ctx.moveTo(cableStart.x, cableStart.y); ctx.quadraticCurveTo(control.x, control.y, cableEnd.x, cableEnd.y); ctx.stroke(); ctx.restore();
      for (const t of [.1, .2, .3, .4, .5, .6, .7, .8, .9]) {
        const inverse = 1 - t;
        const cablePoint = { x: inverse * inverse * cableStart.x + 2 * inverse * t * control.x + t * t * cableEnd.x, y: inverse * inverse * cableStart.y + 2 * inverse * t * control.y + t * t * cableEnd.y };
        const deckPoint = mixPoint(firstSides[side], lastSides[side], t);
        drawPixelLine(ctx, [cablePoint, deckPoint], '#ffe6b3', Math.max(1.5, 1.5 * camera.zoom));
      }
    }
    for (const [bases, tops] of [[firstSides, firstTops], [lastSides, lastTops]] as const) {
      for (let post = 0; post < 2; post++) drawPixelLine(ctx, [bases[post], tops[post]], spec.tower, Math.max(8, 8 * camera.zoom));
      drawPixelLine(ctx, tops, '#ff8059', Math.max(7, 7 * camera.zoom));
      drawPixelLine(ctx, tops.map((top, index) => mixPoint(bases[index], top, .64)), '#ff8059', Math.max(5, 5 * camera.zoom));
    }
    for (const top of firstTops) drawPixelLine(ctx, [top, anchorPoints[0]], '#fff0c5', Math.max(2, 2 * camera.zoom));
    for (const top of lastTops) drawPixelLine(ctx, [top, anchorPoints[1]], '#fff0c5', Math.max(2, 2 * camera.zoom));
  }
};

const drawRoad = (ctx: CanvasRenderingContext2D, world: WorldState, point: GridPoint, camera: IsoCamera, mask = roadNeighborMask(world, point)) => {
  const tile = world.tiles[indexOf(point, world.width)];
  if (tile.bridge) { drawBridge(ctx, world, point, camera, tile.bridge, mask); return; }
  const image = getRoadAtlasImage(); const tileSize = size(camera); const corners = surfaceCorners(point, camera, world, tileSize.width, tileSize.height);
  if (!image) { const center = tileCenter(point, camera, surfaceElevation(world, point)); drawDiamond(ctx, center, tileSize.width * .72, tileSize.height * .48, PALETTE.road); return; }
  const cell = roadAtlasCell(mask);
  ctx.save(); ctx.globalAlpha = .82;
  drawAtlasTriangle(ctx, image, cell, [[0, 0], [64, 0], [64, 64]], [corners.top, corners.right, corners.bottom]);
  drawAtlasTriangle(ctx, image, cell, [[0, 0], [64, 64], [0, 64]], [corners.top, corners.bottom, corners.left]);
  ctx.restore();
  ctx.save(); ctx.globalAlpha = .18; polygon(ctx, [corners.top, corners.right, corners.bottom, corners.left], NIGHT_PALETTE.road); ctx.restore();
  const center = tileCenter(point, camera, surfaceElevation(world, point));
  if (mask === 15) {
    const roadEnds: readonly [number, GridPoint][] = [[1, corners.top], [2, corners.right], [4, corners.bottom], [8, corners.left]];
    ctx.save(); ctx.globalAlpha = .58;
    for (const [bit, end] of roadEnds) if (mask & bit) drawPixelLine(ctx, [center, mixPoint(center, end, .92)], '#d6b46a', Math.max(1, camera.zoom));
    drawLightPool(ctx, center, 15 * camera.zoom, NIGHT_PALETTE.warm, .12);
    ctx.restore();
  }
};

/** Surface track meets exact projected corners. Road crossings lift onto a
 * compact deck while retaining the existing tile painter order. */
const drawRail = (ctx: CanvasRenderingContext2D, world: WorldState, point: GridPoint, camera: IsoCamera, mask = railNeighborMask(world, point)) => {
  const tile = world.tiles[indexOf(point, world.width)];
  const tileSize = size(camera);
  const corners = surfaceCorners(point, camera, world, tileSize.width, tileSize.height);
  const surfaceCenter = tileCenter(point, camera, surfaceElevation(world, point));
  const lift = 18 * camera.zoom;
  const center = { x: surfaceCenter.x, y: surfaceCenter.y - lift };
  const elevatedCorners = {
    top: { x: corners.top.x, y: corners.top.y - lift }, right: { x: corners.right.x, y: corners.right.y - lift },
    bottom: { x: corners.bottom.x, y: corners.bottom.y - lift }, left: { x: corners.left.x, y: corners.left.y - lift },
  };
  const trackGeometry = railSurfaceGeometry(elevatedCorners, mask);
  const activeEnds: [number, GridPoint][] = trackGeometry.map(arm => [arm.bit, arm.end]);

  const bed = [elevatedCorners.top, elevatedCorners.right, elevatedCorners.bottom, elevatedCorners.left].map(corner => mixPoint(center, corner, .88));
  for (const arm of trackGeometry) {
    ctx.save(); ctx.globalAlpha = .5; polygon(ctx, arm.deck.map(vertex => ({ x: vertex.x + 4 * camera.zoom, y: vertex.y + 11 * camera.zoom })), '#01050a'); ctx.restore();
    polygon(ctx, arm.deck, tile.road ? '#587582' : '#29495b', '#0a1b25');
    for (const sleeper of arm.sleepers) polygon(ctx, sleeper, '#d39958');
    for (const rail of arm.rails) polygon(ctx, rail, '#f4eee0');
    for (const edge of arm.edges) polygon(ctx, edge, '#31c8d4');
  }

  if (tile.road || detailVariant(world.seed, point, 733, 3) === 0) {
    const leftPier = mixPoint(bed[3], center, .22); const rightPier = mixPoint(bed[1], center, .22);
    drawPixelLine(ctx, [leftPier, { x: leftPier.x, y: corners.left.y + 11 * camera.zoom }], '#526e78', Math.max(4, 4 * camera.zoom));
    drawPixelLine(ctx, [rightPier, { x: rightPier.x, y: corners.right.y + 11 * camera.zoom }], '#718b91', Math.max(4, 4 * camera.zoom));
    drawPixelLine(ctx, [bed[3], bed[2], bed[1]], '#071621', Math.max(4, 4 * camera.zoom));
    drawPixelLine(ctx, [center, { x: surfaceCenter.x, y: surfaceCenter.y + 8 * camera.zoom }], '#6e8990', Math.max(6, 6 * camera.zoom));
    drawPixelLine(ctx, [{ x: surfaceCenter.x - 7 * camera.zoom, y: surfaceCenter.y + 8 * camera.zoom }, { x: surfaceCenter.x + 7 * camera.zoom, y: surfaceCenter.y + 8 * camera.zoom }], '#344d58', Math.max(4, 4 * camera.zoom));
  }

  for (const [, end] of activeEnds) {
    drawPixelLine(ctx, [{ x: center.x, y: center.y - 17 * camera.zoom }, { x: end.x, y: end.y - 17 * camera.zoom }], '#74dbe0', Math.max(1.5, 1.8 * camera.zoom));
  }

  if (detailVariant(world.seed, point, 739, 2) === 0) {
    const poleBase = mixPoint(center, elevatedCorners.left, .45); const poleTop = { x: poleBase.x, y: poleBase.y - 17 * camera.zoom };
    drawPixelLine(ctx, [poleBase, poleTop], '#8ba4a6', Math.max(2, 2 * camera.zoom));
    drawPixelLine(ctx, [{ x: poleTop.x - 7 * camera.zoom, y: poleTop.y }, { x: poleTop.x + 7 * camera.zoom, y: poleTop.y }], '#8ba4a6', Math.max(2, 2 * camera.zoom));
    ctx.fillStyle = NIGHT_PALETTE.cyan; ctx.fillRect(poleTop.x - 2 * camera.zoom, poleTop.y - 2 * camera.zoom, 4 * camera.zoom, 4 * camera.zoom);
  }

  if (tile.railStation) {
    const platformLeft = mixPoint(elevatedCorners.left, center, .1); const platformRight = mixPoint(elevatedCorners.right, center, .1);
    for (const offset of [-6, 6]) {
      const a = { x: platformLeft.x, y: platformLeft.y + offset * camera.zoom }; const b = { x: platformRight.x, y: platformRight.y + offset * camera.zoom };
      drawPixelLine(ctx, [a, b], '#b9c6ba', Math.max(6, 6 * camera.zoom));
      drawPixelLine(ctx, [a, b], '#ffc35b', Math.max(2, 2 * camera.zoom));
    }
    drawLightPool(ctx, center, 30 * camera.zoom, NIGHT_PALETTE.cyan, .22);
    ctx.save(); ctx.shadowColor = NIGHT_PALETTE.warm; ctx.shadowBlur = 8 * camera.zoom;
    ctx.fillStyle = NIGHT_PALETTE.warmHot; ctx.fillRect(center.x - 5 * camera.zoom, center.y - 9 * camera.zoom, 10 * camera.zoom, 3 * camera.zoom); ctx.restore();
    const canopyY = center.y - 21 * camera.zoom;
    polygon(ctx, [{ x: center.x - 32 * camera.zoom, y: canopyY }, { x: center.x, y: canopyY - 10 * camera.zoom }, { x: center.x + 32 * camera.zoom, y: canopyY }, { x: center.x, y: canopyY + 10 * camera.zoom }], '#356b78', NIGHT_PALETTE.cyan);
    drawPixelLine(ctx, [{ x: center.x - 14 * camera.zoom, y: canopyY + 3 * camera.zoom }, { x: center.x - 14 * camera.zoom, y: center.y + 3 * camera.zoom }], '#80979a', Math.max(2, 2 * camera.zoom));
    drawPixelLine(ctx, [{ x: center.x + 14 * camera.zoom, y: canopyY + 3 * camera.zoom }, { x: center.x + 14 * camera.zoom, y: center.y + 3 * camera.zoom }], '#80979a', Math.max(2, 2 * camera.zoom));
    const stationOnBothSides = [point.x - 1, point.x + 1].every(x => inBounds({ x, y: point.y }, world.width, world.height) && world.tiles[indexOf({ x, y: point.y }, world.width)].railStation);
    if (stationOnBothSides) {
      ctx.save(); ctx.font = `800 ${Math.max(10, 12 * camera.zoom)}px ui-monospace, monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#06121b'; ctx.fillText('METRO', center.x, canopyY); ctx.restore();
    }
  }

  const straightAxis = (mask & 10) === 10 && (mask & 5) === 0 ? 'x' : (mask & 5) === 5 && (mask & 10) === 0 ? 'y' : null;
  const trainTile = straightAxis !== null && (((straightAxis === 'x' ? point.x : point.y) + Math.floor(world.tick / 2)) % 23 === 0);
  if (trainTile && activeEnds.length >= 2) {
    const from = activeEnds[0][1]; const to = activeEnds[activeEnds.length - 1][1];
    const train = mixPoint(from, to, railMovementPhase(world.tick + detailVariant(world.seed, point, 709, 11), 11));
    const glow = tile.railStation ? NIGHT_PALETTE.warmHot : NIGHT_PALETTE.cyan;
    const dx = to.x - from.x; const dy = to.y - from.y; const length = Math.hypot(dx, dy) || 1;
    const ux = dx / length; const uy = dy / length; const px = -uy; const py = ux;
    const carHalfLength = 13 * camera.zoom; const halfWidth = 7 * camera.zoom; const carSpacing = 29 * camera.zoom;
    drawLightPool(ctx, train, 46 * camera.zoom, glow, .34);
    for (const carIndex of [-1, 0, 1]) {
      const car = { x: train.x + ux * carIndex * carSpacing, y: train.y + uy * carIndex * carSpacing };
      polygon(ctx, [
        { x: car.x - ux * carHalfLength - px * halfWidth, y: car.y - uy * carHalfLength - py * halfWidth },
        { x: car.x + ux * carHalfLength - px * halfWidth, y: car.y + uy * carHalfLength - py * halfWidth },
        { x: car.x + ux * carHalfLength + px * halfWidth, y: car.y + uy * carHalfLength + py * halfWidth },
        { x: car.x - ux * carHalfLength + px * halfWidth, y: car.y - uy * carHalfLength + py * halfWidth },
      ], '#e27b32', '#07131d');
      drawPixelLine(ctx, [{ x: car.x - ux * 10 * camera.zoom, y: car.y - uy * 10 * camera.zoom }, { x: car.x + ux * 10 * camera.zoom, y: car.y + uy * 10 * camera.zoom }], '#f4dfad', Math.max(2, 2 * camera.zoom));
      for (const offset of [-7, 0, 7]) {
        const window = { x: car.x + ux * offset * camera.zoom, y: car.y + uy * offset * camera.zoom };
        drawPixelLine(ctx, [{ x: window.x - px * 2 * camera.zoom, y: window.y - py * 2 * camera.zoom }, { x: window.x + px * 2 * camera.zoom, y: window.y + py * 2 * camera.zoom }], NIGHT_PALETTE.cyan, Math.max(2, 2 * camera.zoom));
      }
    }
    const head = { x: train.x + ux * (carSpacing + carHalfLength), y: train.y + uy * (carSpacing + carHalfLength) };
    ctx.fillStyle = glow; ctx.fillRect(head.x - 3 * camera.zoom, head.y - 2 * camera.zoom, 6 * camera.zoom, 4 * camera.zoom);
  }
};

const drawSurfaceFill = (ctx: CanvasRenderingContext2D, world: WorldState, point: GridPoint, camera: IsoCamera, color: string, inset = .86) => {
  const tileSize = size(camera); const corners = surfaceCorners(point, camera, world, tileSize.width * inset, tileSize.height * inset);
  ctx.beginPath(); ctx.moveTo(corners.top.x, corners.top.y); ctx.lineTo(corners.right.x, corners.right.y); ctx.lineTo(corners.bottom.x, corners.bottom.y); ctx.lineTo(corners.left.x, corners.left.y); ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
};

const drawTileOverlays = (ctx: CanvasRenderingContext2D, world: WorldState, point: GridPoint, camera: IsoCamera, showZones: boolean, zoneFocus: ZoneKind | null) => {
  const tile = world.tiles[indexOf(point, world.width)];
  const center = tileCenter(point, camera, surfaceElevation(world, point));
  const tileSize = size(camera);
  if (showZones && tile.zone && (!zoneFocus || tile.zone === zoneFocus)) drawSurfaceFill(ctx, world, point, camera, `${PALETTE[tile.zone]}b8`);
  if (tile.road) {
    drawRoad(ctx, world, point, camera);
    const roadVariant = detailVariant(world.seed, point, 17, 5);
    if (roadVariant === 0) {
      const travel = (motionPhase(world.tick + point.x + point.y, 6) - 2.5) / 8;
      const car = { x: center.x + travel * tileSize.width, y: center.y + travel * tileSize.height * .25 };
      const trafficColor = detailVariant(world.seed, point, 18, 3) === 0 ? NIGHT_PALETTE.cyan : NIGHT_PALETTE.warmHot;
      drawLightPool(ctx, car, 8 * camera.zoom, trafficColor, .14);
      polygon(ctx, [{ x: car.x, y: car.y - 2 * camera.zoom }, { x: car.x + 4 * camera.zoom, y: car.y }, { x: car.x, y: car.y + 2 * camera.zoom }, { x: car.x - 4 * camera.zoom, y: car.y }], trafficColor, '#2d3435');
    }
    const serviced = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }].some(direction => {
      const neighbor = { x: point.x + direction.x, y: point.y + direction.y };
      return inBounds(neighbor, world.width, world.height) && Boolean(world.tiles[indexOf(neighbor, world.width)].zone || world.tiles[indexOf(neighbor, world.width)].entityId);
    });
    if (serviced && detailVariant(world.seed, point, 19, 3) === 0) {
      const lamp = { x: center.x - tileSize.width * .28, y: center.y - tileSize.height * .05 };
      drawLightPool(ctx, { x: lamp.x + 4 * camera.zoom, y: lamp.y + 2 * camera.zoom }, 17 * camera.zoom, NIGHT_PALETTE.warm, .12);
      drawPixelLine(ctx, [lamp, { x: lamp.x, y: lamp.y - 9 * camera.zoom }], '#3d4748', Math.max(1, camera.zoom * 1.5));
      ctx.save(); ctx.shadowColor = NIGHT_PALETTE.warm; ctx.shadowBlur = 6 * camera.zoom;
      ctx.fillStyle = NIGHT_PALETTE.warmHot; ctx.fillRect(lamp.x - 2 * camera.zoom, lamp.y - 11 * camera.zoom, 4 * camera.zoom, 3 * camera.zoom); ctx.restore();
    }
  }
  if (tile.rail) drawRail(ctx, world, point, camera);

  if (tile.power) {
    ctx.save();
    for (const direction of [{ x: 1, y: 0 }, { x: 0, y: 1 }]) {
      const neighbor = { x: point.x + direction.x, y: point.y + direction.y };
      if (!inBounds(neighbor, world.width, world.height) || !world.tiles[indexOf(neighbor, world.width)].power) continue;
      const neighborCenter = tileCenter(neighbor, camera, surfaceElevation(world, neighbor));
      drawPixelLine(ctx, [center, neighborCenter], '#503f25', Math.max(4, camera.zoom * 4));
      drawPixelLine(ctx, [center, neighborCenter], PALETTE.power, Math.max(2, camera.zoom * 2));
    }
    for (const direction of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
      const neighbor = { x: point.x + direction.x, y: point.y + direction.y };
      if (!inBounds(neighbor, world.width, world.height)) continue;
      const neighborTile = world.tiles[indexOf(neighbor, world.width)];
      if (neighborTile.power || (neighborTile.zone !== 'residential' && neighborTile.zone !== 'commercial')) continue;
      const neighborCenter = tileCenter(neighbor, camera, surfaceElevation(world, neighbor));
      drawPixelLine(ctx, [center, neighborCenter], '#503f25', Math.max(4, camera.zoom * 4));
      drawPixelLine(ctx, [center, neighborCenter], PALETTE.power, Math.max(2, camera.zoom * 2));
    }
    if (!tile.road) {
      ctx.fillStyle = PALETTE.power;
      ctx.fillRect(center.x - 3, center.y - tileSize.height * .28, 6, 5);
      drawPixelLine(ctx, [{ x: center.x, y: center.y - tileSize.height * .22 }, { x: center.x, y: center.y + tileSize.height * .12 }], '#f2d65c', Math.max(2, camera.zoom * 2));
    }
    ctx.restore();
  }
};

const polygon = (ctx: CanvasRenderingContext2D, points: readonly { x: number; y: number }[], fill: string, stroke?: string) => {
  ctx.beginPath(); ctx.moveTo(points[0].x, points[0].y); for (const point of points.slice(1)) ctx.lineTo(point.x, point.y); ctx.closePath();
  ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
};

const facePoint = (face: readonly { x: number; y: number }[], u: number, v: number) => {
  const bottom = { x: face[0].x + (face[1].x - face[0].x) * u, y: face[0].y + (face[1].y - face[0].y) * u };
  const top = { x: face[3].x + (face[2].x - face[3].x) * u, y: face[3].y + (face[2].y - face[3].y) * u };
  return { x: bottom.x + (top.x - bottom.x) * v, y: bottom.y + (top.y - bottom.y) * v };
};

const facadePanel = (ctx: CanvasRenderingContext2D, face: readonly { x: number; y: number }[], u0: number, u1: number, v0: number, v1: number, color: string) =>
  polygon(ctx, [facePoint(face, u0, v0), facePoint(face, u1, v0), facePoint(face, u1, v1), facePoint(face, u0, v1)], color);

const mixPoint = (a: { x: number; y: number }, b: { x: number; y: number }, amount: number) => ({ x: a.x + (b.x - a.x) * amount, y: a.y + (b.y - a.y) * amount });

const drawLightPool = (ctx: CanvasRenderingContext2D, center: GridPoint, radius: number, color: string, alpha: number) => {
  const gradient = ctx.createRadialGradient(center.x, center.y, 0, center.x, center.y, radius);
  gradient.addColorStop(0, color); gradient.addColorStop(.28, color); gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save(); ctx.globalAlpha = alpha; ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = gradient;
  ctx.beginPath(); ctx.ellipse(center.x, center.y, radius, radius * .38, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
};

const drawFacadeWindow = (ctx: CanvasRenderingContext2D, face: readonly GridPoint[], u: number, v: number, color: string, camera: IsoCamera, focused: boolean) => {
  const width = focused ? .16 : .13;
  ctx.save();
  if (color !== '#10202d') { ctx.shadowColor = color; ctx.shadowBlur = focused ? 5 * camera.zoom : 2 * camera.zoom; }
  facadePanel(ctx, face, u - width / 2, u + width / 2, v, v + .12, color);
  ctx.restore();
};

const footprintDiamond = (world: WorldState, point: GridPoint, width: number, height: number, camera: IsoCamera) => {
  const tileSize = size(camera);
  const top = surfaceCorners(point, camera, world, tileSize.width, tileSize.height).top;
  const right = surfaceCorners({ x: point.x + width - 1, y: point.y }, camera, world, tileSize.width, tileSize.height).right;
  const bottom = surfaceCorners({ x: point.x + width - 1, y: point.y + height - 1 }, camera, world, tileSize.width, tileSize.height).bottom;
  const left = surfaceCorners({ x: point.x, y: point.y + height - 1 }, camera, world, tileSize.width, tileSize.height).left;
  return { top, right, bottom, left };
};

const drawBuilding = (ctx: CanvasRenderingContext2D, entity: EntityState, world: WorldState, camera: IsoCamera, powerAnalysis: PowerNetworkAnalysis) => {
  const definition = getBuildingDefinition(entity.type); if (!definition) return;
  if (definition.visual.style === 'tree') {
    const center = tileCenter(entity.tile, camera, surfaceElevation(world, entity.tile));
    ctx.fillStyle = definition.visual.body; ctx.fillRect(center.x - 2 * camera.zoom, center.y - 5 * camera.zoom, 4 * camera.zoom, 8 * camera.zoom);
    ctx.fillStyle = definition.visual.roof; ctx.beginPath(); ctx.moveTo(center.x, center.y - 22 * camera.zoom); ctx.lineTo(center.x - 8 * camera.zoom, center.y - 4 * camera.zoom); ctx.lineTo(center.x + 8 * camera.zoom, center.y - 4 * camera.zoom); ctx.closePath(); ctx.fill(); return;
  }
  if (entity.type === 'water-tower') {
    const base = footprintDiamond(world, entity.tile, 1, 1, camera);
    const center = tileCenter(entity.tile, camera, surfaceElevation(world, entity.tile));
    const built = entity.progress >= 1;
    const tankY = center.y - 35 * camera.zoom * Math.max(.3, entity.progress);
    const tankWidth = 18 * camera.zoom; const tankHalfHeight = 8 * camera.zoom;
    const legColor = built ? '#b7c8c7' : '#b87842';
    const leftFoot = mixPoint(base.left, base.bottom, .4); const rightFoot = mixPoint(base.right, base.bottom, .4);
    const rearLeftFoot = mixPoint(base.top, base.left, .55); const rearRightFoot = mixPoint(base.top, base.right, .55);
    const leftTank = { x: center.x - 11 * camera.zoom, y: tankY + 11 * camera.zoom };
    const rightTank = { x: center.x + 11 * camera.zoom, y: tankY + 11 * camera.zoom };
    const rearLeftTank = { x: center.x - 8 * camera.zoom, y: tankY + 7 * camera.zoom };
    const rearRightTank = { x: center.x + 8 * camera.zoom, y: tankY + 7 * camera.zoom };
    for (const [foot, upper] of [[rearLeftFoot, rearLeftTank], [rearRightFoot, rearRightTank], [leftFoot, leftTank], [rightFoot, rightTank]] as const)
      drawPixelLine(ctx, [foot, upper], '#102129', Math.max(5, camera.zoom * 5));
    for (const [foot, upper] of [[rearLeftFoot, rearLeftTank], [rearRightFoot, rearRightTank], [leftFoot, leftTank], [rightFoot, rightTank]] as const)
      drawPixelLine(ctx, [foot, upper], legColor, Math.max(3, camera.zoom * 3));
    drawPixelLine(ctx, [mixPoint(leftFoot, leftTank, .3), mixPoint(rightFoot, rightTank, .68)], built ? '#84a2a5' : '#8d6647', Math.max(2, camera.zoom * 2));
    drawPixelLine(ctx, [mixPoint(rightFoot, rightTank, .3), mixPoint(leftFoot, leftTank, .68)], built ? '#84a2a5' : '#8d6647', Math.max(2, camera.zoom * 2));
    polygon(ctx, [{ x: center.x - 12 * camera.zoom, y: tankY + tankHalfHeight }, { x: center.x + 12 * camera.zoom, y: tankY + tankHalfHeight }, { x: center.x + 6 * camera.zoom, y: tankY + 14 * camera.zoom }, { x: center.x - 6 * camera.zoom, y: tankY + 14 * camera.zoom }], built ? '#405e67' : '#8c633f', '#10212a');
    ctx.fillStyle = built ? '#4f717c' : '#9c6b43';
    ctx.fillRect(center.x - tankWidth, tankY - tankHalfHeight, tankWidth * 2, tankHalfHeight * 2);
    ctx.strokeStyle = '#10212a'; ctx.lineWidth = Math.max(1, camera.zoom); ctx.strokeRect(center.x - tankWidth, tankY - tankHalfHeight, tankWidth * 2, tankHalfHeight * 2);
    ctx.beginPath(); ctx.ellipse(center.x, tankY - tankHalfHeight, tankWidth, 6 * camera.zoom, 0, 0, Math.PI * 2); ctx.fillStyle = built ? '#9bb2b5' : '#ba8048'; ctx.fill(); ctx.strokeStyle = '#10212a'; ctx.lineWidth = Math.max(2, camera.zoom * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(center.x, tankY + tankHalfHeight, tankWidth, 6 * camera.zoom, 0, 0, Math.PI); ctx.fillStyle = built ? '#365560' : '#805a3e'; ctx.fill(); ctx.stroke();
    if (built) {
      ctx.fillStyle = '#62dce9'; ctx.fillRect(center.x - tankWidth + 1, tankY - camera.zoom, tankWidth * 2 - 2, 4 * camera.zoom);
      drawPixelLine(ctx, [{ x: center.x - tankWidth - 2 * camera.zoom, y: tankY + tankHalfHeight + 1 * camera.zoom }, { x: center.x + tankWidth + 2 * camera.zoom, y: tankY + tankHalfHeight + 1 * camera.zoom }], '#d2ddda', Math.max(2, camera.zoom * 2));
      drawPixelLine(ctx, [{ x: center.x + 13 * camera.zoom, y: tankY - 6 * camera.zoom }, { x: center.x + 13 * camera.zoom, y: center.y }], '#e0e7e2', Math.max(2, camera.zoom * 2));
      drawPixelLine(ctx, [{ x: center.x + 8 * camera.zoom, y: tankY + 6 * camera.zoom }, { x: center.x + 8 * camera.zoom, y: center.y - 1 * camera.zoom }], '#6cd7df', Math.max(3, camera.zoom * 3));
      for (let rung = 0; rung < 6; rung++) {
        const y = tankY + 3 * camera.zoom + rung * 6 * camera.zoom;
        drawPixelLine(ctx, [{ x: center.x + 10.5 * camera.zoom, y }, { x: center.x + 15.5 * camera.zoom, y }], '#e0e7e2', Math.max(1, camera.zoom));
      }
      drawPixelLine(ctx, [{ x: center.x, y: tankY - 11 * camera.zoom }, { x: center.x, y: tankY - 7 * camera.zoom }], '#95a9ab', Math.max(2, camera.zoom * 2));
      ctx.save(); ctx.shadowColor = '#65e6f2'; ctx.shadowBlur = 7 * camera.zoom; ctx.fillStyle = '#b7fbff'; ctx.fillRect(center.x - 1.5 * camera.zoom, tankY - 14 * camera.zoom, 3 * camera.zoom, 3 * camera.zoom); ctx.restore();
    }
    return;
  }
  if (entity.type === 'water-pump' && entity.progress >= 1) {
    const center = tileCenter(entity.tile, camera, surfaceElevation(world, entity.tile));
    const foundation = buildingVolume(world, entity.tile, camera, 5 * camera.zoom, 1.08);
    polygon(ctx, foundation.southwest, '#1d3037', '#0d1b21'); polygon(ctx, foundation.southeast, '#324b53', '#0d1b21');
    polygon(ctx, [foundation.roof.top, foundation.roof.right, foundation.roof.bottom, foundation.roof.left], '#557078', '#10212a');
    const house = buildingVolume(world, entity.tile, camera, 29 * camera.zoom, 1.05, 5 * camera.zoom);
    polygon(ctx, house.southwest, '#82928b', '#10212a'); polygon(ctx, house.southeast, '#b4c0b5', '#10212a');
    polygon(ctx, [house.roof.top, house.roof.right, house.roof.bottom, house.roof.left], '#3f6570', '#10212a');
    drawPixelLine(ctx, [mixPoint(house.roof.top, house.roof.left, .12), mixPoint(house.roof.top, house.roof.right, .12)], '#c7d2ca', Math.max(3, camera.zoom * 3));
    facadePanel(ctx, house.southeast, .58, .9, .05, .64, '#213a42');
    facadePanel(ctx, house.southwest, .1, .78, .48, .66, '#d1dad0');
    for (const slit of [.24, .38, .52, .66]) facadePanel(ctx, house.southwest, slit, slit + .05, .48, .58, '#263c42');
    ctx.beginPath(); ctx.arc(center.x + 8 * camera.zoom, center.y - 17 * camera.zoom, 4 * camera.zoom, 0, Math.PI * 2); ctx.fillStyle = '#4fd4df'; ctx.fill(); ctx.strokeStyle = '#17303a'; ctx.lineWidth = Math.max(1, camera.zoom); ctx.stroke();
    const vent = { x: center.x - 8 * camera.zoom, y: center.y - 38 * camera.zoom };
    drawPixelLine(ctx, [{ x: vent.x, y: vent.y + 7 * camera.zoom }, vent], '#7f9696', Math.max(4, camera.zoom * 4));
    ctx.fillStyle = '#aabbb7'; ctx.fillRect(vent.x - 3 * camera.zoom, vent.y - 2 * camera.zoom, 6 * camera.zoom, 3 * camera.zoom);
    const pipeY = center.y + 17 * camera.zoom;
    const apron = footprintDiamond(world, entity.tile, 1, 1, camera);
    polygon(ctx, [mixPoint(apron.left, apron.bottom, .25), apron.bottom, mixPoint(apron.right, apron.bottom, .25), { x: center.x, y: center.y + 21 * camera.zoom }], '#42565a', '#16272d');
    drawPixelLine(ctx, [{ x: center.x - 27 * camera.zoom, y: pipeY }, { x: center.x + 25 * camera.zoom, y: pipeY }], '#0c2028', Math.max(10, camera.zoom * 10));
    drawPixelLine(ctx, [{ x: center.x - 27 * camera.zoom, y: pipeY }, { x: center.x + 25 * camera.zoom, y: pipeY }], '#55c9d5', Math.max(5, camera.zoom * 5));
    drawPixelLine(ctx, [{ x: center.x - 25 * camera.zoom, y: pipeY }, { x: center.x - 25 * camera.zoom, y: pipeY - 11 * camera.zoom }, { x: center.x - 16 * camera.zoom, y: pipeY - 11 * camera.zoom }], '#10252c', Math.max(9, camera.zoom * 9));
    drawPixelLine(ctx, [{ x: center.x - 25 * camera.zoom, y: pipeY }, { x: center.x - 25 * camera.zoom, y: pipeY - 11 * camera.zoom }, { x: center.x - 16 * camera.zoom, y: pipeY - 11 * camera.zoom }], '#63d6df', Math.max(4, camera.zoom * 4));
    ctx.beginPath(); ctx.ellipse(center.x - 3 * camera.zoom, pipeY, 11 * camera.zoom, 7 * camera.zoom, 0, 0, Math.PI * 2); ctx.fillStyle = '#d3dbd4'; ctx.fill(); ctx.strokeStyle = '#12252c'; ctx.lineWidth = Math.max(3, camera.zoom * 3); ctx.stroke();
    ctx.fillStyle = '#b66e43'; ctx.fillRect(center.x + 6 * camera.zoom, pipeY - 8 * camera.zoom, 13 * camera.zoom, 16 * camera.zoom); ctx.strokeRect(center.x + 6 * camera.zoom, pipeY - 8 * camera.zoom, 13 * camera.zoom, 16 * camera.zoom);
    drawPixelLine(ctx, [{ x: center.x + 10 * camera.zoom, y: pipeY - 5 * camera.zoom }, { x: center.x + 10 * camera.zoom, y: pipeY + 5 * camera.zoom }], '#f0b06c', Math.max(2, camera.zoom * 2));
    ctx.beginPath(); ctx.arc(center.x - 25 * camera.zoom, pipeY - 13 * camera.zoom, 8 * camera.zoom, 0, Math.PI * 2); ctx.strokeStyle = '#d0ffff'; ctx.lineWidth = Math.max(3, camera.zoom * 3); ctx.stroke();
    drawPixelLine(ctx, [{ x: center.x - 25 * camera.zoom, y: pipeY - 5 * camera.zoom }, { x: center.x - 25 * camera.zoom, y: pipeY - 1 * camera.zoom }], '#d0ffff', Math.max(3, camera.zoom * 3));
    return;
  }
  const stories = entity.progress < 1 ? .65 : definition.visual.stories;
  const ground = tileCenter(entity.tile, camera, surfaceElevation(world, entity.tile));
  const profile = buildingNightProfile(world.seed, entity.tile, entity.type, definition.visual.stories);
  const powered = entity.progress >= 1 && isTilePowered(world, entity.tile, powerAnalysis);
  const focus = miniatureFocus(ground.y, ctx.canvas.clientHeight || ctx.canvas.height);
  if (powered && profile.sign) drawLightPool(ctx, { x: ground.x + 4 * camera.zoom, y: ground.y + 2 * camera.zoom }, 22 * camera.zoom, profile.sign === 'cyan' ? NIGHT_PALETTE.cyan : profile.sign === 'magenta' ? NIGHT_PALETTE.magenta : NIGHT_PALETTE.warm, .055 * focus);
  ctx.save(); ctx.globalAlpha = entity.progress < 1 ? .24 : .46; ctx.fillStyle = '#020a12';
  ctx.beginPath(); ctx.ellipse(ground.x + 5 * camera.zoom, ground.y + 4 * camera.zoom, 19 * camera.zoom, 7 * camera.zoom, .28, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  const foundationHeight = 3 * camera.zoom;
  const foundation = buildingVolume(world, entity.tile, camera, foundationHeight);
  polygon(ctx, foundation.southwest, '#0b1722', PALETTE.dark);
  polygon(ctx, foundation.southeast, '#162735', PALETTE.dark);
  polygon(ctx, [foundation.roof.top, foundation.roof.right, foundation.roof.bottom, foundation.roof.left], '#273847', PALETTE.dark);
  if (entity.progress >= 1 && definition.visual.style === 'solar') {
    const support = buildingVolume(world, entity.tile, camera, 7 * camera.zoom, .72, foundationHeight);
    drawPixelLine(ctx, [support.base.left, support.roof.left], '#d3ddd8', Math.max(2, camera.zoom * 2));
    drawPixelLine(ctx, [support.base.right, support.roof.right], '#d3ddd8', Math.max(2, camera.zoom * 2));
    drawPixelLine(ctx, [mixPoint(support.base.left, support.base.bottom, .7), mixPoint(support.roof.left, support.roof.bottom, .7)], '#879794', Math.max(2, camera.zoom * 2));
    drawPixelLine(ctx, [mixPoint(support.base.right, support.base.bottom, .7), mixPoint(support.roof.right, support.roof.bottom, .7)], '#c5d1ce', Math.max(2, camera.zoom * 2));
    const raw = buildingVolume(world, entity.tile, camera, 3 * camera.zoom, .92, foundationHeight + 6 * camera.zoom).roof;
    const panel = {
      top: { x: raw.top.x, y: raw.top.y - 4 * camera.zoom },
      right: { x: raw.right.x, y: raw.right.y - 2 * camera.zoom },
      bottom: raw.bottom,
      left: { x: raw.left.x, y: raw.left.y - 2 * camera.zoom },
    };
    polygon(ctx, [panel.top, panel.right, panel.bottom, panel.left], '#123f63');
    ctx.beginPath(); ctx.moveTo(panel.top.x, panel.top.y); ctx.lineTo(panel.right.x, panel.right.y); ctx.lineTo(panel.bottom.x, panel.bottom.y); ctx.lineTo(panel.left.x, panel.left.y); ctx.closePath();
    ctx.strokeStyle = '#c7d5d2'; ctx.lineWidth = Math.max(2, camera.zoom * 2); ctx.stroke();
    for (const t of [.25, .5, .75]) drawPixelLine(ctx, [mixPoint(panel.top, panel.left, t), mixPoint(panel.right, panel.bottom, t)], '#6aa4bb', 1);
    for (const t of [.33, .66]) drawPixelLine(ctx, [mixPoint(panel.top, panel.right, t), mixPoint(panel.left, panel.bottom, t)], '#6aa4bb', 1);
    drawPixelLine(ctx, [mixPoint(panel.top, panel.right, .5), mixPoint(panel.left, panel.bottom, .5)], '#d5dfdc', Math.max(2, camera.zoom * 2));
    drawPixelLine(ctx, [mixPoint(panel.top, panel.right, .12), mixPoint(panel.left, panel.bottom, .12)], '#a6d6df', 1);
    return;
  }
  if (entity.progress >= 1 && definition.visual.style === 'wind') {
    const footing = buildingVolume(world, entity.tile, camera, 4 * camera.zoom, .62, foundationHeight);
    polygon(ctx, footing.southwest, '#626d6c', PALETTE.dark); polygon(ctx, footing.southeast, '#9eaaa6', PALETTE.dark);
    polygon(ctx, [footing.roof.top, footing.roof.right, footing.roof.bottom, footing.roof.left], '#d6d8ca', '#45555a');
    const wide = buildingVolume(world, entity.tile, camera, 40 * camera.zoom, .26, foundationHeight + 4 * camera.zoom);
    const narrow = buildingVolume(world, entity.tile, camera, 40 * camera.zoom, .075, foundationHeight + 4 * camera.zoom);
    polygon(ctx, [wide.base.bottom, wide.base.left, narrow.roof.left, narrow.roof.bottom], '#8b9897', PALETTE.dark);
    polygon(ctx, [wide.base.right, wide.base.bottom, narrow.roof.bottom, narrow.roof.right], '#dce5df', PALETTE.dark);
    const rotorHub = { x: (narrow.roof.right.x + narrow.roof.bottom.x) / 2 + 3 * camera.zoom, y: (narrow.roof.right.y + narrow.roof.bottom.y) / 2 };
    const nacelleW = 10 * camera.zoom, nacelleH = 4 * camera.zoom;
    polygon(ctx, [{ x: rotorHub.x - nacelleW, y: rotorHub.y - nacelleH }, { x: rotorHub.x + 2 * camera.zoom, y: rotorHub.y - nacelleH }, { x: rotorHub.x + 4 * camera.zoom, y: rotorHub.y }, { x: rotorHub.x - nacelleW + 2 * camera.zoom, y: rotorHub.y + nacelleH }], '#edf2ec', '#58676b');
    const axisX = wide.base.bottom.x - wide.base.right.x; const axisY = wide.base.bottom.y - wide.base.right.y; const axisLength = Math.hypot(axisX, axisY) || 1;
    const hx = axisX / axisLength, hy = axisY / axisLength, radius = 17 * camera.zoom;
    for (const angle of rotorAnglesForFrame(windRotorFrame(world.tick))) {
      const radians = angle * Math.PI / 180;
      const dx = hx * Math.sin(radians) * radius; const dy = hy * Math.sin(radians) * radius - Math.cos(radians) * radius;
      const screenLength = Math.hypot(dx, dy) || 1; const px = -dy / screenLength, py = dx / screenLength;
      const root = 3.2 * camera.zoom, tip = .8 * camera.zoom;
      polygon(ctx, [{ x: rotorHub.x + px * root, y: rotorHub.y + py * root }, { x: rotorHub.x + dx + px * tip, y: rotorHub.y + dy + py * tip }, { x: rotorHub.x + dx - px * tip, y: rotorHub.y + dy - py * tip }, { x: rotorHub.x - px * root, y: rotorHub.y - py * root }], '#eef4ed', '#758487');
    }
    ctx.beginPath(); ctx.arc(rotorHub.x, rotorHub.y, 4 * camera.zoom, 0, Math.PI * 2); ctx.fillStyle = '#71868b'; ctx.fill(); ctx.strokeStyle = '#3f555c'; ctx.lineWidth = Math.max(1, camera.zoom * 1.5); ctx.stroke();
    return;
  }
  const massScale = entity.type === 'residential-apartment' ? Math.max(.82, profile.footprintScale) : definition.visual.style === 'school' ? .84 : profile.footprintScale;
  const massHeight = Math.max(7, stories * 10 * camera.zoom * profile.heightScale);
  const volume = buildingVolume(world, entity.tile, camera, massHeight, massScale, foundationHeight);
  const wallShadow = profile.tier === 'high' ? '#162c3d' : profile.tier === 'mid' ? '#172b39' : '#192a35';
  const wallLight = profile.tier === 'high' ? '#34536a' : profile.tier === 'mid' ? '#30495b' : '#394b52';
  const roofColor = profile.tier === 'high' ? '#29465b' : profile.tier === 'mid' ? '#293d4d' : '#303d43';
  polygon(ctx, volume.southwest, entity.progress < 1 ? '#76523a' : wallShadow, PALETTE.dark);
  polygon(ctx, volume.southeast, entity.progress < 1 ? '#9a6940' : wallLight, PALETTE.dark);
  polygon(ctx, [volume.roof.top, volume.roof.right, volume.roof.bottom, volume.roof.left], entity.progress < 1 ? '#c28e4e' : roofColor, PALETTE.dark);
  if (entity.progress < 1) {
    facadePanel(ctx, volume.southeast, .16, .84, .38, .52, '#f0c858');
    facadePanel(ctx, volume.southwest, .48, .62, .05, .92, '#6e513b');
    return;
  }
  const facadeAtlas = getFacadeEmissiveAtlasImage();
  if (powered && facadeAtlas) {
    const banded = profile.tier !== 'low';
    const facadeChoice = detailVariant(world.seed, entity.tile, entity.type.length + 307, 4);
    const southeastCell: FacadeEmissiveCell = facadeChoice < 3
      ? (banded ? 'window-cool-bands' : 'window-cool-sparse')
      : (banded ? 'window-warm-bands' : 'window-warm-sparse');
    const southwestCell: FacadeEmissiveCell = facadeChoice === 0
      ? (banded ? 'window-cool-bands' : 'window-cool-sparse')
      : (banded ? 'window-warm-bands' : 'window-warm-sparse');
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = .78 + focus * .22;
    drawAtlasQuad(ctx, facadeAtlas, southeastCell, [volume.southeast[3], volume.southeast[2], volume.southeast[1], volume.southeast[0]]);
    drawAtlasQuad(ctx, facadeAtlas, southwestCell, [volume.southwest[3], volume.southwest[2], volume.southwest[1], volume.southwest[0]]);
    if (profile.sign) {
      const signCell: FacadeEmissiveCell = profile.sign === 'cyan' ? 'sign-cyan-wide' : profile.sign === 'magenta' ? 'sign-magenta-wide' : 'sign-amber-wide';
      ctx.globalAlpha = .9 + focus * .1;
      drawAtlasQuad(ctx, facadeAtlas, signCell, [volume.southeast[3], volume.southeast[2], volume.southeast[1], volume.southeast[0]]);
    }
    if (definition.visual.style !== 'house') {
      const roofCell: FacadeEmissiveCell = facadeChoice % 3 === 0 ? 'rooftop-hvac-cluster' : facadeChoice % 3 === 1 ? 'rooftop-vent-bank' : 'rooftop-service-box';
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = .7;
      drawAtlasQuad(ctx, facadeAtlas, roofCell, [volume.roof.top, volume.roof.right, volume.roof.bottom, volume.roof.left]);
    }
    ctx.restore();
  }
  if (definition.visual.style === 'factory') {
    const smoking = isTilePowered(world, entity.tile);
    for (const [amount, height] of [[.28, 15], [.68, 20]] as const) {
      const base = mixPoint(volume.roof.left, volume.roof.right, amount);
      drawPixelLine(ctx, [{ x: base.x, y: base.y + 2 * camera.zoom }, { x: base.x, y: base.y - height * camera.zoom }], '#4a4540', Math.max(5, camera.zoom * 5));
      drawPixelLine(ctx, [{ x: base.x, y: base.y }, { x: base.x, y: base.y - height * camera.zoom }], '#9a6651', Math.max(3, camera.zoom * 3));
      if (smoking) for (let puff = 0; puff < 3; puff++) {
        const drift = (puff * 4 + (world.tick % 2) * 2) * camera.zoom;
        ctx.beginPath(); ctx.arc(base.x + drift, base.y - (height + 4 + puff * 5) * camera.zoom, (3 + puff) * camera.zoom, 0, Math.PI * 2);
        ctx.fillStyle = puff === 2 ? '#707873aa' : '#59635faa'; ctx.fill();
      }
    }
  }
  const levels = Math.max(1, definition.visual.stories);
  for (let floor = 0; floor < levels; floor++) {
    const v = (floor + .22) / levels;
    for (let column = 0; column < profile.windowColumns; column++) {
      const u = (column + 1) / (profile.windowColumns + 1);
      const southeast = emissiveWindow(world.seed, entity.tile, 0, floor, column, powered);
      const southwest = emissiveWindow(world.seed, entity.tile, 1, floor, column, powered);
      const color = (kind: ReturnType<typeof emissiveWindow>) => kind === 'warm' ? NIGHT_PALETTE.warmHot : kind === 'cool' ? NIGHT_PALETTE.cyan : '#10202d';
      drawFacadeWindow(ctx, volume.southeast, u, v, color(southeast), camera, focus > .7);
      if (column < profile.windowColumns - 1 || focus > .65) drawFacadeWindow(ctx, volume.southwest, u, v, color(southwest), camera, focus > .7);
    }
  }
  if ((profile.roofline === 'stepped' || profile.roofline === 'crowned') && (definition.visual.style === 'shop' || definition.visual.style === 'office' || definition.visual.style === 'utility')) {
    const crownHeight = (profile.roofline === 'crowned' ? 9 : 5) * camera.zoom;
    const crown = buildingVolume(world, entity.tile, camera, crownHeight, profile.roofline === 'crowned' ? .42 : .56, foundationHeight + massHeight);
    polygon(ctx, crown.southwest, '#132838', PALETTE.dark); polygon(ctx, crown.southeast, '#29495d', PALETTE.dark);
    polygon(ctx, [crown.roof.top, crown.roof.right, crown.roof.bottom, crown.roof.left], '#31566a', PALETTE.dark);
  }
  const variant = detailVariant(world.seed, entity.tile, entity.type.length, 4);
  if (definition.visual.style === 'house') {
    const ridge = { x: (volume.roof.top.x + volume.roof.bottom.x) / 2, y: (volume.roof.top.y + volume.roof.bottom.y) / 2 - (4 + variant) * camera.zoom };
    polygon(ctx, [volume.roof.left, volume.roof.top, ridge, volume.roof.bottom], variant % 2 ? '#704d49' : definition.visual.roof, PALETTE.dark);
    polygon(ctx, [volume.roof.top, volume.roof.right, volume.roof.bottom, ridge], variant % 2 ? definition.visual.roof : '#473f49', PALETTE.dark);
    const chimney = mixPoint(volume.roof.top, volume.roof.right, .62); ctx.fillStyle = '#7f5c4a'; ctx.fillRect(chimney.x - 2 * camera.zoom, chimney.y - 7 * camera.zoom, 4 * camera.zoom, 7 * camera.zoom);
    if (entity.type === 'residential-apartment') {
      for (const floor of [.25, .5, .75]) facadePanel(ctx, volume.southeast, .08, .92, floor, floor + .045, '#d4ddd0');
      const waterTank = mixPoint(volume.roof.left, volume.roof.right, .64); ctx.fillStyle = '#48686b'; ctx.fillRect(waterTank.x - 4 * camera.zoom, waterTank.y - 7 * camera.zoom, 8 * camera.zoom, 6 * camera.zoom);
    } else {
      const yard = buildingVolume(world, entity.tile, camera, 1 * camera.zoom, .9, foundationHeight).roof;
      drawPixelLine(ctx, [mixPoint(yard.left, yard.bottom, .15), mixPoint(yard.left, yard.bottom, .7)], '#d5d1a5', Math.max(1, camera.zoom));
    }
  } else if (definition.visual.style === 'shop') {
    facadePanel(ctx, volume.southeast, .05, .95, .06, .2, variant % 2 ? '#8b3555' : '#9b6232');
    for (const u of [.18, .42, .66, .9]) facadePanel(ctx, volume.southeast, u - .06, u, .2, .28, powered ? NIGHT_PALETTE.warm : '#3b342e');
    if (entity.type === 'commercial-tower') {
      for (const u of [.36, .52, .68]) drawPixelLine(ctx, [facePoint(volume.southeast, u, .12), facePoint(volume.southeast, u, .92)], '#416779', Math.max(1, camera.zoom));
      const crown = buildingVolume(world, entity.tile, camera, 5 * camera.zoom, .38, foundationHeight + Math.max(7, stories * 10 * camera.zoom)).roof;
      polygon(ctx, [crown.top, crown.right, crown.bottom, crown.left], '#31576b', '#172d3d');
    }
  } else if (definition.visual.style === 'factory') {
    for (const t of [.2, .4, .6, .8]) drawPixelLine(ctx, [mixPoint(volume.roof.left, volume.roof.top, t), mixPoint(volume.roof.bottom, volume.roof.right, t)], t % .4 ? '#697371' : '#a4aaa0', Math.max(1, camera.zoom));
    const tank = mixPoint(volume.roof.bottom, volume.roof.right, .75); ctx.beginPath(); ctx.ellipse(tank.x, tank.y - 4 * camera.zoom, 5 * camera.zoom, 3 * camera.zoom, 0, 0, Math.PI * 2); ctx.fillStyle = '#b1a37d'; ctx.fill();
  } else if (definition.visual.style === 'school') {
    const clock = facePoint(volume.southeast, .5, .68); ctx.beginPath(); ctx.arc(clock.x, clock.y, 3 * camera.zoom, 0, Math.PI * 2); ctx.fillStyle = '#f2e2ac'; ctx.fill(); ctx.strokeStyle = '#6b5144'; ctx.stroke();
    drawPixelLine(ctx, [{ x: volume.roof.top.x, y: volume.roof.top.y }, { x: volume.roof.top.x, y: volume.roof.top.y - 13 * camera.zoom }], '#4b5554', Math.max(1, camera.zoom));
    polygon(ctx, [{ x: volume.roof.top.x, y: volume.roof.top.y - 13 * camera.zoom }, { x: volume.roof.top.x + 8 * camera.zoom, y: volume.roof.top.y - 10 * camera.zoom }, { x: volume.roof.top.x, y: volume.roof.top.y - 7 * camera.zoom }], '#d95e4e');
  } else if (definition.visual.style === 'office' || definition.visual.style === 'utility') {
    for (const u of [.25, .5, .75]) drawPixelLine(ctx, [facePoint(volume.southeast, u, .08), facePoint(volume.southeast, u, .9)], '#416b7e', Math.max(1, camera.zoom));
  }
  if (powered && profile.sign) {
    const signColor = profile.sign === 'cyan' ? NIGHT_PALETTE.cyan : profile.sign === 'magenta' ? NIGHT_PALETTE.magenta : NIGHT_PALETTE.warm;
    ctx.save(); ctx.shadowColor = signColor; ctx.shadowBlur = (focus > .7 ? 9 : 4) * camera.zoom;
    facadePanel(ctx, volume.southeast, .12, profile.tier === 'high' ? .46 : .58, .72, .82, signColor);
    facadePanel(ctx, volume.southeast, .17, profile.tier === 'high' ? .4 : .52, .745, .775, NIGHT_PALETTE.warmHot);
    ctx.restore();
  }
  // Entrance is permanently attached to the southwest world facade.
  facadePanel(ctx, volume.southwest, .6, .86, 0, Math.min(.45, .8 / levels), '#493b36');
  // Asymmetric roof equipment remains in the northeast roof quadrant.
  const roofCenter = { x: (volume.roof.top.x + volume.roof.right.x * 2 + volume.roof.bottom.x) / 4, y: (volume.roof.top.y + volume.roof.right.y * 2 + volume.roof.bottom.y) / 4 };
  const roofW = 3 * camera.zoom, roofH = 2 * camera.zoom;
  polygon(ctx, [{ x: roofCenter.x, y: roofCenter.y - roofH }, { x: roofCenter.x + roofW, y: roofCenter.y }, { x: roofCenter.x, y: roofCenter.y + roofH }, { x: roofCenter.x - roofW, y: roofCenter.y }], definition.visual.accent, PALETTE.dark);
};

const drawMarker = (ctx: CanvasRenderingContext2D, point: GridPoint, world: WorldState, camera: IsoCamera, color: string) => {
  const tileSize = size(camera);
  const corners = surfaceCorners(point, camera, world, tileSize.width, tileSize.height);
  ctx.beginPath(); ctx.moveTo(corners.top.x, corners.top.y); ctx.lineTo(corners.right.x, corners.right.y); ctx.lineTo(corners.bottom.x, corners.bottom.y); ctx.lineTo(corners.left.x, corners.left.y); ctx.closePath();
  ctx.strokeStyle = color; ctx.lineWidth = Math.max(2, camera.zoom * 2); ctx.stroke();
};

const drawWaterNetworkOverlay = (ctx: CanvasRenderingContext2D, points: readonly GridPoint[], world: WorldState, camera: IsoCamera) => {
  const analysis = analyzeWaterNetwork(world);
  const width = ctx.canvas.clientWidth || ctx.canvas.width; const height = ctx.canvas.clientHeight || ctx.canvas.height;
  ctx.save(); ctx.fillStyle = 'rgba(2,10,18,.78)'; ctx.fillRect(0, 0, width, height); ctx.restore();
  const directions = [{ x: 1, y: 0 }, { x: 0, y: 1 }] as const;
  for (const point of points) {
    const corners = surfaceCorners(point, camera, world, size(camera).width, size(camera).height);
    ctx.beginPath(); ctx.moveTo(corners.top.x, corners.top.y); ctx.lineTo(corners.right.x, corners.right.y); ctx.lineTo(corners.bottom.x, corners.bottom.y); ctx.lineTo(corners.left.x, corners.left.y); ctx.closePath();
    ctx.strokeStyle = 'rgba(72,122,135,.2)'; ctx.lineWidth = Math.max(1, camera.zoom); ctx.stroke();
    const tileIndex = indexOf(point, world.width); const tile = world.tiles[tileIndex];
    if (!tile.pipe) continue;
    const flowing = analysis.flowingPipeIndices.has(tileIndex);
    const center = tileCenter(point, camera, surfaceElevation(world, point));
    const intake = isWaterTerrain(tile.terrain);
    if (intake) {
      ctx.save();
      polygon(ctx, [corners.top, corners.right, corners.bottom, corners.left], 'rgba(25,105,143,.72)', '#91f5ff');
      ctx.shadowColor = '#45d7e8'; ctx.shadowBlur = 8 * camera.zoom;
      ctx.fillStyle = 'rgba(4,25,37,.94)'; ctx.fillRect(center.x - 23 * camera.zoom, center.y - 23 * camera.zoom, 46 * camera.zoom, 12 * camera.zoom);
      ctx.fillStyle = '#d5fbff'; ctx.font = `800 ${Math.max(8, 8 * camera.zoom)}px ui-monospace, monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('INTAKE', center.x, center.y - 17 * camera.zoom); ctx.restore();
    }
    let connected = false;
    for (const direction of directions) {
      const neighbor = { x: point.x + direction.x, y: point.y + direction.y };
      if (!inBounds(neighbor, world.width, world.height)) continue;
      const neighborIndex = indexOf(neighbor, world.width);
      if (!world.tiles[neighborIndex].pipe) continue;
      connected = true;
      const neighborCenter = tileCenter(neighbor, camera, surfaceElevation(world, neighbor));
      const neighborFlowing = analysis.flowingPipeIndices.has(neighborIndex);
      const active = flowing && neighborFlowing;
      drawPixelLine(ctx, [center, neighborCenter], '#202b31', Math.max(6, camera.zoom * 6));
      drawPixelLine(ctx, [center, neighborCenter], active ? '#45d7e8' : '#727b80', Math.max(3, camera.zoom * 3));
      if (active) {
        const [fromIndex] = orientWaterFlowEdge(analysis, tileIndex, neighborIndex);
        const from = fromIndex === tileIndex ? center : neighborCenter;
        const to = fromIndex === tileIndex ? neighborCenter : center;
        const phaseOffset = Math.min(analysis.flowDistanceByPipeIndex.get(tileIndex) ?? 0, analysis.flowDistanceByPipeIndex.get(neighborIndex) ?? 0);
        const phase = ((world.tick + phaseOffset) % 8) / 7;
        const pulse = { x: from.x + (to.x - from.x) * phase, y: from.y + (to.y - from.y) * phase };
        ctx.save(); ctx.shadowColor = '#91f5ff'; ctx.shadowBlur = 8 * camera.zoom; ctx.fillStyle = '#d5fbff';
        ctx.fillRect(pulse.x - 2 * camera.zoom, pulse.y - 2 * camera.zoom, 4 * camera.zoom, 4 * camera.zoom); ctx.restore();
      }
    }
    if (!connected) { ctx.fillStyle = flowing ? '#45d7e8' : '#727b80'; ctx.fillRect(center.x - 3 * camera.zoom, center.y - 3 * camera.zoom, 6 * camera.zoom, 6 * camera.zoom); }
  }
  for (const entity of world.entities) {
    const pump = entity.type === 'water-pump'; const tower = entity.type === 'water-tower';
    if (!pump && !tower && entity.progress < 1) continue;
    const center = tileCenter(entity.tile, camera, surfaceElevation(world, entity.tile));
    const constructing = entity.progress < 1;
    const supplied = pump ? analysis.connectedPumps.has(entity.id) : tower ? analysis.chargedTowers.has(entity.id) : analysis.suppliedEntities.has(entity.id);
    const color = constructing ? '#e0a75d' : supplied ? '#63e4ee' : '#858b8d';
    ctx.save(); ctx.shadowColor = supplied ? color : 'transparent'; ctx.shadowBlur = supplied ? 8 * camera.zoom : 0;
    ctx.fillStyle = 'rgba(5,20,28,.92)'; ctx.strokeStyle = color; ctx.lineWidth = Math.max(2, camera.zoom * 2);
    ctx.beginPath(); ctx.arc(center.x, center.y - 12 * camera.zoom, 7 * camera.zoom, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = color; ctx.font = `700 ${Math.max(8, 9 * camera.zoom)}px ui-monospace, monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(pump ? 'P' : tower ? 'T' : supplied ? '✓' : '×', center.x, center.y - 12 * camera.zoom); ctx.restore();
  }
  const legendX = Math.max(14, width - 308);
  const incompleteFacility = world.entities.some(entity => (entity.type === 'water-pump' || entity.type === 'water-tower') && entity.progress < 1);
  const networkStatus = analysis.connectedPumps.size && analysis.chargedTowers.size ? 'SOURCE + TOWER STORAGE ONLINE'
    : analysis.connectedPumps.size ? 'SOURCE FLOWING · CONNECT TOWER FOR SERVICE'
      : incompleteFacility ? 'AMBER FACILITY · CONSTRUCTION IN PROGRESS' : 'CONNECT INTAKE PIPE TO COMPLETED PUMP';
  ctx.save(); ctx.fillStyle = 'rgba(5,18,27,.94)'; ctx.fillRect(legendX, 14, 294, 84); ctx.strokeStyle = '#45d7e8'; ctx.strokeRect(legendX, 14, 294, 84);
  ctx.fillStyle = '#d5fbff'; ctx.font = '700 11px ui-monospace, monospace'; ctx.textAlign = 'left'; ctx.fillText(`SUBTERRANEAN WATER GRID · ${analysis.coveragePercent}% SUPPLIED`, legendX + 10, 32);
  ctx.fillStyle = '#45d7e8'; ctx.fillText('CYAN FLOW', legendX + 10, 50); ctx.fillStyle = '#858b8d'; ctx.fillText('GRAY DISCONNECTED', legendX + 110, 50);
  ctx.fillStyle = '#91f5ff'; ctx.fillText('INTAKE = PIPE BENEATH NATURAL WATER', legendX + 10, 68);
  ctx.fillStyle = analysis.connectedPumps.size ? '#63e4ee' : incompleteFacility ? '#e0a75d' : '#f0c872'; ctx.fillText(networkStatus, legendX + 10, 86); ctx.restore();
};

const drawUnpoweredWarning = (ctx: CanvasRenderingContext2D, points: GridPoint[], world: WorldState, camera: IsoCamera) => {
  const centers = points.map(point => tileCenter(point, camera, surfaceElevation(world, point)));
  const center = { x: centers.reduce((sum, point) => sum + point.x, 0) / centers.length, y: centers.reduce((sum, point) => sum + point.y, 0) / centers.length };
  const bob = world.tick % 2 ? 2 * camera.zoom : 0, x = center.x, y = center.y - 20 * camera.zoom - bob, scale = camera.zoom;
  drawPixelLine(ctx, [{ x, y: y + 9 * scale }, { x: center.x, y: center.y + 6 * scale }], '#4c3b20', Math.max(4, scale * 4));
  drawPixelLine(ctx, [{ x, y: y + 9 * scale }, { x: center.x, y: center.y + 6 * scale }], '#ffd84a', Math.max(2, scale * 2));
  polygon(ctx, [{ x, y: y - 9 * scale }, { x: x + 11 * scale, y }, { x, y: y + 9 * scale }, { x: x - 11 * scale, y }], '#2a3334', '#f6dc62');
  polygon(ctx, [{ x: x + scale, y: y - 7 * scale }, { x: x - 5 * scale, y: y + scale }, { x: x - scale, y: y + scale }, { x: x - 3 * scale, y: y + 8 * scale }, { x: x + 6 * scale, y: y - 2 * scale }, { x: x + 2 * scale, y: y - 2 * scale }], '#ffd84a', '#725a1e');
};

const drawEmergencyIcon = (ctx: CanvasRenderingContext2D, entity: EntityState, kind: DispatchableEmergency, buildingName: string, world: WorldState, camera: IsoCamera) => {
  const geometry = emergencyBuildingGeometry(world, entity, camera);
  const footprint = geometry.footprint;
  polygon(ctx, [footprint.top, footprint.right, footprint.bottom, footprint.left], 'rgba(240,68,56,.18)', '#ff8b62');
  drawPixelLine(ctx, [footprint.left, footprint.top, footprint.right, footprint.bottom, footprint.left], '#fff4c2', Math.max(2, 2 * camera.zoom));
  const scale = Math.max(1, camera.zoom);
  const bob = world.tick % 2 ? 2 * scale : 0;
  const center = { x: geometry.roofAttachment.x, y: geometry.roofAttachment.y - 62 * scale - bob };
  // Paint the UI leader behind the physical incident so it cannot erase the
  // roof fire and turn it into an abstract map pin.
  drawPixelLine(ctx, [{ x: center.x, y: center.y + 13 * scale }, geometry.roofAttachment], '#05070a', Math.max(6, 6 * scale));
  drawPixelLine(ctx, [{ x: center.x, y: center.y + 13 * scale }, geometry.roofAttachment], '#fff4c2', Math.max(2, 2 * scale));
  if (kind === 'fire') {
    geometry.flameBases.forEach((base, index) => {
      const flameHeight = (17 + index * 4 + (world.tick % 2) * 2) * scale;
      polygon(ctx, [
        { x: base.x - 8 * scale, y: base.y }, { x: base.x - 4 * scale, y: base.y - flameHeight * .55 },
        { x: base.x, y: base.y - flameHeight }, { x: base.x + 4 * scale, y: base.y - flameHeight * .45 },
        { x: base.x + 8 * scale, y: base.y },
      ], index === 1 ? '#ff3b30' : '#ff7a32', '#2b1010');
      polygon(ctx, [{ x: base.x - 3 * scale, y: base.y }, { x: base.x, y: base.y - flameHeight * .62 }, { x: base.x + 3 * scale, y: base.y }], '#ffe36c');
    });
    for (let puff = 0; puff < 4; puff++) {
      const drift = (puff * 5 + (world.tick % 3) * 2) * scale;
      const smoke = { x: geometry.roofAttachment.x + drift, y: geometry.roofAttachment.y - (27 + puff * 9) * scale };
      const radius = (5 + puff * 1.75) * scale;
      ctx.fillStyle = puff > 1 ? 'rgba(128,136,132,.82)' : 'rgba(55,60,59,.94)';
      ctx.fillRect(Math.round(smoke.x - radius), Math.round(smoke.y - radius), Math.round(radius * 2), Math.round(radius * 2));
    }
  } else {
    ctx.fillStyle = kind === 'medical' ? '#71e5cb' : '#72e6f1';
    ctx.fillRect(geometry.roofAttachment.x - 5 * scale, geometry.roofAttachment.y - 5 * scale, 10 * scale, 10 * scale);
  }
  ctx.save();
  ctx.shadowColor = '#ff3b30'; ctx.shadowBlur = 12 * scale;
  ctx.beginPath(); ctx.arc(center.x, center.y, 14 * scale, 0, Math.PI * 2);
  ctx.fillStyle = '#05070a'; ctx.fill();
  ctx.beginPath(); ctx.arc(center.x, center.y, 11 * scale, 0, Math.PI * 2);
  ctx.fillStyle = '#f04438'; ctx.fill();
  ctx.strokeStyle = '#fff8d8'; ctx.lineWidth = Math.max(2, 2 * scale); ctx.stroke();
  ctx.shadowBlur = 0; ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.max(11, 12 * scale)}px ui-monospace, monospace`;
  ctx.fillText(kind === 'fire' ? 'F' : kind === 'medical' ? '+' : '!', center.x, center.y + .5 * scale);
  const emergencyLabel = `${kind === 'fire' ? 'FIRE' : kind === 'medical' ? 'MEDICAL' : 'CRIME'} · ${buildingName.toUpperCase()}`;
  ctx.font = `800 ${Math.max(9, 9 * scale)}px ui-monospace, monospace`;
  const labelWidth = ctx.measureText(emergencyLabel).width + 10 * scale;
  const labelX = center.x + 16 * scale;
  const labelY = center.y - 7 * scale;
  ctx.fillStyle = 'rgba(5,7,10,.92)'; ctx.fillRect(labelX, labelY, labelWidth, 15 * scale);
  ctx.strokeStyle = '#fff4c2'; ctx.lineWidth = Math.max(1, scale); ctx.strokeRect(labelX, labelY, labelWidth, 15 * scale);
  ctx.fillStyle = '#fff8e1'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(emergencyLabel, labelX + 5 * scale, labelY + 7.5 * scale);
  ctx.restore();
};

const drawPreview = (ctx: CanvasRenderingContext2D, world: WorldState, camera: IsoCamera, point: GridPoint, tool: ToolKind | null) => {
  if (tool === 'road') {
    const bridgePreview = isWaterTerrain(world.tiles[indexOf(point, world.width)].terrain);
    ctx.save(); ctx.globalAlpha = .72;
    if (bridgePreview) drawBridge(ctx, world, point, camera, 'concrete', 2 | 8); else drawRoad(ctx, world, point, camera);
    ctx.restore();
  } else if (tool === 'rail') {
    ctx.save(); ctx.globalAlpha = .72; drawRail(ctx, world, point, camera, 2 | 8); ctx.restore();
  } else if (tool) {
    const colors: Partial<Record<ToolKind, string>> = { residential: PALETTE.residential, commercial: PALETTE.commercial, industrial: PALETTE.industrial, power: PALETTE.power, water: PALETTE.water, 'water-pump': '#56cbd9', 'water-tower': '#75e0ea', school: '#d6c77e', police: '#72e6f1', fire: '#ef8a5f', clinic: '#71e5cb', solar: '#62a8c0', wind: '#d8e4dd', delete: PALETTE.invalid, upgrade: '#f0d56d', 'bulldoze-up': '#d6bd68', 'bulldoze-down': '#ba8666', 'bulldoze-level': '#b8ad77' };
    const color = colors[tool];
    if (color) { ctx.save(); ctx.globalAlpha = .36; drawSurfaceFill(ctx, world, point, camera, color, .88); ctx.restore(); drawMarker(ctx, point, world, camera, color); }
  }
  if (tool && tool !== 'select' && tool !== 'grid-monitor') {
    const center = tileCenter(point, camera, surfaceElevation(world, point));
    const labels: Partial<Record<ToolKind, string>> = { road: 'ROAD · $80', rail: 'RAIL · $220', power: 'POWER · $45', water: 'PIPE · $35', 'water-pump': 'PUMP · $650', 'water-tower': 'TOWER · $1,400', residential: 'HOMES · $120', commercial: 'COMMERCE · $180', industrial: 'INDUSTRY · $160', school: 'SCHOOL · $1,000', police: 'POLICE · $1,500', fire: 'FIRE · $1,200', clinic: 'CLINIC · $1,800', solar: 'SOLAR · $700', wind: 'WIND · $1,100', delete: 'REMOVE', upgrade: 'UPGRADE', 'bulldoze-up': 'RAISE · $30', 'bulldoze-down': 'LOWER · $30', 'bulldoze-level': 'LEVEL · $30' };
    const label = tool === 'road' && isWaterTerrain(world.tiles[indexOf(point, world.width)].terrain)
      ? `${bridgeVisualSpec('concrete').previewLabel} · PREVIEW`
      : labels[tool];
    if (label) {
      ctx.font = `700 ${Math.max(9, 10 * camera.zoom)}px ui-monospace, monospace`; const width = ctx.measureText(label).width + 12;
      ctx.fillStyle = 'rgba(20,31,32,.9)'; ctx.fillRect(center.x - width / 2, center.y - 35 * camera.zoom, width, 18 * camera.zoom);
      ctx.strokeStyle = '#d8c873'; ctx.strokeRect(center.x - width / 2, center.y - 35 * camera.zoom, width, 18 * camera.zoom);
      ctx.fillStyle = '#f0e2a6'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, center.x, center.y - 26 * camera.zoom);
    }
  }
};

const drawNightAtmosphere = (ctx: CanvasRenderingContext2D) => {
  const width = ctx.canvas.clientWidth || ctx.canvas.width;
  const height = ctx.canvas.clientHeight || ctx.canvas.height;
  const farHaze = ctx.createLinearGradient(0, 0, 0, height * .46);
  farHaze.addColorStop(0, 'rgba(7,19,38,.62)'); farHaze.addColorStop(.58, 'rgba(18,50,76,.18)'); farHaze.addColorStop(1, 'rgba(18,50,76,0)');
  ctx.fillStyle = farHaze; ctx.fillRect(0, 0, width, height * .46);
  const nearHaze = ctx.createLinearGradient(0, height * .72, 0, height);
  nearHaze.addColorStop(0, 'rgba(3,11,20,0)'); nearHaze.addColorStop(1, 'rgba(3,10,19,.48)');
  ctx.fillStyle = nearHaze; ctx.fillRect(0, height * .72, width, height * .28);
  const vignette = ctx.createRadialGradient(width * .5, height * .5, Math.min(width, height) * .18, width * .5, height * .5, Math.max(width, height) * .7);
  vignette.addColorStop(0, 'rgba(0,0,0,0)'); vignette.addColorStop(.72, 'rgba(1,6,14,.08)'); vignette.addColorStop(1, 'rgba(1,6,14,.48)');
  ctx.fillStyle = vignette; ctx.fillRect(0, 0, width, height);
};

export const renderCityInteraction = (ctx: CanvasRenderingContext2D, world: WorldState, camera: IsoCamera, options: RenderOptions = {}) => {
  for (const preview of options.marquee ?? []) {
    const color = preview.valid ? preview.color ?? PALETTE.residential : PALETTE.invalid;
    drawSurfaceFill(ctx, world, preview.point, camera, `${color}99`, .94);
    drawMarker(ctx, preview.point, world, camera, color);
  }
  if (options.selected && !options.hover) drawMarker(ctx, options.selected, world, camera, PALETTE.selection);
  if (options.hover) drawMarker(ctx, options.hover, world, camera, PALETTE.white);
  if (options.previewTile) drawPreview(ctx, world, camera, options.previewTile, options.previewTool ?? null);
};

const drawSuspensionWaterGlints = (ctx: CanvasRenderingContext2D, points: readonly GridPoint[], world: WorldState, camera: IsoCamera) => {
  const tileSize = size(camera);
  for (const point of points) {
    if (world.tiles[indexOf(point, world.width)].bridge !== 'suspension') continue;
    const surface = surfaceCorners(point, camera, world, tileSize.width, tileSize.height);
    const center = tileCenter(point, camera, surfaceElevation(world, point));
    ctx.save(); ctx.globalAlpha = .88;
    drawPixelLine(ctx, [mixPoint(surface.left, center, .22), mixPoint(center, surface.right, .22)], '#73d7e4', Math.max(2, 2 * camera.zoom));
    drawPixelLine(ctx, [mixPoint(surface.left, surface.bottom, .58), mixPoint(surface.bottom, surface.right, .58)], '#3c91ae', Math.max(2, 2 * camera.zoom));
    ctx.restore();
  }
};

/** Repaint land abutments after every surface route so approach roads cannot
 * cover the component-wide suspension anchors. */
const drawSuspensionAnchorOverlays = (ctx: CanvasRenderingContext2D, points: readonly GridPoint[], world: WorldState, camera: IsoCamera) => {
  const drawn = new Set<string>();
  const lift = 20 * camera.zoom;
  for (const point of points) {
    if (world.tiles[indexOf(point, world.width)].bridge !== 'suspension') continue;
    const span = bridgeSpanGeometry(world, point);
    if (!span) continue;
    const key = span.component.map(tile => `${tile.x},${tile.y}`).join('|');
    if (drawn.has(key)) continue;
    drawn.add(key);
    for (const approach of span.anchorTiles) {
      const tileSize = size(camera);
      const landSurface = surfaceCorners(approach, camera, world, tileSize.width, tileSize.height);
      const landCenter = tileCenter(approach, camera, surfaceElevation(world, approach));
      const raised = { x: landCenter.x, y: landCenter.y - lift };
      const halfWidth = 12 * camera.zoom; const halfHeight = 7 * camera.zoom;
      // An opaque land landing is deliberately stronger than the nocturnal
      // grass palette: both bridge ends must read as shore-connected.
      polygon(ctx, [landSurface.top, landSurface.right, landSurface.bottom, landSurface.left], '#58714f', '#e8ecc9');
      drawPixelLine(ctx, [landSurface.left, landSurface.top, landSurface.right, landSurface.bottom, landSurface.left], '#d8e5c2', Math.max(2, 2 * camera.zoom));
      drawPixelLine(ctx, [{ x: raised.x, y: raised.y + halfHeight }, landCenter], '#17252b', Math.max(18, 18 * camera.zoom));
      drawPixelLine(ctx, [{ x: raised.x, y: raised.y + halfHeight }, landCenter], '#b49b73', Math.max(10, 10 * camera.zoom));
      drawPixelLine(ctx, [{ x: raised.x, y: raised.y + halfHeight }, landCenter], '#f5c57b', Math.max(3, 3 * camera.zoom));
      polygon(ctx, [
        { x: raised.x, y: raised.y - halfHeight }, { x: raised.x + halfWidth, y: raised.y },
        { x: raised.x, y: raised.y + halfHeight }, { x: raised.x - halfWidth, y: raised.y },
      ], '#d8b77c', '#251d1b');
      ctx.fillStyle = '#fff0c5';
      ctx.fillRect(raised.x - 2 * camera.zoom, raised.y - 2 * camera.zoom, 4 * camera.zoom, 4 * camera.zoom);
    }
  }
};

export const renderCity = (ctx: CanvasRenderingContext2D, world: WorldState, camera: IsoCamera, options: RenderOptions = {}) => {
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.fillStyle = NIGHT_PALETTE.sky; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  const points = painterOrder(world.width, world.height).filter(point => isVisible(ctx, point, camera));
  const powerAnalysis = analyzePowerNetwork(world);
  for (const point of points) drawTerrain(ctx, world, point, camera, options.showGrid ?? false);
  for (const point of points) drawTileOverlays(ctx, world, point, camera, options.showZones ?? false, options.zoneFocus ?? null);
  const sortedEntities = [...world.entities].sort((a, b) => (a.tile.x + a.tile.y) - (b.tile.x + b.tile.y));
  const canvasHeight = ctx.canvas.clientHeight || ctx.canvas.height;
  const drawEntities = (target: CanvasRenderingContext2D, entities: EntityState[]) => {
    for (const entity of entities) {
      const center = tileCenter(entity.tile, camera, surfaceElevation(world, entity.tile));
      const focus = miniatureFocus(center.y, canvasHeight);
      target.save(); target.globalAlpha = .82 + focus * .18;
      drawBuilding(target, entity, world, camera, powerAnalysis);
      target.restore();
    }
  };
  const farEntities = sortedEntities.filter(entity => tileCenter(entity.tile, camera, surfaceElevation(world, entity.tile)).y / canvasHeight < .28);
  const nearEntities = sortedEntities.filter(entity => tileCenter(entity.tile, camera, surfaceElevation(world, entity.tile)).y / canvasHeight > .78);
  const focusEntities = sortedEntities.filter(entity => !farEntities.includes(entity) && !nearEntities.includes(entity));
  const createLayer = () => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas'); canvas.width = ctx.canvas.width; canvas.height = ctx.canvas.height;
    const layer = canvas.getContext('2d')!;
    const dpr = ctx.canvas.width / Math.max(1, ctx.canvas.clientWidth || ctx.canvas.width);
    layer.setTransform(dpr, 0, 0, dpr, 0, 0); layer.imageSmoothingEnabled = false;
    return { canvas, layer };
  };
  const farLayer = farEntities.length ? createLayer() : null;
  if (farLayer) {
    drawEntities(farLayer.layer, farEntities);
    ctx.save(); ctx.filter = 'blur(.75px)'; ctx.globalAlpha = .86; ctx.drawImage(farLayer.canvas, 0, 0, ctx.canvas.clientWidth || ctx.canvas.width, canvasHeight); ctx.restore();
  } else drawEntities(ctx, farEntities);
  drawEntities(ctx, focusEntities);
  const nearLayer = nearEntities.length ? createLayer() : null;
  if (nearLayer) {
    drawEntities(nearLayer.layer, nearEntities);
    ctx.save(); ctx.filter = 'blur(.5px)'; ctx.globalAlpha = .94; ctx.drawImage(nearLayer.canvas, 0, 0, ctx.canvas.clientWidth || ctx.canvas.width, canvasHeight); ctx.restore();
  } else drawEntities(ctx, nearEntities);
  // Strict painter contract: roads < rails < powerlines < buildings. Never
  // repaint a surface right-of-way after entity massing, or it will climb
  // across roofs/facades and read as a screen-facing billboard.
  drawNightAtmosphere(ctx);
  // Suspension landmarks require a post-atmosphere structural pass: otherwise
  // dark grass, dark water, approaches, and the span collapse into one field.
  for (const point of points) {
    const tile = world.tiles[indexOf(point, world.width)];
    if (tile.bridge === 'suspension') drawBridge(ctx, world, point, camera, tile.bridge, roadNeighborMask(world, point));
  }
  drawSuspensionAnchorOverlays(ctx, points, world, camera);
  drawSuspensionWaterGlints(ctx, points, world, camera);
  if (options.showWater) drawWaterNetworkOverlay(ctx, points, world, camera);
  else for (const group of unpoweredZoneGroups(world)) if (group.tiles.some(point => isVisible(ctx, point, camera))) drawUnpoweredWarning(ctx, group.tiles, world, camera);
  const modalOpen = typeof document !== 'undefined' && Boolean(document.querySelector('dialog[open], [role="dialog"]:not([hidden])'));
  if (!modalOpen) for (const marker of emergencyBuildingMarkers(world)) {
    const entity = world.entities.find(candidate => candidate.id === marker.entityId);
    if (entity && isVisible(ctx, marker.point, camera)) drawEmergencyIcon(ctx, entity, marker.kind, marker.buildingName, world, camera);
  }
  renderCityInteraction(ctx, world, camera, options);
};

export class IsoCanvasRenderer {
  constructor(private readonly context: CanvasRenderingContext2D) { this.context.imageSmoothingEnabled = false; }
  render(world: WorldState, camera: IsoCamera, options?: RenderOptions) { renderCity(this.context, world, camera, options); }
}
