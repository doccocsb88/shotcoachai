import type {
  ActiveCompositionGuideId,
  CompositionGeometry,
  CompositionGuideId,
  CompositionPoint
} from './compositionGuides';

/** Upright, display-mirrored, top-left origin, normalized 0..1 to the visible viewfinder. */
export interface CameraSubject {
  kind: 'face' | 'body';
  x: number;
  y: number;
  w: number;
  h: number;
}

/** `y: null` means a vertical line: only the horizontal position has to match. */
export interface LockTarget {
  x: number;
  y: number | null;
}

export type LockStatus = 'idle' | 'near' | 'locked';

export interface LockState {
  status: LockStatus;
  targetIndex: number;
  enterSince: number | null;
  enterSamples: number;
  exitSince: number | null;
}

export interface GuideSuggestion {
  guide: ActiveCompositionGuideId;
  variant: number;
}

export const IDLE_LOCK: LockState = {
  status: 'idle',
  targetIndex: -1,
  enterSince: null,
  enterSamples: 0,
  exitSince: null
};

/** No subject event for this long means the subject is gone. */
export const SUBJECT_LOST_MS = 600;

// Fractions of the viewfinder's short edge. Starting values, not yet tuned on a device.
const NEAR_RADIUS = 0.1;
const LOCK_RADIUS = 0.05;
const UNLOCK_RADIUS = 0.08;
const ENTER_MS = 300;
const ENTER_SAMPLES = 3;
const EXIT_MS = 250;
const SMOOTHING_MS = 120;
// A body fills far more of the frame than its face does at the same distance.
const SMALL_SUBJECT_AREA: Record<CameraSubject['kind'], number> = { face: 0.005, body: 0.05 };

// Guides whose points are real placement goals; on the others the dots are decorative.
const POINT_GUIDES: ReadonlySet<CompositionGuideId> = new Set<CompositionGuideId>([
  'thirds',
  'phi_grid',
  'golden_spiral',
  'golden_triangle',
  'negative_space',
  'center_cross',
  'circle'
]);

export function getLockTargets(
  guide: CompositionGuideId,
  geometry: CompositionGeometry
): LockTarget[] {
  if (guide === 'thirds_v' || guide === 'center_v') {
    return geometry.lines.map(line => ({ x: line.x1, y: null }));
  }
  if (!POINT_GUIDES.has(guide)) return [];
  return geometry.points.map(point => ({ x: point.cx, y: point.cy }));
}

export interface SubjectAnchor {
  x: number;
  y: number;
  /** Subject area as a fraction of the viewfinder. */
  area: number;
  kind: CameraSubject['kind'];
}

/**
 * Faces win over bodies; several faces of similar size share one area-weighted center.
 * shortcut: a body anchors near the head assuming upright framing; pass the device
 * orientation in when landscape shots without a visible face matter.
 */
export function pickAnchor(subjects: readonly CameraSubject[]): SubjectAnchor | null {
  const visible = subjects.filter(s => {
    const cx = s.x + s.w / 2;
    const cy = s.y + s.h / 2;
    return s.w > 0 && s.h > 0 && cx >= 0 && cx <= 1 && cy >= 0 && cy <= 1;
  });
  const faces = visible.filter(s => s.kind === 'face');
  const pool = faces.length > 0 ? faces : visible;
  if (pool.length === 0) return null;

  const largest = Math.max(...pool.map(s => s.w * s.h));
  let x = 0;
  let y = 0;
  let area = 0;
  for (const s of pool) {
    const a = s.w * s.h;
    if (a < largest * 0.4) continue; // background people
    x += (s.x + s.w / 2) * a;
    y += (s.y + s.h * (s.kind === 'body' ? 0.2 : 0.5)) * a;
    area += a;
  }
  return { x: x / area, y: y / area, area, kind: faces.length > 0 ? 'face' : 'body' };
}

/** Time-based, so the result does not depend on the native sample rate. */
export function smoothPoint(
  prev: CompositionPoint | null,
  next: CompositionPoint,
  elapsedMs: number
): CompositionPoint {
  if (!prev || elapsedMs > SUBJECT_LOST_MS) return next;
  const k = 1 - Math.exp(-Math.max(0, elapsedMs) / SMOOTHING_MS);
  return { cx: prev.cx + (next.cx - prev.cx) * k, cy: prev.cy + (next.cy - prev.cy) * k };
}

function distance(anchor: CompositionPoint, target: LockTarget): number {
  return Math.hypot(anchor.cx - target.x, target.y === null ? 0 : anchor.cy - target.y);
}

export function stepLock(
  state: LockState,
  anchor: CompositionPoint,
  targets: readonly LockTarget[],
  shortEdge: number,
  now: number
): LockState {
  if (targets.length === 0 || shortEdge <= 0) return IDLE_LOCK;

  if (state.status === 'locked' && targets[state.targetIndex]) {
    if (distance(anchor, targets[state.targetIndex]) / shortEdge <= UNLOCK_RADIUS) {
      return state.exitSince === null ? state : { ...state, exitSince: null };
    }
    const exitSince = state.exitSince ?? now;
    if (now - exitSince < EXIT_MS) return { ...state, exitSince };
  }

  let targetIndex = 0;
  targets.forEach((target, index) => {
    if (distance(anchor, target) < distance(anchor, targets[targetIndex])) targetIndex = index;
  });
  const d = distance(anchor, targets[targetIndex]) / shortEdge;
  if (d >= NEAR_RADIUS) return IDLE_LOCK;
  if (d >= LOCK_RADIUS) return { ...IDLE_LOCK, status: 'near', targetIndex };

  const continuing = state.targetIndex === targetIndex && state.enterSince !== null;
  const enterSince = continuing ? (state.enterSince as number) : now;
  const enterSamples = continuing ? state.enterSamples + 1 : 1;
  const locked = now - enterSince >= ENTER_MS && enterSamples >= ENTER_SAMPLES;
  return {
    status: locked ? 'locked' : 'near',
    targetIndex,
    enterSince,
    enterSamples,
    exitSince: null
  };
}

/**
 * A small subject in the upper half suits the flipped negative-space guide. The unflipped one
 * (point at 80% height) is never suggested because the shutter deck covers it.
 */
export function suggestGuide(anchor: SubjectAnchor): GuideSuggestion {
  return anchor.area < SMALL_SUBJECT_AREA[anchor.kind] && anchor.y < 0.5
    ? { guide: 'negative_space', variant: 1 }
    : { guide: 'thirds', variant: 0 };
}
