export type CompositionGuideCategory = 'all' | 'grids' | 'symmetry' | 'lines' | 'shapes';

export type CompositionGuideId =
  | 'off'
  | 'thirds'
  | 'phi_grid'
  | 'golden_spiral'
  | 'thirds_h'
  | 'thirds_v'
  | 'center_cross'
  | 'center_v'
  | 'center_h'
  | 'frame'
  | 'negative_space'
  | 'leading_lines'
  | 'diagonal'
  | 'diagonal_cross'
  | 'radial'
  | 's_curve'
  | 'triangle'
  | 'golden_triangle'
  | 'l_frame'
  | 'circle';

export type ActiveCompositionGuideId = Exclude<CompositionGuideId, 'off'>;

export interface CompositionGuideSpec {
  id: CompositionGuideId;
  label: string;
  title: string;
  hint: string;
  category: Exclude<CompositionGuideCategory, 'all'>;
  variantCount: number;
  flipAxes?: 'x' | 'y' | 'xy';
}

export interface CompositionLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  subtle?: boolean;
}

export interface CompositionCircle {
  cx: number;
  cy: number;
  r: number;
}

export interface CompositionPath {
  d: string;
}

export interface CompositionPoint {
  cx: number;
  cy: number;
}

export interface CompositionGeometry {
  lines: CompositionLine[];
  circles: CompositionCircle[];
  paths: CompositionPath[];
  points: CompositionPoint[];
}

export const COMPOSITION_GUIDE_CATEGORIES: ReadonlyArray<{
  id: CompositionGuideCategory;
  label: string;
}> = [
  { id: 'all', label: 'All' },
  { id: 'grids', label: 'Grids' },
  { id: 'symmetry', label: 'Symmetry' },
  { id: 'lines', label: 'Lines' },
  { id: 'shapes', label: 'Shapes' }
];

export const COMPOSITION_GUIDES: readonly CompositionGuideSpec[] = [
  {
    id: 'off',
    label: 'Off',
    title: 'Guide Off',
    hint: 'Clean viewfinder with no overlay',
    category: 'grids',
    variantCount: 1
  },
  // Grids & Ratios
  {
    id: 'thirds',
    label: 'Thirds',
    title: 'Rule of Thirds',
    hint: 'Place key subjects on the 4 power points',
    category: 'grids',
    variantCount: 1
  },
  {
    id: 'phi_grid',
    label: 'Phi Grid',
    title: 'Golden Ratio (Phi)',
    hint: 'Tighter 38.2 / 61.8 balance for portraits',
    category: 'grids',
    variantCount: 1
  },
  {
    id: 'golden_spiral',
    label: 'Spiral',
    title: 'Golden Spiral',
    hint: 'Tap again to rotate the spiral eye',
    category: 'grids',
    variantCount: 4,
    flipAxes: 'xy'
  },
  {
    id: 'thirds_h',
    label: 'Thirds H',
    title: 'Horizontal Thirds',
    hint: 'Align horizon on the upper or lower line',
    category: 'grids',
    variantCount: 1
  },
  {
    id: 'thirds_v',
    label: 'Thirds V',
    title: 'Vertical Thirds',
    hint: 'Balance tall subjects along the vertical thirds',
    category: 'grids',
    variantCount: 1
  },
  // Symmetry & Framing
  {
    id: 'center_cross',
    label: 'Centered',
    title: 'Centered (+)',
    hint: 'Bullseye balance for hero subjects & horizons',
    category: 'symmetry',
    variantCount: 1
  },
  {
    id: 'center_v',
    label: 'Split V',
    title: 'Vertical Symmetry',
    hint: 'Mirror architecture or subjects left and right',
    category: 'symmetry',
    variantCount: 1
  },
  {
    id: 'center_h',
    label: 'Horizon',
    title: 'Reflection Horizon',
    hint: 'Ideal for calm lakes and mirror reflections',
    category: 'symmetry',
    variantCount: 1
  },
  {
    id: 'frame',
    label: 'Frame',
    title: 'Frame in Frame',
    hint: 'Use doorways, arches, or windows to enclose',
    category: 'symmetry',
    variantCount: 1
  },
  {
    id: 'negative_space',
    label: 'Neg. Space',
    title: 'Negative Space',
    hint: 'Tap again to flip open breathing room',
    category: 'symmetry',
    variantCount: 2,
    flipAxes: 'y'
  },
  // Lines & Flow
  {
    id: 'leading_lines',
    label: 'Leading',
    title: 'Leading Lines',
    hint: 'Tap again to flip vanishing direction',
    category: 'lines',
    variantCount: 2,
    flipAxes: 'y'
  },
  {
    id: 'diagonal',
    label: 'Diagonal',
    title: 'Single Diagonal',
    hint: 'Tap again to flip diagonal slope',
    category: 'lines',
    variantCount: 2,
    flipAxes: 'x'
  },
  {
    id: 'diagonal_cross',
    label: 'Cross (X)',
    title: 'Diagonal Cross',
    hint: 'Align bridges, cables, or dynamic corners',
    category: 'lines',
    variantCount: 1
  },
  {
    id: 'radial',
    label: 'Radial',
    title: 'Radiating Center',
    hint: 'Converge depth lines straight into center',
    category: 'lines',
    variantCount: 1
  },
  {
    id: 's_curve',
    label: 'S-Curve',
    title: 'S-Curve Flow',
    hint: 'Tap again to flip curve direction',
    category: 'lines',
    variantCount: 2,
    flipAxes: 'x'
  },
  // Shapes & Classic Forms
  {
    id: 'triangle',
    label: 'Triangle',
    title: 'Classic Triangle',
    hint: 'Stable pyramid framing for poses & peaks',
    category: 'shapes',
    variantCount: 1
  },
  {
    id: 'golden_triangle',
    label: 'Golden △',
    title: 'Golden Triangle',
    hint: 'Tap again to flip diagonal energy',
    category: 'shapes',
    variantCount: 2,
    flipAxes: 'x'
  },
  {
    id: 'l_frame',
    label: 'L-Frame',
    title: 'L-Frame Anchor',
    hint: 'Tap again to rotate the L corner',
    category: 'shapes',
    variantCount: 4,
    flipAxes: 'xy'
  },
  {
    id: 'circle',
    label: 'Circle',
    title: 'Circle Focus',
    hint: 'Isolate faces, dishes, or round openings',
    category: 'shapes',
    variantCount: 1
  }
];

export const ACTIVE_COMPOSITION_GUIDES: readonly (CompositionGuideSpec & {
  id: ActiveCompositionGuideId;
})[] = COMPOSITION_GUIDES.filter(
  (spec): spec is CompositionGuideSpec & { id: ActiveCompositionGuideId } =>
    spec.id !== 'off'
);

const GUIDE_MAP: Record<CompositionGuideId, CompositionGuideSpec> = COMPOSITION_GUIDES.reduce(
  (acc, spec) => {
    acc[spec.id] = spec;
    return acc;
  },
  {} as Record<CompositionGuideId, CompositionGuideSpec>
);

export function isValidCompositionGuideId(value: unknown): value is CompositionGuideId {
  return typeof value === 'string' && value in GUIDE_MAP;
}

export function getCompositionGuideSpec(id: CompositionGuideId): CompositionGuideSpec {
  return GUIDE_MAP[id] ?? GUIDE_MAP.thirds;
}

export function getCompositionVariantFlip(
  id: CompositionGuideId,
  variant = 0
): { flipX: boolean; flipY: boolean } {
  const spec = getCompositionGuideSpec(id);
  const safeVariant = Math.max(0, Math.trunc(variant));

  if (spec.flipAxes === 'xy') {
    const v = safeVariant % 4;
    return {
      flipX: v === 1 || v === 2,
      flipY: v === 2 || v === 3
    };
  }
  if (spec.flipAxes === 'y') {
    return { flipX: false, flipY: safeVariant % 2 === 1 };
  }
  if (spec.flipAxes === 'x') {
    return { flipX: safeVariant % 2 === 1, flipY: false };
  }
  return { flipX: false, flipY: false };
}

const PHI = 0.61803398875;
const PHI_INV = 1 - PHI;

function fmt(n: number): string {
  return n.toFixed(2);
}

function buildGoldenSpiral(
  w: number,
  h: number,
  variant: number,
  isThumbnail: boolean
): CompositionGeometry {
  const { flipX, flipY } = getCompositionVariantFlip('golden_spiral', variant);
  const tx = (x: number) => (flipX ? w - x : x);
  const ty = (y: number) => (flipY ? h - y : y);
  const sweep = flipX !== flipY ? 0 : 1;

  let left = 0;
  let top = 0;
  let right = w;
  let bottom = h;
  const lines: CompositionLine[] = [];
  let pathD = '';

  for (let step = 0; step < 8; step += 1) {
    const rw = right - left;
    const rh = bottom - top;
    const phase = step % 4;

    if (phase === 0) {
      const splitX = left + rw * PHI;
      if (!isThumbnail && step < 2) {
        lines.push({
          x1: tx(splitX),
          y1: ty(top),
          x2: tx(splitX),
          y2: ty(bottom),
          subtle: true
        });
      }
      const rx = splitX - left;
      const ry = rh;
      if (step === 0) {
        pathD = `M ${fmt(tx(left))} ${fmt(ty(bottom))}`;
      }
      pathD += ` A ${fmt(rx)} ${fmt(ry)} 0 0 ${sweep} ${fmt(tx(splitX))} ${fmt(ty(top))}`;
      left = splitX;
    } else if (phase === 1) {
      const splitY = top + rh * PHI;
      if (!isThumbnail && step < 2) {
        lines.push({
          x1: tx(left),
          y1: ty(splitY),
          x2: tx(right),
          y2: ty(splitY),
          subtle: true
        });
      }
      const rx = rw;
      const ry = splitY - top;
      pathD += ` A ${fmt(rx)} ${fmt(ry)} 0 0 ${sweep} ${fmt(tx(right))} ${fmt(ty(splitY))}`;
      top = splitY;
    } else if (phase === 2) {
      const splitX = right - rw * PHI;
      const rx = right - splitX;
      const ry = rh;
      pathD += ` A ${fmt(rx)} ${fmt(ry)} 0 0 ${sweep} ${fmt(tx(splitX))} ${fmt(ty(bottom))}`;
      right = splitX;
    } else {
      const splitY = bottom - rh * PHI;
      const rx = rw;
      const ry = bottom - splitY;
      pathD += ` A ${fmt(rx)} ${fmt(ry)} 0 0 ${sweep} ${fmt(tx(left))} ${fmt(ty(splitY))}`;
      bottom = splitY;
    }
  }

  return {
    lines,
    circles: [],
    paths: [{ d: pathD }],
    points: [{ cx: tx((left + right) / 2), cy: ty((top + bottom) / 2) }]
  };
}

export function buildCompositionGeometry(
  id: CompositionGuideId,
  width: number,
  height: number,
  variant = 0,
  options?: { isThumbnail?: boolean }
): CompositionGeometry {
  const isThumbnail = Boolean(options?.isThumbnail);
  const w = Math.max(1, width);
  const h = Math.max(1, height);

  switch (id) {
    case 'off':
      if (!isThumbnail) {
        return { lines: [], circles: [], paths: [], points: [] };
      }
      return {
        lines: [{ x1: 0.18 * w, y1: 0.82 * h, x2: 0.82 * w, y2: 0.18 * h }],
        circles: [],
        paths: [],
        points: []
      };

    case 'thirds': {
      const x1 = w / 3;
      const x2 = (2 * w) / 3;
      const y1 = h / 3;
      const y2 = (2 * h) / 3;
      return {
        lines: [
          { x1, y1: 0, x2: x1, y2: h },
          { x1: x2, y1: 0, x2: x2, y2: h },
          { x1: 0, y1, x2: w, y2: y1 },
          { x1: 0, y1: y2, x2: w, y2 }
        ],
        circles: [],
        paths: [],
        points: [
          { cx: x1, cy: y1 },
          { cx: x2, cy: y1 },
          { cx: x1, cy: y2 },
          { cx: x2, cy: y2 }
        ]
      };
    }

    case 'phi_grid': {
      const x1 = PHI_INV * w;
      const x2 = PHI * w;
      const y1 = PHI_INV * h;
      const y2 = PHI * h;
      return {
        lines: [
          { x1, y1: 0, x2: x1, y2: h },
          { x1: x2, y1: 0, x2: x2, y2: h },
          { x1: 0, y1, x2: w, y2: y1 },
          { x1: 0, y1: y2, x2: w, y2 }
        ],
        circles: [],
        paths: [],
        points: [
          { cx: x1, cy: y1 },
          { cx: x2, cy: y1 },
          { cx: x1, cy: y2 },
          { cx: x2, cy: y2 }
        ]
      };
    }

    case 'golden_spiral':
      return buildGoldenSpiral(w, h, variant, isThumbnail);

    case 'thirds_h':
      return {
        lines: [
          { x1: 0, y1: h / 3, x2: w, y2: h / 3 },
          { x1: 0, y1: (2 * h) / 3, x2: w, y2: (2 * h) / 3 }
        ],
        circles: [],
        paths: [],
        points: []
      };

    case 'thirds_v':
      return {
        lines: [
          { x1: w / 3, y1: 0, x2: w / 3, y2: h },
          { x1: (2 * w) / 3, y1: 0, x2: (2 * w) / 3, y2: h }
        ],
        circles: [],
        paths: [],
        points: []
      };

    case 'center_cross':
      return {
        lines: [
          { x1: w / 2, y1: 0, x2: w / 2, y2: h },
          { x1: 0, y1: h / 2, x2: w, y2: h / 2 }
        ],
        circles: [],
        paths: [],
        points: [{ cx: w / 2, cy: h / 2 }]
      };

    case 'center_v':
      return {
        lines: [{ x1: w / 2, y1: 0, x2: w / 2, y2: h }],
        circles: [],
        paths: [],
        points: [{ cx: w / 2, cy: h / 2 }]
      };

    case 'center_h':
      return {
        lines: [{ x1: 0, y1: h / 2, x2: w, y2: h / 2 }],
        circles: [],
        paths: [],
        points: [{ cx: w / 2, cy: h / 2 }]
      };

    case 'frame': {
      const l = 0.16 * w;
      const r = 0.84 * w;
      const t = 0.16 * h;
      const b = 0.84 * h;
      return {
        lines: [
          { x1: 0, y1: 0, x2: l, y2: t, subtle: true },
          { x1: w, y1: 0, x2: r, y2: t, subtle: true },
          { x1: 0, y1: h, x2: l, y2: b, subtle: true },
          { x1: w, y1: h, x2: r, y2: b, subtle: true },
          { x1: l, y1: t, x2: r, y2: t },
          { x1: r, y1: t, x2: r, y2: b },
          { x1: r, y1: b, x2: l, y2: b },
          { x1: l, y1: b, x2: l, y2: t }
        ],
        circles: [],
        paths: [],
        points: isThumbnail ? [] : [{ cx: w / 2, cy: h / 2 }]
      };
    }

    case 'negative_space': {
      const { flipY } = getCompositionVariantFlip('negative_space', variant);
      const ty = (y: number) => (flipY ? h - y : y);
      const dividerY = ty(0.64 * h);
      return {
        lines: [{ x1: 0, y1: dividerY, x2: w, y2: dividerY }],
        circles: [],
        paths: [],
        points: [{ cx: w / 2, cy: ty(0.8 * h) }]
      };
    }

    case 'leading_lines': {
      const { flipY } = getCompositionVariantFlip('leading_lines', variant);
      const ty = (y: number) => (flipY ? h - y : y);
      const vx = w / 2;
      const vy = ty(0.36 * h);
      const baseY = ty(h);
      return {
        lines: [
          { x1: 0, y1: vy, x2: w, y2: vy, subtle: true },
          { x1: vx, y1: vy, x2: 0, y2: baseY },
          { x1: vx, y1: vy, x2: 0.26 * w, y2: baseY },
          { x1: vx, y1: vy, x2: 0.74 * w, y2: baseY },
          { x1: vx, y1: vy, x2: w, y2: baseY }
        ],
        circles: [],
        paths: [],
        points: [{ cx: vx, cy: vy }]
      };
    }

    case 'diagonal': {
      const { flipX } = getCompositionVariantFlip('diagonal', variant);
      const tx = (x: number) => (flipX ? w - x : x);
      return {
        lines: [{ x1: tx(0), y1: h, x2: tx(w), y2: 0 }],
        circles: [],
        paths: [],
        points: [{ cx: w / 2, cy: h / 2 }]
      };
    }

    case 'diagonal_cross':
      return {
        lines: [
          { x1: 0, y1: 0, x2: w, y2: h },
          { x1: w, y1: 0, x2: 0, y2: h }
        ],
        circles: [],
        paths: [],
        points: [{ cx: w / 2, cy: h / 2 }]
      };

    case 'radial':
      return {
        lines: [
          { x1: w / 2, y1: 0, x2: w / 2, y2: h },
          { x1: 0, y1: h / 2, x2: w, y2: h / 2 },
          { x1: 0, y1: 0, x2: w, y2: h },
          { x1: w, y1: 0, x2: 0, y2: h }
        ],
        circles: [],
        paths: [],
        points: [{ cx: w / 2, cy: h / 2 }]
      };

    case 's_curve': {
      const { flipX } = getCompositionVariantFlip('s_curve', variant);
      const tx = (x: number) => (flipX ? w - x : x);
      const d = `M ${fmt(tx(0.2 * w))} ${fmt(0.94 * h)} C ${fmt(tx(0.85 * w))} ${fmt(0.72 * h)}, ${fmt(tx(0.15 * w))} ${fmt(0.28 * h)}, ${fmt(tx(0.8 * w))} ${fmt(0.06 * h)}`;
      return {
        lines: [],
        circles: [],
        paths: [{ d }],
        points: [{ cx: w / 2, cy: h / 2 }]
      };
    }

    case 'triangle': {
      const ax = w / 2;
      const ay = 0.16 * h;
      const bx = 0.12 * w;
      const by = 0.84 * h;
      const cx = 0.88 * w;
      const cy = 0.84 * h;
      return {
        lines: [
          { x1: ax, y1: ay, x2: bx, y2: by },
          { x1: bx, y1: by, x2: cx, y2: cy },
          { x1: cx, y1: cy, x2: ax, y2: ay }
        ],
        circles: [],
        paths: [],
        points: [{ cx: ax, cy: ay }]
      };
    }

    case 'golden_triangle': {
      const { flipX } = getCompositionVariantFlip('golden_triangle', variant);
      const tx = (x: number) => (flipX ? w - x : x);
      const t1 =
        isThumbnail && Math.abs(w - h) < 2 ? 0.34 : (h * h) / (w * w + h * h);
      const p1x = tx(w * t1);
      const p1y = h * (1 - t1);
      const p2x = tx(w * (1 - t1));
      const p2y = h * t1;
      return {
        lines: [
          { x1: tx(0), y1: h, x2: tx(w), y2: 0 },
          { x1: tx(0), y1: 0, x2: p1x, y2: p1y },
          { x1: tx(w), y1: h, x2: p2x, y2: p2y }
        ],
        circles: [],
        paths: [],
        points: [
          { cx: p1x, cy: p1y },
          { cx: p2x, cy: p2y }
        ]
      };
    }

    case 'l_frame': {
      const { flipX, flipY } = getCompositionVariantFlip('l_frame', variant);
      const tx = (x: number) => (flipX ? w - x : x);
      const ty = (y: number) => (flipY ? h - y : y);
      const vx = tx(0.18 * w);
      const hy = ty(0.82 * h);
      return {
        lines: [
          { x1: vx, y1: ty(0.08 * h), x2: vx, y2: hy },
          { x1: vx, y1: hy, x2: tx(0.92 * w), y2: hy }
        ],
        circles: [],
        paths: [],
        points: [{ cx: vx, cy: hy }]
      };
    }

    case 'circle':
      return {
        lines: [],
        circles: [{ cx: w / 2, cy: h / 2, r: Math.min(w, h) * (isThumbnail ? 0.28 : 0.3) }],
        paths: [],
        points: isThumbnail ? [] : [{ cx: w / 2, cy: h / 2 }]
      };
  }
}
