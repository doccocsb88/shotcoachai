import { PhotoRecipe } from '../../models/photoRecipe';

export type FilmStockLutId =
  | 'muted_chrome'
  | 'retro_negative'
  | 'amber_negative'
  | 'soft_portrait'
  | 'vivid_slide'
  | 'cinema_matte'
  | 'studio_neutral'
  | 'bright_cinema'
  | 'silver_mono'
  | 'high_contrast_mono'
  | 'selenium_mono'
  | 'tungsten_cinema'
  | 'bleach_bypass'
  | 'positive_street'
  | 'warm_portrait_400'
  | 'nordic_natural'
  | 'creamy_portrait'
  | 'golden_200'
  | 'green_street'
  | 'halation_800'
  | 'saturated_100'
  | 'pastel_airy'
  | 'teal_orange'
  | 'faded_matte'
  | 'flash_snap'
  | 'seoul_cafe_bright'
  | 'warm_latte_matte'
  | 'caramel_aqua'
  | 'porcelain_skin'
  | 'peach_editorial'
  | 'ivory_bridal'
  | 'romantic_haze'
  | 'rose_blush_film'
  | 'terracotta_lookbook'
  | 'nordic_editorial'
  | 'winter_frost'
  | 'odyssey_vintage'
  | 'odyssey_bluehour'
  | 'cinema_250d_day';

export type LocalWbMode =
  | 'auto'
  | 'auto_white'
  | 'daylight'
  | '6500k'
  | '5800k'
  | '5200k'
  | 'shade'
  | 'cloudy'
  | 'tungsten'
  | 'fluorescent_1'
  | 'fluorescent_3';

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
  exposureBias: number;    // EV stops, -2.0..+2.0 (0.0 = neutral)
  vignette: number;        // 0.0..1.0 optical radial vignette (0.0 = off)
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
  if (lower.includes('silver monochrome') || lower.includes('silver mono')) return 'silver_mono';
  if (lower.includes('high contrast mono') || lower.includes('noir mono')) return 'high_contrast_mono';
  if (lower.includes('selenium monochrome') || lower.includes('selenium mono')) return 'selenium_mono';
  if (lower.includes('tungsten cinema')) return 'tungsten_cinema';
  if (lower.includes('bleach bypass')) return 'bleach_bypass';
  if (lower.includes('positive street') || lower.includes('rangefinder classic')) return 'positive_street';
  if (lower.includes('warm portrait')) return 'warm_portrait_400';
  if (lower.includes('nordic natural') || lower.includes('true negative')) return 'nordic_natural';
  if (lower.includes('creamy portrait')) return 'creamy_portrait';
  if (lower.includes('golden 200')) return 'golden_200';
  if (lower.includes('green street')) return 'green_street';
  if (lower.includes('halation 800')) return 'halation_800';
  if (lower.includes('saturated 100')) return 'saturated_100';
  if (lower.includes('pastel airy')) return 'pastel_airy';
  if (lower.includes('teal orange')) return 'teal_orange';
  if (lower.includes('faded matte')) return 'faded_matte';
  if (lower.includes('flash snap')) return 'flash_snap';
  if (lower.includes('seoul cafe')) return 'seoul_cafe_bright';
  if (lower.includes('warm latte')) return 'warm_latte_matte';
  if (lower.includes('caramel aqua')) return 'caramel_aqua';
  if (lower.includes('porcelain skin')) return 'porcelain_skin';
  if (lower.includes('peach editorial')) return 'peach_editorial';
  if (lower.includes('ivory bridal')) return 'ivory_bridal';
  if (lower.includes('romantic haze')) return 'romantic_haze';
  if (lower.includes('rose blush')) return 'rose_blush_film';
  if (lower.includes('terracotta lookbook')) return 'terracotta_lookbook';
  if (lower.includes('nordic editorial')) return 'nordic_editorial';
  if (lower.includes('winter frost')) return 'winter_frost';
  if (lower.includes('odyssey vintage')) return 'odyssey_vintage';
  if (lower.includes('odyssey blue')) return 'odyssey_bluehour';
  if (lower.includes('cinema 250d')) return 'cinema_250d_day';
  return 'studio_neutral';
}

function parseWbModeString(raw: string): LocalWbMode {
  const s = raw.toLowerCase();
  if (s.includes('white priority')) return 'auto_white';
  if (s.includes('daylight')) return 'daylight';
  if (s.includes('6500')) return '6500k';
  if (s.includes('5800')) return '5800k';
  if (s.includes('5200')) return '5200k';
  if (s.includes('shade')) return 'shade';
  if (s.includes('cloudy')) return 'cloudy';
  if (s.includes('tungsten')) return 'tungsten';
  if (s.includes('fluorescent 3') || s.includes('fluorescent_3') || s.includes('fluorescent light 3')) {
    return 'fluorescent_3';
  }
  if (s.includes('fluorescent')) return 'fluorescent_1';
  return 'auto';
}

function parseWhiteBalance(recipe: PhotoRecipe): {
  wbMode: LocalWbMode;
  redShift: number;
  blueShift: number;
} {
  if (recipe.whiteBalance) {
    return {
      wbMode: parseWbModeString(recipe.whiteBalance.mode || 'auto'),
      redShift: clamp(recipe.whiteBalance.redShift ?? 0, -9, 9),
      blueShift: clamp(recipe.whiteBalance.blueShift ?? 0, -9, 9)
    };
  }

  const fallbackStr = (recipe.recipeParameters?.whiteBalance ?? 'auto').toLowerCase();
  const wbMode = parseWbModeString(fallbackStr);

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

function parseSingleExposureToken(token: string): number | null {
  const cleaned = token.trim();
  if (!cleaned) return null;
  const fracMatch = cleaned.match(/^([+-]?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
  if (fracMatch) {
    const num = Number(fracMatch[1]);
    const den = Number(fracMatch[2]);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0) {
      return num / den;
    }
    return null;
  }
  if (/^[+-]?\d+(?:\.\d+)?$/.test(cleaned)) {
    const val = Number(cleaned);
    return Number.isFinite(val) ? val : null;
  }
  return null;
}

export function parseExposureCompensation(raw?: string | number): number {
  if (typeof raw === 'number') {
    return clamp(raw, -2.0, 2.0);
  }
  if (typeof raw !== 'string') {
    return 0;
  }
  const trimmed = raw.replace(/ev/gi, '').trim();
  if (!trimmed) {
    return 0;
  }
  const parts = trimmed.split(/\bto\b/i);
  if (parts.length > 1) {
    const values = parts
      .map(part => parseSingleExposureToken(part))
      .filter((val): val is number => val !== null);
    if (values.length === 0) {
      return 0;
    }
    const avg = values.reduce((acc, v) => acc + v, 0) / values.length;
    return clamp(avg, -2.0, 2.0);
  }
  const single = parseSingleExposureToken(trimmed);
  return single !== null ? clamp(single, -2.0, 2.0) : 0;
}

export function parseVignette(raw?: number): number {
  return raw === undefined ? 0 : clamp(raw, 0.0, 1.0);
}

export function normalizeRecipeForLocalEngine(
  recipe: PhotoRecipe,
  options?: {
    intensity?: number;
    maxOutputEdge?: number;
    seed?: number;
    exposureBias?: number;
    vignette?: number;
  }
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
  const exposureBias =
    options?.exposureBias !== undefined
      ? clamp(options.exposureBias, -2.0, 2.0)
      : parseExposureCompensation(recipe.exposureCompensation);
  const vignette =
    options?.vignette !== undefined
      ? clamp(options.vignette, 0.0, 1.0)
      : parseVignette(recipe.vignette);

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
    exposureBias,
    vignette,
    intensity: clamp(options?.intensity ?? 1.0, 0.0, 1.0),
    maxOutputEdge: Math.max(512, Math.round(options?.maxOutputEdge ?? 3840)),
    seed: options?.seed ?? Math.random()
  };
}
