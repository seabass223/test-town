import type { ScreenPoint } from '../core/contracts';

export interface SurfaceQuad {
  top: ScreenPoint;
  right: ScreenPoint;
  bottom: ScreenPoint;
  left: ScreenPoint;
}

export type ProjectedQuad = readonly [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint];
export interface RailSurfaceArm {
  bit: number;
  end: ScreenPoint;
  deck: ProjectedQuad;
  rails: readonly [ProjectedQuad, ProjectedQuad];
  edges: readonly [ProjectedQuad, ProjectedQuad];
  sleepers: readonly ProjectedQuad[];
}

interface PlanePoint { u: number; v: number; }
const CENTER: PlanePoint = { u: .5, v: .5 };
const ENDPOINTS: readonly [number, PlanePoint, keyof SurfaceQuad][] = [
  [1, { u: 0, v: 0 }, 'top'],
  [2, { u: 1, v: 0 }, 'right'],
  [4, { u: 1, v: 1 }, 'bottom'],
  [8, { u: 0, v: 1 }, 'left'],
];

/** Affine projection from a unit world tile to its canonical isometric surface quad. */
export const projectPlanePoint = (corners: SurfaceQuad, point: PlanePoint): ScreenPoint => ({
  x: corners.top.x + (corners.right.x - corners.top.x) * point.u + (corners.left.x - corners.top.x) * point.v,
  y: corners.top.y + (corners.right.y - corners.top.y) * point.u + (corners.left.y - corners.top.y) * point.v,
});

const shifted = (point: PlanePoint, perpendicular: PlanePoint, amount: number): PlanePoint => ({ u: point.u + perpendicular.u * amount, v: point.v + perpendicular.v * amount });
const strip = (corners: SurfaceQuad, start: PlanePoint, end: PlanePoint, halfWidth: number): ProjectedQuad => {
  const du = end.u - start.u; const dv = end.v - start.v; const length = Math.hypot(du, dv) || 1;
  const perpendicular = { u: -dv / length, v: du / length };
  return [
    projectPlanePoint(corners, shifted(start, perpendicular, -halfWidth)),
    projectPlanePoint(corners, shifted(end, perpendicular, -halfWidth)),
    projectPlanePoint(corners, shifted(end, perpendicular, halfWidth)),
    projectPlanePoint(corners, shifted(start, perpendicular, halfWidth)),
  ];
};
const lerp = (start: PlanePoint, end: PlanePoint, amount: number): PlanePoint => ({ u: start.u + (end.u - start.u) * amount, v: start.v + (end.v - start.v) * amount });

/**
 * Track surfaces authored in tile-plane coordinates and projected through the
 * canonical surface quad. Width therefore foreshortens with the tile plane;
 * it never behaves like a camera-facing, constant-screen-width billboard.
 */
export const railSurfaceGeometry = (corners: SurfaceQuad, mask: number): RailSurfaceArm[] => {
  const selected = ENDPOINTS.filter(([bit]) => Boolean(mask & bit));
  const routes = selected.length ? selected : ENDPOINTS.filter(([bit]) => bit === 2 || bit === 8);
  return routes.map(([bit, end, corner]) => {
    const du = end.u - CENTER.u; const dv = end.v - CENTER.v; const length = Math.hypot(du, dv) || 1;
    const perpendicular = { u: -dv / length, v: du / length };
    const routeAt = (offset: number, amount: number): PlanePoint => shifted(lerp(CENTER, end, amount), perpendicular, offset);
    const rails = [-.055, .055].map(offset => strip(corners, routeAt(offset, 0), routeAt(offset, 1), .018)) as unknown as [ProjectedQuad, ProjectedQuad];
    const edges = [-.145, .145].map(offset => strip(corners, routeAt(offset, 0), routeAt(offset, 1), .012)) as unknown as [ProjectedQuad, ProjectedQuad];
    const sleepers = [.12, .3, .48, .66, .84].map(amount => {
      const center = lerp(CENTER, end, amount);
      return strip(corners, shifted(center, perpendicular, -.12), shifted(center, perpendicular, .12), .018);
    });
    return { bit, end: corners[corner], deck: strip(corners, CENTER, end, .16), rails, edges, sleepers };
  });
};
