export interface Point {
  x: number;
  y: number;
}

/** Placement of the pose silhouette, in points from its default centered position. */
export interface PoseGuideTransform {
  x: number;
  y: number;
  scale: number;
}

export interface TouchFrame {
  count: number;
  x: number;
  y: number;
  spread: number;
}

export interface PoseGuideSnap {
  anchor: Point;
  xTargets: readonly number[];
  yTargets: readonly number[];
  homeAxis: 'x' | 'y';
}

export const DEFAULT_POSE_GUIDE_TRANSFORM: PoseGuideTransform = { x: 0, y: 0, scale: 1 };

const MIN_SCALE = 0.5;
const MAX_SCALE = 2;
const SNAP_DISTANCE = 12;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function getPoseAnchor(
  eyes: readonly [number, number],
  side: number,
  mirrored: boolean,
  orientation: 'portrait' | 'landscape-left' | 'landscape-right' | 'portrait-upside-down'
): Point {
  const x = (mirrored ? 0.5 - eyes[0] : eyes[0] - 0.5) * side;
  const y = (eyes[1] - 0.5) * side;
  // Adding 0 normalizes -0 produced by negating 0.
  switch (orientation) {
    case 'portrait':
      return { x: x + 0, y: y + 0 };
    case 'landscape-left':
      return { x: -y + 0, y: x + 0 };
    case 'landscape-right':
      return { x: y + 0, y: -x + 0 };
    case 'portrait-upside-down':
      return { x: -x + 0, y: -y + 0 };
  }
}

/** One finger reports its position; two report their midpoint and distance. */
export function readTouches(
  touches: ReadonlyArray<{ pageX: number; pageY: number }>
): TouchFrame | null {
  const [a, b] = touches;
  if (!a) return null;
  if (!b) return { count: 1, x: a.pageX, y: a.pageY, spread: 0 };
  return {
    count: 2,
    x: (a.pageX + b.pageX) / 2,
    y: (a.pageY + b.pageY) / 2,
    spread: Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY)
  };
}

export function stepPoseGuideTransform(
  current: PoseGuideTransform,
  prev: TouchFrame,
  next: TouchFrame,
  size: { width: number; height: number },
  anchor: Point
): PoseGuideTransform {
  // Adding or lifting a finger moves the midpoint; skip that frame so the silhouette never jumps.
  if (prev.count !== next.count) return current;
  const ratio = prev.spread > 0 && next.spread > 0 ? next.spread / prev.spread : 1;
  const scale = clamp(current.scale * ratio, MIN_SCALE, MAX_SCALE);
  const scaleDelta = scale - current.scale;
  // Keep the anchor stationary while pinching, and keep the center inside the viewfinder.
  return {
    x: clamp(current.x + next.x - prev.x - anchor.x * scaleDelta, -size.width / 2, size.width / 2),
    y: clamp(current.y + next.y - prev.y - anchor.y * scaleDelta, -size.height / 2, size.height / 2),
    scale
  };
}

function snapAxis(
  value: number,
  offset: number,
  targets: readonly number[],
  allowHome: boolean
): { value: number; index: number } {
  let bestValue = value;
  let bestIndex = -1;
  let bestDist = Infinity;

  if (allowHome) {
    const homeDist = Math.abs(value);
    if (homeDist <= SNAP_DISTANCE) {
      bestValue = 0;
      bestIndex = 0;
      bestDist = homeDist;
    }
  }

  const anchorPos = value + offset;
  for (let i = 0; i < targets.length; i++) {
    const d = Math.abs(anchorPos - targets[i]);
    if (d <= SNAP_DISTANCE && d < bestDist) {
      bestDist = d;
      bestValue = targets[i] - offset;
      bestIndex = i + 1;
    }
  }

  return { value: bestValue, index: bestIndex };
}

export function snapPoseGuideTransform(
  raw: PoseGuideTransform,
  snap: PoseGuideSnap
): { transform: PoseGuideTransform; xIndex: number; yIndex: number } {
  const x = snapAxis(raw.x, snap.anchor.x * raw.scale, snap.xTargets, snap.homeAxis === 'x');
  const y = snapAxis(raw.y, snap.anchor.y * raw.scale, snap.yTargets, snap.homeAxis === 'y');
  return {
    transform: { x: x.value, y: y.value, scale: raw.scale },
    xIndex: x.index,
    yIndex: y.index
  };
}
