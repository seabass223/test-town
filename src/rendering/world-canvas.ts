import type { GridPoint, ToolKind, WorldState, ZoneKind } from '../core/contracts';
import type { IsoCamera } from '../world/coordinates';
import { appendOrthogonalRoute, dragModeForTool, lineBetweenTiles, pointerToTile, rectangleBetweenTiles, summarizeRouteProjection, type RouteToolKind } from '../editor/interaction';
import { validatePlacement } from '../editor/tools';
import { prepareRoadRoute } from '../editor/bridges';
import { renderCity, renderCityInteraction } from './renderer';
import { StaticSceneCacheState } from './render-cache';

const zoneTool = (tool: ToolKind): tool is ZoneKind => tool === 'residential' || tool === 'commercial' || tool === 'industrial';
type RouteTool = RouteToolKind;
const routeTool = (tool: ToolKind): tool is RouteTool => tool === 'road' || tool === 'power' || tool === 'water';

export class WorldCanvas {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private hover: GridPoint | null = null;
  private selected: GridPoint | null = null;
  private currentTool: ToolKind = 'select';
  private marqueeStart: GridPoint | null = null;
  private marqueeEnd: GridPoint | null = null;
  private marqueeTool: ZoneKind | null = null;
  private paintPointerId: number | null = null;
  private paintLast: GridPoint | null = null;
  private routePointerId: number | null = null;
  private routePoints: GridPoint[] = [];
  private routeTool: RouteTool | null = null;
  private authorizationRoute: { points: GridPoint[]; bridgeTiles: GridPoint[] } | null = null;
  private keyboardPreview: { cursor: GridPoint; points: GridPoint[] } | null = null;
  private readonly paintedTiles = new Set<string>();
  private suppressClick = false;
  private readonly sceneCanvas = document.createElement('canvas');
  private readonly sceneContext = this.sceneCanvas.getContext('2d')!;
  private readonly sceneCache = new StaticSceneCacheState();
  private readonly atlasReady = () => { this.invalidateScene(); this.onDirty(); };

  constructor(
    private readonly world: WorldState,
    private readonly camera: IsoCamera,
    private readonly onTile: (point: GridPoint) => void,
    private readonly onDirty: () => void = () => undefined,
    private readonly onMarquee: (points: GridPoint[], tool: ZoneKind) => void = () => undefined,
    private readonly onRoute: (points: GridPoint[], tool: RouteTool) => void = () => undefined,
    private readonly onRoutePreview: (preview: { tool: RouteTool; tileCount: number; cost: number } | null) => void = () => undefined,
  ) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'world-canvas';
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute('aria-label', 'City construction map. Use arrow keys to move the tile cursor, Shift plus arrows to extend a route or zone, Enter to apply the selected tool, and Escape to cancel a selection.');
    this.ctx = this.canvas.getContext('2d')!;
    this.canvas.addEventListener('mousemove', event => this.move(event));
    // Pointer capture during right/middle-button panning can suppress or
    // retarget mousemove in some browsers. Keep the hover raycast alive from
    // the captured pointer stream as well.
    this.canvas.addEventListener('pointermove', event => this.move(event));
    this.canvas.addEventListener('mouseleave', () => {
      delete this.canvas.dataset.hover;
      if (!this.marqueeStart && this.hover) { this.hover = null; this.onDirty(); }
    });
    this.canvas.addEventListener('pointerdown', event => this.beginPointer(event));
    this.canvas.addEventListener('pointerup', event => this.commitPointer(event));
    this.canvas.addEventListener('pointercancel', event => this.cancelPointer(event));
    this.canvas.addEventListener('click', () => {
      if (this.suppressClick) { this.suppressClick = false; return; }
      if (this.hover) { this.invalidateScene(); this.onTile(this.hover); }
    });
    globalThis.addEventListener('road-atlas-ready', this.atlasReady);
    globalThis.addEventListener('terrain-atlas-ready', this.atlasReady);
  }

  private eventTile(event: MouseEvent) {
    const rect = this.canvas.getBoundingClientRect();
    // getBoundingClientRect() tracks the temporary visual pan transform, so
    // its local coordinates remain aligned with the scene under the pointer.
    return pointerToTile({ x: event.clientX - rect.left, y: event.clientY - rect.top }, this.camera, this.world);
  }

  private move(event: MouseEvent) {
    const next = this.eventTile(event);
    // Pointer interaction exits keyboard-preview mode. Without this, the
    // canvas focus created by a click can leave its center cursor rendered as
    // though it were the live mouse hover.
    this.keyboardPreview = null;
    this.canvas.dataset.hover = `${next.x},${next.y}`;
    const changed = !this.hover || next.x !== this.hover.x || next.y !== this.hover.y;
    this.hover = next;
    if (this.marqueeStart && changed) this.marqueeEnd = next;
    if (this.routePointerId !== null && changed) { this.routePoints = appendOrthogonalRoute(this.routePoints, next); this.updateRoutePreview(); }
    if (this.paintLast && changed) this.paintTo(next);
    if (changed) this.onDirty();
  }

  private beginPointer(event: PointerEvent) {
    if (event.button !== 0 || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
    const point = this.eventTile(event);
    this.keyboardPreview = null;
    this.hover = point;
    const mode = dragModeForTool(this.currentTool);
    if (mode === 'marquee' && zoneTool(this.currentTool)) {
      this.marqueeStart = point; this.marqueeEnd = point; this.marqueeTool = this.currentTool;
      this.suppressClick = true; this.canvas.setPointerCapture(event.pointerId); this.onDirty();
    } else if (mode === 'route' && routeTool(this.currentTool)) {
      this.routePointerId = event.pointerId; this.routePoints = [point]; this.routeTool = this.currentTool;
      this.suppressClick = true; this.canvas.setPointerCapture(event.pointerId); this.updateRoutePreview(); this.onDirty();
    } else if (mode === 'paint') {
      this.paintPointerId = event.pointerId; this.paintLast = point; this.paintedTiles.clear();
      this.suppressClick = true; this.canvas.setPointerCapture(event.pointerId); this.paintTo(point); this.onDirty();
    }
  }

  private paintTo(next: GridPoint) {
    const from = this.paintLast ?? next;
    for (const point of lineBetweenTiles(from, next)) {
      const key = `${point.x},${point.y}`;
      if (this.paintedTiles.has(key)) continue;
      this.paintedTiles.add(key); this.invalidateScene(); this.onTile(point);
    }
    this.paintLast = next;
  }

  private commitPointer(event: PointerEvent) {
    if (this.marqueeStart && this.marqueeEnd && this.marqueeTool) {
      const points = rectangleBetweenTiles(this.marqueeStart, this.marqueeEnd), tool = this.marqueeTool;
      this.cancelMarquee(); this.releasePointer(event.pointerId); this.invalidateScene(); this.onMarquee(points, tool); return;
    }
    if (this.routePointerId === event.pointerId && this.routeTool) {
      const points = [...this.routePoints]; const tool = this.routeTool;
      this.clearRoute(); this.releasePointer(event.pointerId); this.invalidateScene(); this.onRoute(points, tool); return;
    }
    if (this.paintPointerId === event.pointerId) { this.paintPointerId = null; this.paintLast = null; this.paintedTiles.clear(); this.releasePointer(event.pointerId); this.onDirty(); }
  }

  private cancelPointer(event: PointerEvent) {
    this.cancelMarquee();
    if (this.routePointerId === event.pointerId) this.clearRoute();
    if (this.paintPointerId === event.pointerId) { this.paintPointerId = null; this.paintLast = null; this.paintedTiles.clear(); }
    this.suppressClick = false; this.releasePointer(event.pointerId); this.onDirty();
  }

  private releasePointer(pointerId: number) {
    if (this.canvas.hasPointerCapture(pointerId)) this.canvas.releasePointerCapture(pointerId);
  }

  private cancelMarquee() {
    this.marqueeStart = null;
    this.marqueeEnd = null;
    this.marqueeTool = null;
    this.onDirty();
  }

  private clearRoute() {
    this.routePointerId = null;
    this.routePoints = [];
    this.routeTool = null;
    this.onRoutePreview(null);
    this.onDirty();
  }

  private updateRoutePreview() {
    if (!this.routeTool) { this.onRoutePreview(null); return; }
    this.onRoutePreview({ tool: this.routeTool, ...summarizeRouteProjection(this.world, this.routePoints, this.routeTool) });
  }

  resize() {
    const dpr = globalThis.devicePixelRatio || 1;
    this.canvas.width = Math.max(1, this.canvas.clientWidth * dpr);
    this.canvas.height = Math.max(1, this.canvas.clientHeight * dpr);
    this.sceneCanvas.width = this.canvas.width;
    this.sceneCanvas.height = this.canvas.height;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.sceneCache.invalidate();
  }

  invalidateScene() { this.sceneCache.invalidate(); }

  setSelected(point: GridPoint | null) {
    this.selected = point ? { ...point } : null;
    this.onDirty();
  }

  setBridgeAuthorizationPreview(points: readonly GridPoint[], bridgeTiles: readonly GridPoint[]) {
    this.authorizationRoute = points.length ? {
      points: points.map(point => ({ ...point })),
      bridgeTiles: bridgeTiles.map(point => ({ ...point })),
    } : null;
    this.onDirty();
  }

  setKeyboardPreview(cursor: GridPoint | null, points: readonly GridPoint[] = []) {
    this.keyboardPreview = cursor ? { cursor: { ...cursor }, points: points.map(point => ({ ...point })) } : null;
    this.onDirty();
  }

  draw(tool: ToolKind, overlay: string) {
    this.currentTool = tool;
    const focus = zoneTool(tool) ? tool : null;
    const zonePoints = this.marqueeStart && this.marqueeEnd && this.marqueeTool
      ? rectangleBetweenTiles(this.marqueeStart, this.marqueeEnd).map(point => ({ point, valid: validatePlacement(this.world, point, this.marqueeTool!).valid }))
      : [];
    const keyboardPoints = this.keyboardPreview?.points ?? [];
    const previewTool = this.routeTool ?? (this.authorizationRoute ? 'road' : keyboardPoints.length && routeTool(tool) ? tool : null);
    const previewPoints = this.routeTool ? this.routePoints : (this.authorizationRoute?.points ?? (previewTool ? keyboardPoints : []));
    const routeColor = previewTool === 'power' ? '#f2d65c' : previewTool === 'water' ? '#45d7e8' : '#edf2c6';
    const roadPlan = previewTool === 'road' ? prepareRoadRoute(this.world, previewPoints) : null;
    const previewBridgeTiles = roadPlan?.bridgeTiles ?? this.authorizationRoute?.bridgeTiles ?? [];
    const bridgeKeys = new Set(previewBridgeTiles.map(point => `${point.x},${point.y}`));
    const routePoints = previewTool ? previewPoints.map(point => ({
      point,
      valid: this.authorizationRoute ? true : previewTool === 'road' ? Boolean(roadPlan?.valid) : validatePlacement(this.world, point, previewTool).valid,
      color: bridgeKeys.has(`${point.x},${point.y}`) ? '#ff6848' : routeColor,
    })) : [];
    const keyboardMarquee = !previewTool && keyboardPoints.length > 1
      ? keyboardPoints.map(point => ({ point, valid: validatePlacement(this.world, point, tool).valid }))
      : [];
    const points = routePoints.length ? routePoints : zonePoints.length ? zonePoints : keyboardMarquee;
    const mode = `${overlay}:${focus ?? ''}`;
    const interaction = {
      // A focused canvas gets a keyboard cursor at the map center. A live
      // pointer hover must take precedence over that cursor, otherwise the
      // first click focuses the canvas and visually pins the highlight there.
      hover: points.length ? null : (this.hover ?? this.keyboardPreview?.cursor),
      selected: this.selected,
      previewTile: this.hover ?? this.keyboardPreview?.cursor,
      previewTool: tool,
      marquee: points,
    };
    if (this.sceneCache.shouldRender(mode)) {
      renderCity(this.ctx, this.world, this.camera, {
        showGrid: overlay === 'grid',
        showZones: overlay === 'zones' || focus !== null,
        showWater: overlay === 'water',
        zoneFocus: focus,
      });
      this.sceneContext.setTransform(1, 0, 0, 1, 0, 0);
      this.sceneContext.clearRect(0, 0, this.sceneCanvas.width, this.sceneCanvas.height);
      this.sceneContext.drawImage(this.canvas, 0, 0);
    } else {
      this.ctx.save();
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.globalCompositeOperation = 'copy';
      this.ctx.drawImage(this.sceneCanvas, 0, 0);
      this.ctx.restore();
    }
    renderCityInteraction(this.ctx, this.world, this.camera, interaction);
  }
}
