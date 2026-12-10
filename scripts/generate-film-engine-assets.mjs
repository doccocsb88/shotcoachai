import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const OUTPUT_DIRS = [
  path.join(ROOT, 'ios', 'AIPhotoCoach', 'FilmAssets'),
  path.join(ROOT, 'android', 'app', 'src', 'main', 'assets', 'film')
];

const LUT_SIZE = 33;
const GRAIN_SIZE = 512;

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// IEC 61966-2-1 exact sRGB <-> Linear RGB
function srgbToLinear(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c) {
  const clamped = clamp(c, 0, 1);
  return clamped <= 0.0031308
    ? clamped * 12.92
    : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

// Bjorn Ottosson OKLab <-> Linear RGB
function linearRgbToOklab(r, g, b) {
  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;

  const l_ = Math.cbrt(Math.max(0, l));
  const m_ = Math.cbrt(Math.max(0, m));
  const s_ = Math.cbrt(Math.max(0, s));

  return [
    0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
    1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
    0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_
  ];
}

function oklabToLinearRgb(L, a, b) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  return [
    +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  ];
}

// Smooth angular distance in radians wrapped to [0, PI]
function angularDist(h1, h2) {
  let d = Math.abs(h1 - h2) % (Math.PI * 2);
  if (d > Math.PI) d = Math.PI * 2 - d;
  return d;
}

// Gaussian angular weight around centerDeg with widthDeg
function hueWeight(hueRad, centerDeg, widthDeg) {
  const d = angularDist(hueRad, (centerDeg * Math.PI) / 180);
  const w = (widthDeg * Math.PI) / 180;
  return Math.exp(-(d * d) / (2 * w * w));
}

// Filmic S-curve in sRGB-like perceptual domain (0..1)
function filmSCurve(x, contrast, toeLift, shoulderSoft, sAmp = 0.11) {
  const xClamp = clamp(x, 0, 1);
  // Subtle S-curve around 0.5
  const s = xClamp - contrast * Math.sin(xClamp * Math.PI * 2) * sAmp;
  // Soft highlight roll-off near top
  const shoulder = s > 0.65
    ? s - shoulderSoft * Math.pow((s - 0.65) / 0.35, 2) * 0.08
    : s;
  // Matte toe lift near black
  const lifted = toeLift + shoulder * (1 - toeLift);
  return clamp(lifted, 0, 1);
}

/**
 * Compute per-stock film transform on Linear RGB input (r, g, b in 0..1),
 * returning Linear RGB output.
 */
function transformStock(stockId, rIn, gIn, bIn) {
  // Dedicated panchromatic monochrome stocks before OKLab grading
  if (
    stockId === 'silver_mono' ||
    stockId === 'high_contrast_mono' ||
    stockId === 'selenium_mono'
  ) {
    if (stockId === 'silver_mono') {
      const bwLin = clamp(0.30 * rIn + 0.59 * gIn + 0.11 * bIn, 0, 1);
      const val = srgbToLinear(filmSCurve(linearToSrgb(bwLin), 0.22, 0.008, 0.30));
      return [val, val, val];
    }
    if (stockId === 'high_contrast_mono') {
      const bwLin = clamp(0.34 * rIn + 0.56 * gIn + 0.10 * bIn, 0, 1);
      const val = srgbToLinear(filmSCurve(linearToSrgb(bwLin), 0.34, 0.002, 0.16, 0.16));
      return [val, val, val];
    }
    const bwLin = clamp(0.26 * rIn + 0.64 * gIn + 0.10 * bIn, 0, 1);
    const val = srgbToLinear(filmSCurve(linearToSrgb(bwLin), 0.19, 0.010, 0.34));
    const [L] = linearRgbToOklab(val, val, val);
    const shadowMask = 1 - smoothstep(0.12, 0.55, L);
    const hiMask = smoothstep(0.58, 0.94, L);
    const newA = 0.004 * shadowMask + 0.001 * hiMask;
    const newOb = -0.007 * shadowMask + 0.005 * hiMask;
    const [outR, outG, outB] = oklabToLinearRgb(L, newA, newOb);
    return [clamp(outR, 0, 1), clamp(outG, 0, 1), clamp(outB, 0, 1)];
  }

  // 1. Filmic tone curve in perceptual domain with 65% RGB / 35% luma blend
  const sR = linearToSrgb(rIn);
  const sG = linearToSrgb(gIn);
  const sB = linearToSrgb(bIn);
  const lumIn = 0.2126 * rIn + 0.7152 * gIn + 0.0722 * bIn;
  const sLum = linearToSrgb(lumIn);

  let contrast = 0.12;
  let toeLift = 0.008;
  let shoulderSoft = 0.25;

  if (stockId === 'muted_chrome') {
    contrast = 0.14;
    toeLift = 0.006;
    shoulderSoft = 0.35;
  } else if (stockId === 'retro_negative') {
    contrast = 0.22;
    toeLift = 0.012;
    shoulderSoft = 0.32;
  } else if (stockId === 'amber_negative') {
    contrast = 0.10;
    toeLift = 0.014;
    shoulderSoft = 0.40;
  } else if (stockId === 'soft_portrait') {
    contrast = 0.06;
    toeLift = 0.012;
    shoulderSoft = 0.45;
  } else if (stockId === 'vivid_slide') {
    contrast = 0.26;
    toeLift = 0.002;
    shoulderSoft = 0.18;
  } else if (stockId === 'cinema_matte') {
    contrast = 0.04;
    toeLift = 0.032;
    shoulderSoft = 0.55;
  } else if (stockId === 'studio_neutral') {
    contrast = 0.11;
    toeLift = 0.006;
    shoulderSoft = 0.28;
  } else if (stockId === 'bright_cinema') {
    contrast = 0.08;
    toeLift = 0.016;
    shoulderSoft = 0.35;
  } else if (stockId === 'tungsten_cinema') {
    contrast = 0.18;
    toeLift = 0.014;
    shoulderSoft = 0.40;
  } else if (stockId === 'bleach_bypass') {
    contrast = 0.30;
    toeLift = 0.004;
    shoulderSoft = 0.22;
  } else if (stockId === 'positive_street') {
    contrast = 0.25;
    toeLift = 0.003;
    shoulderSoft = 0.24;
  } else if (stockId === 'warm_portrait_400') {
    contrast = 0.09;
    toeLift = 0.015;
    shoulderSoft = 0.44;
  } else if (stockId === 'nordic_natural') {
    contrast = 0.14;
    toeLift = 0.007;
    shoulderSoft = 0.32;
  } else if (stockId === 'creamy_portrait') {
    contrast = 0.07;
    toeLift = 0.014;
    shoulderSoft = 0.46;
  } else if (stockId === 'golden_200') {
    contrast = 0.15;
    toeLift = 0.016;
    shoulderSoft = 0.36;
  } else if (stockId === 'green_street') {
    contrast = 0.17;
    toeLift = 0.010;
    shoulderSoft = 0.30;
  } else if (stockId === 'halation_800') {
    contrast = 0.15;
    toeLift = 0.014;
    shoulderSoft = 0.42;
  } else if (stockId === 'saturated_100') {
    contrast = 0.24;
    toeLift = 0.003;
    shoulderSoft = 0.20;
  } else if (stockId === 'pastel_airy') {
    contrast = 0.05;
    toeLift = 0.022;
    shoulderSoft = 0.50;
  } else if (stockId === 'teal_orange') {
    contrast = 0.19;
    toeLift = 0.010;
    shoulderSoft = 0.34;
  } else if (stockId === 'faded_matte') {
    contrast = 0.06;
    toeLift = 0.040;
    shoulderSoft = 0.52;
  } else if (stockId === 'flash_snap') {
    contrast = 0.27;
    toeLift = 0.004;
    shoulderSoft = 0.20;
  }

  const cR = srgbToLinear(filmSCurve(sR, contrast, toeLift, shoulderSoft));
  const cG = srgbToLinear(filmSCurve(sG, contrast, toeLift, shoulderSoft));
  const cB = srgbToLinear(filmSCurve(sB, contrast, toeLift, shoulderSoft));
  const cLum = srgbToLinear(filmSCurve(sLum, contrast, toeLift, shoulderSoft));
  const lumRatio = lumIn > 1e-5 ? cLum / lumIn : 1.0;

  let r = mix(rIn * lumRatio, cR, 0.65);
  let g = mix(gIn * lumRatio, cG, 0.65);
  let b = mix(bIn * lumRatio, cB, 0.65);

  // 2. OKLab / OKLCH Color Science per film simulation
  let [L, a, ob] = linearRgbToOklab(r, g, b);
  let chroma = Math.hypot(a, ob);
  let hue = Math.atan2(ob, a); // [-PI, PI]
  if (hue < 0) hue += Math.PI * 2;

  // Skin-tone protection mask (OKLab hue ~ 28..58 deg, moderate chroma)
  // Upper chroma bound kept below saturated reds/oranges (C ~0.14-0.20) so 'punchy red' stocks are not skin-protected
  const skinMask = hueWeight(hue, 42, 18) * smoothstep(0.02, 0.07, chroma) * (1 - smoothstep(0.11, 0.17, chroma));

  // Region weights in OKLab hue (deg):
  // Red ~ 25, Orange/Yellow ~ 70-100, Green ~ 140, Cyan ~ 195, Blue ~ 255
  const wRed = hueWeight(hue, 24, 24);
  const wYellow = hueWeight(hue, 88, 26);
  const wGreen = hueWeight(hue, 142, 28);
  const wCyan = hueWeight(hue, 195, 24);
  const wBlue = hueWeight(hue, 252, 28);

  let chromaMult = 1.0;
  let hueShiftRad = 0.0;
  let lBoost = 0.0;

  if (stockId === 'muted_chrome') {
    // Classic Chrome: restrained reds/greens, olive foliage, calm cyan-blue sky, clean skin
    chromaMult = 1.0 - 0.14 * wRed - 0.18 * wGreen - 0.06 * wBlue;
    hueShiftRad = -0.10 * wGreen + 0.06 * wRed - 0.08 * wBlue;
    lBoost = -0.015 * wBlue - 0.012 * wRed;
    // Slight cool shadow / clean highlight
    const shadowMask = 1 - smoothstep(0.15, 0.55, L);
    a -= 0.003 * shadowMask;
    ob -= 0.005 * shadowMask;
  } else if (stockId === 'retro_negative') {
    // Classic Negative: teal-leaning greens, warm copper reds, cool shadows, warm highlights
    chromaMult = 1.0 - 0.08 * wGreen + 0.06 * wRed + 0.04 * wYellow;
    hueShiftRad = +0.20 * wGreen + 0.10 * wRed - 0.11 * wBlue;
    lBoost = -0.014 * wRed - 0.01 * wGreen;
    const shadowMask = 1 - smoothstep(0.12, 0.48, L);
    const hiMask = smoothstep(0.55, 0.92, L);
    a -= 0.007 * shadowMask;
    ob -= 0.006 * shadowMask;
    a += 0.004 * hiMask;
    ob += 0.009 * hiMask;
  } else if (stockId === 'amber_negative') {
    // Nostalgic Amber Negative: warm golden highlights, airy skin, cool slate shadow counterweight
    chromaMult = 1.0 + 0.08 * wYellow + 0.05 * wRed - 0.08 * wBlue;
    hueShiftRad = +0.08 * wRed - 0.06 * wGreen;
    lBoost = +0.012 * skinMask;
    const shadowMask = 1 - smoothstep(0.10, 0.42, L);
    const midHiMask = smoothstep(0.35, 0.88, L);
    ob -= 0.006 * shadowMask;
    a += 0.005 * midHiMask;
    ob += 0.014 * midHiMask;
  } else if (stockId === 'soft_portrait') {
    // Astia / Soft Portrait: luminous smooth skin, clean bright foliage, airy roll-off
    chromaMult = 1.0 + 0.04 * wBlue + 0.04 * wGreen - 0.04 * wRed * (1 - skinMask);
    hueShiftRad = +0.04 * wGreen;
    lBoost = +0.018 * skinMask;
    const hiMask = smoothstep(0.60, 0.95, L);
    ob += 0.004 * hiMask;
  } else if (stockId === 'vivid_slide') {
    // Velvia slide: rich deep blues & greens, punchy vibrance, skin protected
    chromaMult = 1.0 + (0.20 * wBlue + 0.18 * wGreen + 0.10 * wRed) * (1 - 0.65 * skinMask);
    hueShiftRad = -0.05 * wGreen + 0.04 * wBlue;
    lBoost = -0.018 * wBlue - 0.010 * wGreen;
    const shadowMask = 1 - smoothstep(0.10, 0.45, L);
    a += 0.005 * shadowMask;
    ob -= 0.004 * shadowMask;
  } else if (stockId === 'cinema_matte') {
    // Eterna cinema: gentle muted palette, soft cool shadows, subtle warm highlights
    chromaMult = 1.0 - 0.22 * (1 - 0.4 * skinMask);
    hueShiftRad = +0.08 * wGreen - 0.06 * wBlue;
    const shadowMask = 1 - smoothstep(0.15, 0.50, L);
    a -= 0.004 * shadowMask;
    ob -= 0.007 * shadowMask;
  } else if (stockId === 'studio_neutral') {
    // Provia standard: subtle filmic polish, protected skin
    chromaMult = 1.0 + 0.04 * wBlue + 0.03 * wGreen;
    lBoost = +0.008 * skinMask;
  } else if (stockId === 'bright_cinema') {
    // Airy Japanese summer film: crisp cyan sky, fresh bright greens, warm sunlit highlights
    chromaMult = 1.0 + 0.14 * wCyan + 0.10 * wBlue + 0.08 * wGreen - 0.04 * wRed;
    hueShiftRad = -0.10 * wBlue + 0.06 * wGreen;
    lBoost = +0.022 * wCyan + 0.015 * wBlue + 0.01 * skinMask;
    const hiMask = smoothstep(0.50, 0.92, L);
    ob += 0.007 * hiMask;
  } else if (stockId === 'tungsten_cinema') {
    // Tungsten night cinema: rich amber/red city lights with cool cyan-teal shadows
    chromaMult = 1.0 + 0.12 * wRed + 0.08 * wCyan - 0.10 * wGreen;
    hueShiftRad = +0.12 * wGreen - 0.08 * wBlue;
    const shadowMask = 1 - smoothstep(0.10, 0.50, L);
    const hiMask = smoothstep(0.55, 0.92, L);
    a -= 0.011 * shadowMask;
    ob -= 0.008 * shadowMask;
    a += 0.005 * hiMask;
    ob += 0.015 * hiMask;
  } else if (stockId === 'bleach_bypass') {
    // Silver-retained bleach bypass: punchy low saturation with cool dark shadows
    chromaMult = 1.0 - 0.42 * (1 - 0.25 * skinMask);
    hueShiftRad = +0.06 * wGreen - 0.05 * wBlue;
    lBoost = -0.016 * wBlue;
    const shadowMask = 1 - smoothstep(0.14, 0.52, L);
    a -= 0.003 * shadowMask;
    ob -= 0.006 * shadowMask;
  } else if (stockId === 'positive_street') {
    // High-contrast positive slide street look: dense shadows, punchy reds and blues
    chromaMult = 1.0 + 0.10 * wRed + 0.08 * wBlue - 0.08 * wGreen;
    hueShiftRad = +0.08 * wGreen - 0.09 * wBlue + 0.05 * wRed;
    lBoost = -0.018 * wBlue - 0.012 * wRed;
    const shadowMask = 1 - smoothstep(0.12, 0.46, L);
    ob -= 0.004 * shadowMask;
  } else if (stockId === 'warm_portrait_400') {
    // Creamy 400-speed portrait negative: luminous protected skin, warm mid-highs, calm greens
    chromaMult = 1.0 + 0.06 * wYellow - 0.10 * wGreen - 0.06 * wBlue;
    hueShiftRad = +0.06 * wGreen + 0.04 * wRed;
    lBoost = +0.020 * skinMask;
    const midHiMask = smoothstep(0.42, 0.90, L);
    a += 0.004 * midHiMask;
    ob += 0.010 * midHiMask;
  } else if (stockId === 'nordic_natural') {
    // Clean balanced natural color: rich emerald forest foliage and true skin
    chromaMult = 1.0 + 0.06 * wGreen + 0.04 * wBlue - 0.03 * wRed * (1 - skinMask);
    hueShiftRad = +0.10 * wGreen - 0.04 * wBlue;
    lBoost = -0.012 * wGreen + 0.010 * skinMask;
  } else if (stockId === 'creamy_portrait') {
    // Creamy peach skin, pastel muted greens, soft cyan-leaning shadows
    chromaMult = 1.0 - 0.14 * wGreen - 0.10 * wBlue + 0.04 * wYellow;
    hueShiftRad = +0.08 * wGreen + 0.03 * wRed;
    lBoost = +0.022 * skinMask;
    const midHiMask = smoothstep(0.40, 0.90, L);
    const shadowMask = 1 - smoothstep(0.10, 0.45, L);
    a += 0.003 * midHiMask;
    ob += 0.008 * midHiMask;
    a -= 0.004 * shadowMask;
    ob -= 0.002 * shadowMask;
  } else if (stockId === 'golden_200') {
    // Golden yellow warmth, rich reds, faded warm blacks
    chromaMult = 1.0 + 0.14 * wYellow + 0.10 * wRed - 0.10 * wBlue;
    hueShiftRad = +0.07 * wRed - 0.05 * wGreen - 0.06 * wBlue;
    lBoost = +0.010 * skinMask;
    const shadowMask = 1 - smoothstep(0.08, 0.38, L);
    const midHiMask = smoothstep(0.30, 0.88, L);
    a += 0.004 * shadowMask + 0.006 * midHiMask;
    ob += 0.004 * shadowMask + 0.018 * midHiMask;
  } else if (stockId === 'green_street') {
    // Green-cyan shadows, magenta-tinted highlights, punchy greens
    chromaMult = 1.0 + 0.10 * wGreen + 0.06 * wCyan + 0.04 * wRed;
    hueShiftRad = +0.12 * wGreen - 0.04 * wBlue;
    const shadowMask = 1 - smoothstep(0.12, 0.52, L);
    const hiMask = smoothstep(0.55, 0.92, L);
    a -= 0.010 * shadowMask;
    ob -= 0.004 * shadowMask;
    a += 0.007 * hiMask;
    ob -= 0.002 * hiMask;
  } else if (stockId === 'halation_800') {
    // Tungsten night: warm red-orange lights, cyan-teal shadows
    chromaMult = 1.0 + 0.16 * wRed + 0.12 * wCyan - 0.06 * wGreen;
    hueShiftRad = +0.08 * wGreen - 0.07 * wBlue + 0.05 * wRed;
    lBoost = +0.010 * wRed;
    const shadowMask = 1 - smoothstep(0.08, 0.46, L);
    const hiMask = smoothstep(0.50, 0.92, L);
    a -= 0.013 * shadowMask;
    ob -= 0.005 * shadowMask;
    a += 0.017 * hiMask;
    ob += 0.009 * hiMask;
  } else if (stockId === 'saturated_100') {
    // Ultra vivid fine-grain: punchy reds, deep blues and greens, clean skin
    chromaMult = 1.0 + 0.30 * wRed + 0.18 * wBlue + 0.14 * wGreen + 0.10 * wCyan + 0.16 * wYellow;
    chromaMult = mix(chromaMult, 1.0 + (chromaMult - 1.0) * 0.55, skinMask);
    hueShiftRad = -0.04 * wGreen + 0.03 * wBlue;
    lBoost = -0.020 * wBlue - 0.010 * wRed;
    const hiMask = smoothstep(0.55, 0.92, L);
    ob += 0.005 * hiMask;
  } else if (stockId === 'pastel_airy') {
    // Airy pastel: mint greens, soft pinks, bright creamy highlights
    chromaMult = 1.0 - 0.16 * wGreen * 0.5 - 0.10 * wBlue - 0.06 * wRed * (1 - skinMask) + 0.04 * wCyan;
    hueShiftRad = +0.10 * wGreen - 0.06 * wRed;
    lBoost = +0.028 * skinMask + 0.016 * wCyan + 0.012 * wGreen;
    const hiMask = smoothstep(0.55, 0.95, L);
    const shadowMask = 1 - smoothstep(0.10, 0.45, L);
    a += 0.004 * hiMask + 0.003 * shadowMask;
    ob += 0.003 * hiMask - 0.003 * shadowMask;
  } else if (stockId === 'teal_orange') {
    // Complementary split-tone: warm orange skin and highlights, teal shadows and sky
    chromaMult = 1.0 + 0.10 * wRed + 0.12 * wYellow + 0.20 * wCyan + 0.12 * wBlue - 0.16 * wGreen;
    hueShiftRad = +0.22 * wGreen - 0.14 * wBlue;
    const shadowMask = 1 - smoothstep(0.12, 0.65, L);
    const hiMask = smoothstep(0.45, 0.90, L);
    a -= 0.028 * shadowMask;
    ob -= 0.011 * shadowMask;
    a += 0.012 * hiMask;
    ob += 0.022 * hiMask;
  } else if (stockId === 'faded_matte') {
    // Faded matte analog: low saturation, lifted blacks, warm cream highlights, teal-gray shadow
    chromaMult = 1.0 - 0.26 * (1 - 0.35 * skinMask);
    hueShiftRad = +0.05 * wGreen;
    lBoost = +0.010 * skinMask;
    const shadowMask = 1 - smoothstep(0.12, 0.50, L);
    const hiMask = smoothstep(0.55, 0.92, L);
    a -= 0.003 * shadowMask;
    ob -= 0.005 * shadowMask;
    a += 0.003 * hiMask;
    ob += 0.010 * hiMask;
  } else if (stockId === 'flash_snap') {
    // Direct-flash snapshot: punchy warm saturation, dense shadows, slight green-magenta crossover
    chromaMult = 1.0 + 0.12 * wRed + 0.10 * wYellow + 0.06 * wBlue - 0.04 * wGreen;
    hueShiftRad = +0.05 * wRed - 0.05 * wBlue;
    lBoost = -0.012 * wBlue;
    const shadowMask = 1 - smoothstep(0.10, 0.42, L);
    const hiMask = smoothstep(0.55, 0.92, L);
    a += 0.004 * shadowMask;
    ob -= 0.004 * shadowMask;
    a += 0.003 * hiMask;
    ob += 0.008 * hiMask;
  }

  // Blend chroma/hue adjustments safely with skin protection
  const effectiveMult = mix(chromaMult, 1.0 + (chromaMult - 1.0) * 0.35, skinMask);
  const newChroma = chroma * effectiveMult;
  const newHue = hue + hueShiftRad * (1 - 0.7 * skinMask);
  const newA = Math.cos(newHue) * newChroma + (a - Math.cos(hue) * chroma);
  const newOb = Math.sin(newHue) * newChroma + (ob - Math.sin(hue) * chroma);
  const newL = clamp(L + lBoost * smoothstep(0.05, 0.25, L) * (1 - smoothstep(0.85, 1.0, L)), 0, 1);

  const [outR, outG, outB] = oklabToLinearRgb(newL, newA, newOb);
  return [clamp(outR, 0, 1), clamp(outG, 0, 1), clamp(outB, 0, 1)];
}

// Final print levels in sRGB (0..1). black lifts true black (matte/faded stocks);
// white stretches the stock's natural white back to paper white (bright/airy stocks).
const STOCK_LEVELS = {
  faded_matte: { black: 0.09 },
  pastel_airy: { black: 0.05, white: 1.0 },
  golden_200: { black: 0.035 },
  cinema_matte: { black: 0.035 },
  bright_cinema: { white: 1.0 }
};

function generateLutBuffer(stockId) {
  const bytes = Buffer.alloc(LUT_SIZE * LUT_SIZE * LUT_SIZE * 4);
  let offset = 0;
  const levels = STOCK_LEVELS[stockId] ?? {};
  const black = levels.black ?? 0;
  // Scalar (max-channel) white so warm/cool highlight tints survive the stretch
  const srcWhite = Math.max(...transformStock(stockId, 1, 1, 1).map(linearToSrgb));
  const white = levels.white ?? srcWhite;
  const applyLevels = c => clamp(black + (c / srcWhite) * (white - black), 0, 1);

  for (let b = 0; b < LUT_SIZE; b++) {
    const sb = b / (LUT_SIZE - 1);
    const lb = srgbToLinear(sb);
    for (let g = 0; g < LUT_SIZE; g++) {
      const sg = g / (LUT_SIZE - 1);
      const lg = srgbToLinear(sg);
      for (let r = 0; r < LUT_SIZE; r++) {
        const sr = r / (LUT_SIZE - 1);
        const lr = srgbToLinear(sr);

        const [outLr, outLg, outLb] = transformStock(stockId, lr, lg, lb);

        bytes[offset++] = Math.round(applyLevels(linearToSrgb(outLr)) * 255);
        bytes[offset++] = Math.round(applyLevels(linearToSrgb(outLg)) * 255);
        bytes[offset++] = Math.round(applyLevels(linearToSrgb(outLb)) * 255);
        bytes[offset++] = 255;
      }
    }
  }
  return bytes;
}

// Deterministic tileable multi-octave organic 35mm film grain (512x512 R8)
function hash2D(ix, iy, seed) {
  let n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  n = n ^ (n >>> 16);
  return ((n >>> 0) / 4294967295) * 2 - 1; // [-1, 1]
}

function periodicSmoothNoise(x, y, period, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const px0 = ((x0 % period) + period) % period;
  const py0 = ((y0 % period) + period) % period;
  const px1 = (px0 + 1) % period;
  const py1 = (py0 + 1) % period;

  const n00 = hash2D(px0, py0, seed);
  const n10 = hash2D(px1, py0, seed);
  const n01 = hash2D(px0, py1, seed);
  const n11 = hash2D(px1, py1, seed);

  return mix(mix(n00, n10, ux), mix(n01, n11, ux), uy);
}

function generateGrainBuffer() {
  const bytes = Buffer.alloc(GRAIN_SIZE * GRAIN_SIZE);
  const raw = new Float64Array(GRAIN_SIZE * GRAIN_SIZE);
  let sum = 0;

  // Multi-scale organic silver halide clumps (strictly periodic over GRAIN_SIZE)
  for (let y = 0; y < GRAIN_SIZE; y++) {
    for (let x = 0; x < GRAIN_SIZE; x++) {
      const fine = hash2D(x, y, 101);
      const clump1 = periodicSmoothNoise(x / 2, y / 2, GRAIN_SIZE / 2, 202);
      const clump2 = periodicSmoothNoise(x / 4, y / 4, GRAIN_SIZE / 4, 303);
      const clump3 = periodicSmoothNoise(x / 8, y / 8, GRAIN_SIZE / 8, 404);

      const v = fine * 0.40 + clump1 * 0.36 + clump2 * 0.18 + clump3 * 0.06;
      const idx = y * GRAIN_SIZE + x;
      raw[idx] = v;
      sum += v;
    }
  }

  const mean = sum / raw.length;
  let sq = 0;
  for (let i = 0; i < raw.length; i++) {
    const d = raw[i] - mean;
    sq += d * d;
  }
  const std = Math.sqrt(sq / raw.length) || 1;
  const targetStd = 34;

  for (let i = 0; i < raw.length; i++) {
    const val = Math.round(clamp(128 + ((raw[i] - mean) / std) * targetStd, 0, 255));
    bytes[i] = val;
  }
  return bytes;
}

const STOCK_IDS = [
  'muted_chrome',
  'retro_negative',
  'amber_negative',
  'soft_portrait',
  'vivid_slide',
  'cinema_matte',
  'studio_neutral',
  'bright_cinema',
  'silver_mono',
  'high_contrast_mono',
  'selenium_mono',
  'tungsten_cinema',
  'bleach_bypass',
  'positive_street',
  'warm_portrait_400',
  'nordic_natural',
  'creamy_portrait',
  'golden_200',
  'green_street',
  'halation_800',
  'saturated_100',
  'pastel_airy',
  'teal_orange',
  'faded_matte',
  'flash_snap'
];

for (const dir of OUTPUT_DIRS) {
  fs.mkdirSync(dir, { recursive: true });
}

for (const stockId of STOCK_IDS) {
  const buf = generateLutBuffer(stockId);
  for (const dir of OUTPUT_DIRS) {
    fs.writeFileSync(path.join(dir, `${stockId}.lut3d`), buf);
  }
}

const grainBuf = generateGrainBuffer();
for (const dir of OUTPUT_DIRS) {
  fs.writeFileSync(path.join(dir, 'film_grain_512.raw'), grainBuf);
}

console.log(
  `Generated ${STOCK_IDS.length} 3D LUTs (${LUT_SIZE}^3 RGBA8) and 512x512 R8 film grain into:\n` +
    OUTPUT_DIRS.map(d => `  - ${path.relative(ROOT, d)}`).join('\n')
);
