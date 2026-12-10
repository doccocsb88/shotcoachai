import { PhotoRecipe } from '../../models/photoRecipe';

export type FilmStockLutId =
  | 'muted_chrome'
  | 'retro_negative'
  | 'amber_negative'
  | 'soft_portrait'
  | 'vivid_slide'
  | 'cinema_matte'
  | 'studio_neutral'
  | 'bright_cinema';

export type LocalWbMode = 'auto' | 'auto_white' | 'daylight' | '6500k' | 'fluorescent_1';

export interface LocalFilmRecipeParams {
  lutId: FilmStockLutId;
  wbMode: LocalWbMode;
  redShift: number;        // -9..+9
  blueShift: number;       // -9..+9
  dynamicRange: number;    // 0.0 (DR100), 0.35 (Auto), 0.55 (DR200/Weak), 1.0 (DR400/Wide)
  highlight: number;       // -2..+4
  shadow: number;          // -2..+4 (V2 Fujifilm convention: negative lifts shadows, positive deepens)
  color: number;           // -4..+4
  colorChrome: number;     // 0.0 (Off), 0.5 (Weak), 1.0 (Strong)
  colorChromeBlue: number; // 0.0 (Off), 0.5 (Weak), 1.0 (Strong)
  clarity: number;         // -4..+4
  sharpness: number;       // -4..+4
  noiseReduction: number;  // -4..+4
  grainEnabled: boolean;
  grainSize: number;       // 0.65 (Small), 1.0 (Medium), 1.45 (Large)
  grainStrength: number;   // 0.0 (Off), 0.45 (Weak), 0.85 (Strong)
  intensity: number;       // 0.0..1.0
  maxOutputEdge: number;   // default 3840
  seed: number;            // UV offset for grain
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function resolveFilmStockLutId(filmSimulation?: string): FilmStockLutId {
  const lower = (filmSimulation ?? '').toLowerCase();
  if (lower.includes('muted chrome')) return 'muted_chrome';
  if (lower.includes('retro negative')) return 'retro_negative';
  if (lower.includes('amber negative')) return 'amber_negative';
  if (lower.includes('soft portrait')) return 'soft_portrait';
  if (lower.includes('vivid slide')) return 'vivid_slide';
  if (lower.includes('cinema matte')) return 'cinema_matte';
  if (lower.includes('bright cinema')) return 'bright_cinema';
  if (lower.includes('studio neutral')) return 'studio_neutral';
  return 'studio_neutral';
}

function parseWhiteBalance(recipe: PhotoRecipe): {
  wbMode: LocalWbMode;
  redShift: number;
  blueShift: number;
} {
  if (recipe.whiteBalance) {
    const rawMode = (recipe.whiteBalance.mode || 'auto').toLowerCase();
    let wbMode: LocalWbMode = 'auto';
    if (rawMode.includes('white priority')) {
      wbMode = 'auto_white';
    } else if (rawMode.includes('daylight')) {
      wbMode = 'daylight';
    } else if (rawMode.includes('6500')) {
      wbMode = '6500k';
    } else if (rawMode.includes('fluorescent')) {
      wbMode = 'fluorescent_1';
    }
    return {
      wbMode,
      redShift: clamp(recipe.whiteBalance.redShift ?? 0, -9, 9),
      blueShift: clamp(recipe.whiteBalance.blueShift ?? 0, -9, 9)
    };
  }

  const fallbackStr = (recipe.recipeParameters?.whiteBalance ?? 'auto').toLowerCase();
  let wbMode: LocalWbMode = 'auto';
  if (fallbackStr.includes('white priority')) {
    wbMode = 'auto_white';
  } else if (fallbackStr.includes('daylight')) {
    wbMode = 'daylight';
  } else if (fallbackStr.includes('6500')) {
    wbMode = '6500k';
  } else if (fallbackStr.includes('fluorescent')) {
    wbMode = 'fluorescent_1';
  }

  const rMatch = fallbackStr.match(/r\s*:\s*(-?\d+(?:\.\d+)?)/i);
  const bMatch = fallbackStr.match(/b\s*:\s*(-?\d+(?:\.\d+)?)/i);
  return {
    wbMode,
    redShift: clamp(rMatch ? Number(rMatch[1]) : 0, -9, 9),
    blueShift: clamp(bMatch ? Number(bMatch[1]) : 0, -9, 9)
  };
}

function parseDynamicRange(raw?: string): number {
  const s = (raw ?? 'Auto').toLowerCase();
  if (s.includes('400') || s.includes('wide')) return 1.0;
  if (s.includes('200') || s.includes('weak')) return 0.55;
  if (s.includes('100') || s.includes('standard')) return 0.0;
  return 0.35; // Auto / DR Auto
}

function parseChromeStrength(raw?: string): number {
  const s = (raw ?? 'Off').toLowerCase();
  if (s === 'strong') return 1.0;
  if (s === 'weak') return 0.5;
  return 0.0;
}

function parseGrain(recipe: PhotoRecipe): {
  grainEnabled: boolean;
  grainSize: number;
  grainStrength: number;
} {
  if (recipe.grain) {
    const strengthLower = (recipe.grain.strength ?? 'off').toLowerCase();
    const sizeLower = (recipe.grain.size ?? 'off').toLowerCase();
    const enabled = Boolean(recipe.grain.enabled) && strengthLower !== 'off';
    const grainStrength = !enabled
      ? 0.0
      : strengthLower === 'strong'
        ? 0.85
        : 0.45;
    const grainSize =
      sizeLower === 'large' ? 1.45 : sizeLower === 'small' ? 0.65 : 1.0;
    return { grainEnabled: enabled, grainSize, grainStrength };
  }

  const fallback = (recipe.recipeParameters?.grain ?? 'off').toLowerCase();
  if (!fallback || fallback === 'off' || fallback === 'minimal') {
    return { grainEnabled: false, grainSize: 0.65, grainStrength: 0.0 };
  }
  const grainStrength = fallback.includes('strong') ? 0.85 : 0.45;
  const grainSize = fallback.includes('large')
    ? 1.45
    : fallback.includes('medium')
      ? 1.0
      : 0.65;
  return { grainEnabled: true, grainSize, grainStrength };
}

export function normalizeRecipeForLocalEngine(
  recipe: PhotoRecipe,
  options?: { intensity?: number; maxOutputEdge?: number; seed?: number }
): LocalFilmRecipeParams {
  const lutId = resolveFilmStockLutId(
    recipe.filmSimulation ?? recipe.recipeParameters?.filmSimulation
  );
  const { wbMode, redShift, blueShift } = parseWhiteBalance(recipe);
  const dynamicRange = parseDynamicRange(
    recipe.dynamicRange ?? recipe.recipeParameters?.dynamicRange
  );
  const highlight = clamp(
    recipe.highlight ?? recipe.recipeParameters?.highlight ?? 0,
    -2,
    4
  );
  const shadow = clamp(
    recipe.shadow ?? recipe.recipeParameters?.shadow ?? 0,
    -2,
    4
  );
  const color = clamp(
    recipe.color ?? recipe.recipeParameters?.color ?? 0,
    -4,
    4
  );
  const clarity = clamp(
    recipe.clarity ?? recipe.recipeParameters?.clarity ?? 0,
    -4,
    4
  );
  const sharpness = clamp(
    recipe.sharpness ?? recipe.recipeParameters?.sharpness ?? 0,
    -4,
    4
  );
  const noiseReduction = clamp(recipe.noiseReduction ?? 0, -4, 4);
  const colorChrome = parseChromeStrength(recipe.colorChromeEffect);
  const colorChromeBlue = parseChromeStrength(recipe.colorChromeFXBlue);
  const { grainEnabled, grainSize, grainStrength } = parseGrain(recipe);

  return {
    lutId,
    wbMode,
    redShift,
    blueShift,
    dynamicRange,
    highlight,
    shadow,
    color,
    colorChrome,
    colorChromeBlue,
    clarity,
    sharpness,
    noiseReduction,
    grainEnabled,
    grainSize,
    grainStrength,
    intensity: clamp(options?.intensity ?? 1.0, 0.0, 1.0),
    maxOutputEdge: Math.max(512, Math.round(options?.maxOutputEdge ?? 3840)),
    seed: options?.seed ?? Math.random()
  };
}
