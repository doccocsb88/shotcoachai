#include <CoreImage/CoreImage.h>

using namespace metal;
using namespace coreimage;

static inline float3 srgbToLinear(float3 c) {
  float3 clamped = clamp(c, 0.0, 1.0);
  float3 low = clamped / 12.92;
  float3 high = pow((clamped + 0.055) / 1.055, float3(2.4));
  return select(high, low, clamped <= float3(0.04045));
}

static inline float3 linearToSrgb(float3 c) {
  float3 clamped = clamp(c, 0.0, 1.0);
  float3 low = clamped * 12.92;
  float3 high = 1.055 * pow(clamped, float3(1.0 / 2.4)) - 0.055;
  return select(high, low, clamped <= float3(0.0031308));
}

static inline float3 linearRgbToOklab(float3 rgb) {
  float l = 0.4122214708 * rgb.r + 0.5363325363 * rgb.g + 0.0514459929 * rgb.b;
  float m = 0.2119034982 * rgb.r + 0.6806995451 * rgb.g + 0.1073969566 * rgb.b;
  float s = 0.0883024619 * rgb.r + 0.2817188376 * rgb.g + 0.6299787005 * rgb.b;

  float l_ = pow(max(0.0, l), 1.0 / 3.0);
  float m_ = pow(max(0.0, m), 1.0 / 3.0);
  float s_ = pow(max(0.0, s), 1.0 / 3.0);

  return float3(
    0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
    1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
    0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_
  );
}

static inline float3 oklabToLinearRgb(float3 lab) {
  float l_ = lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z;
  float m_ = lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z;
  float s_ = lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z;

  float l = l_ * l_ * l_;
  float m = m_ * m_ * m_;
  float s = s_ * s_ * s_;

  return float3(
    +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  );
}

static inline float3 fetchLutTexel(coreimage::sampler lut2D, int r, int g, int b) {
  float px = float(r + g * 33) + 0.5;
  float py = float(32 - b) + 0.5;
  return lut2D.sample(lut2D.transform(float2(px, py))).rgb;
}

static inline float3 sampleLut3DTetrahedral(coreimage::sampler lut2D, float3 srgb) {
  float3 scaled = clamp(srgb, 0.0, 1.0) * 32.0;
  int r0 = min(31, int(floor(scaled.r)));
  int g0 = min(31, int(floor(scaled.g)));
  int b0 = min(31, int(floor(scaled.b)));

  int r1 = r0 + 1;
  int g1 = g0 + 1;
  int b1 = b0 + 1;

  float dr = scaled.r - float(r0);
  float dg = scaled.g - float(g0);
  float db = scaled.b - float(b0);

  float3 c000 = fetchLutTexel(lut2D, r0, g0, b0);
  float3 c111 = fetchLutTexel(lut2D, r1, g1, b1);

  float3 outRgb;
  if (dr >= dg) {
    if (dg >= db) {
      float3 c100 = fetchLutTexel(lut2D, r1, g0, b0);
      float3 c110 = fetchLutTexel(lut2D, r1, g1, b0);
      outRgb = (1.0 - dr) * c000 + (dr - dg) * c100 + (dg - db) * c110 + db * c111;
    } else if (dr >= db) {
      float3 c100 = fetchLutTexel(lut2D, r1, g0, b0);
      float3 c101 = fetchLutTexel(lut2D, r1, g0, b1);
      outRgb = (1.0 - dr) * c000 + (dr - db) * c100 + (db - dg) * c101 + dg * c111;
    } else {
      float3 c001 = fetchLutTexel(lut2D, r0, g0, b1);
      float3 c101 = fetchLutTexel(lut2D, r1, g0, b1);
      outRgb = (1.0 - db) * c000 + (db - dr) * c001 + (dr - dg) * c101 + dg * c111;
    }
  } else {
    if (db >= dg) {
      float3 c001 = fetchLutTexel(lut2D, r0, g0, b1);
      float3 c011 = fetchLutTexel(lut2D, r0, g1, b1);
      outRgb = (1.0 - db) * c000 + (db - dg) * c001 + (dg - dr) * c011 + dr * c111;
    } else if (db >= dr) {
      float3 c010 = fetchLutTexel(lut2D, r0, g1, b0);
      float3 c011 = fetchLutTexel(lut2D, r0, g1, b1);
      outRgb = (1.0 - dg) * c000 + (dg - db) * c010 + (db - dr) * c011 + dr * c111;
    } else {
      float3 c010 = fetchLutTexel(lut2D, r0, g1, b0);
      float3 c110 = fetchLutTexel(lut2D, r1, g1, b0);
      outRgb = (1.0 - dg) * c000 + (dg - dr) * c010 + (dr - db) * c110 + db * c111;
    }
  }
  return clamp(outRgb, 0.0, 1.0);
}

static inline float applyToneScalar(float x, float highlightVal, float shadowVal) {
  float xc = clamp(x, 0.0, 1.0);
  // Shadow dial (Fujifilm V2): negative lifts shadows, positive deepens shadows
  float shWeight = pow(1.0 - xc, 2.2) * xc * 2.4;
  float shDelta = -shadowVal * 0.085 * shWeight;

  // Highlight dial: negative softens/recovers highlights, positive adds bright punch
  // Negative H softens the shoulder but keeps clipped white at 1.0 (was dimming whites to ~230).
  float hiWeight = pow(xc, 1.8) * (1.0 - xc * 0.35);
  if (highlightVal < 0.0) hiWeight *= 1.0 - smoothstep(0.75, 1.0, xc);
  float hiDelta = highlightVal * 0.075 * hiWeight;

  return clamp(xc + shDelta + hiDelta, 0.0, 1.0);
}

static inline float3 applyFilmicToneCurve(float3 lin, float highlightVal, float shadowVal) {
  if (abs(highlightVal) < 0.001 && abs(shadowVal) < 0.001) {
    return lin;
  }
  float3 srgb = linearToSrgb(lin);
  float3 curved = float3(
    applyToneScalar(srgb.r, highlightVal, shadowVal),
    applyToneScalar(srgb.g, highlightVal, shadowVal),
    applyToneScalar(srgb.b, highlightVal, shadowVal)
  );
  float lum = dot(lin, float3(0.2126, 0.7152, 0.0722));
  float sLum = linearToSrgb(float3(lum)).r;
  float cLum = applyToneScalar(sLum, highlightVal, shadowVal);
  float linCLum = srgbToLinear(float3(cLum)).r;
  float ratio = (lum > 1e-5) ? (linCLum / lum) : 1.0;

  float3 linCurved = srgbToLinear(curved);
  return clamp(mix(lin * ratio, linCurved, 0.70), 0.0, 1.0);
}

static inline float angularDistance(float a, float b) {
  float d = abs(a - b);
  if (d > 3.14159265) {
    d = 6.28318530 - d;
  }
  return d;
}

static inline float3 applyExposureBias(float3 lin, float ev) {
  if (abs(ev) <= 0.001) {
    return lin;
  }
  float gain = exp2(clamp(ev, -2.0, 2.0));
  float3 outLin = lin * gain;
  if (ev > 0.0) {
    float3 excess = max(outLin - float3(0.85), float3(0.0));
    outLin = min(outLin, float3(0.85)) + excess / (1.0 + excess * 1.4);
  }
  return outLin;
}

static inline float3 applyOpticalVignette(float3 lin, float2 uv, float vignetteVal) {
  if (vignetteVal <= 0.001) {
    return lin;
  }
  float2 d = (uv - 0.5) * 2.0;
  float r2 = dot(d, d) * 0.5;
  float falloff = smoothstep(0.18, 1.05, r2);
  float vigFactor = 1.0 - clamp(vignetteVal, 0.0, 1.0) * 0.62 * falloff;
  return lin * max(0.25, vigFactor);
}

extern "C" float4 filmGradeCore(
  coreimage::sampler src,
  coreimage::sampler lut2D,
  coreimage::sampler blurred,
  float4 wbAndDr,
  float4 toneAndColor,
  float4 chromeAndClarity,
  float4 imageMetrics,
  destination dest
) {
  float3 origSrgb = clamp(src.sample(src.coord()).rgb, 0.0, 1.0);
  float3 blurSrgb = clamp(blurred.sample(blurred.coord()).rgb, 0.0, 1.0);

  float3 lin = srgbToLinear(origSrgb);
  float3 blurLin = srgbToLinear(blurSrgb);

  // 0. Exposure Compensation (EV) in Linear RGB before WB/DR/LUT
  float exposureBias = toneAndColor.w;
  lin = applyExposureBias(lin, exposureBias);
  blurLin = applyExposureBias(blurLin, exposureBias);
  float3 exposedLin = lin;

  // 1. White Balance gains in Linear RGB
  lin = clamp(lin * wbAndDr.rgb, 0.0, 1.25);

  // 2. Dynamic Range (DR200 / DR400): highlight shoulder roll-off + local shadow lift
  float drStrength = wbAndDr.a;
  if (drStrength > 0.001) {
    float lum = dot(lin, float3(0.2126, 0.7152, 0.0722));
    float blurLum = dot(blurLin, float3(0.2126, 0.7152, 0.0722));
    float over = max(0.0, lum - 0.50);
    float compressedLum = lum - drStrength * (over * over) * 0.42;
    float shadowLift = drStrength * 0.095 * pow(max(0.0, 1.0 - blurLum), 2.4) * smoothstep(0.0, 0.08, lum);
    float targetLum = max(0.0, compressedLum + shadowLift);
    float scale = (lum > 1e-5) ? (targetLum / lum) : 1.0;
    lin = clamp(lin * scale, 0.0, 1.0);
  } else {
    lin = clamp(lin, 0.0, 1.0);
  }

  // 3. Base Film Simulation 3D LUT (Tetrahedral interpolation)
  float3 lutInput = linearToSrgb(lin);
  float3 lutSrgb = sampleLut3DTetrahedral(lut2D, lutInput);
  lin = srgbToLinear(lutSrgb);

  // 4. Filmic Tone Curve (Highlight & Shadow)
  lin = applyFilmicToneCurve(lin, toneAndColor.x, toneAndColor.y);

  // 5. OKLab / OKLCH Color Science (Color/Vibrance, Color Chrome, Color Chrome FX Blue)
  float colorVal = toneAndColor.z;
  float chromeStrength = chromeAndClarity.x;
  float chromeBlueStrength = chromeAndClarity.y;

  if (abs(colorVal) > 0.001 || chromeStrength > 0.001 || chromeBlueStrength > 0.001) {
    float3 lab = linearRgbToOklab(lin);
    float chroma = sqrt(lab.y * lab.y + lab.z * lab.z);
    float hue = atan2(lab.z, lab.y);
    if (hue < 0.0) hue += 6.28318530;

    // Skin-tone protection around ~42 deg (0.73 rad)
    float skinDist = angularDistance(hue, 0.733);
    float skinMask = exp(-(skinDist * skinDist) / (2.0 * 0.31 * 0.31))
                   * smoothstep(0.02, 0.07, chroma)
                   * (1.0 - smoothstep(0.18, 0.28, chroma));

    // Color dial (-4..+4): vibrance-weighted chroma scaling
    if (abs(colorVal) > 0.001) {
      float normC = clamp(colorVal / 4.0, -1.0, 1.0);
      float satAtten = (normC > 0.0)
        ? (1.0 - 0.45 * smoothstep(0.10, 0.30, chroma)) * (1.0 - 0.55 * skinMask)
        : (1.0 - 0.25 * skinMask);
      float cScale = 1.0 + normC * 0.38 * satAtten;
      lab.y *= cScale;
      lab.z *= cScale;
    }

    // Color Chrome Effect: darken L proportionally to chroma^1.6
    if (chromeStrength > 0.001) {
      float cNorm = clamp(chroma * 3.8, 0.0, 1.0);
      float darken = 1.0 - 0.14 * chromeStrength * pow(cNorm, 1.6) * smoothstep(0.12, 0.45, lab.x);
      lab.x *= darken;
    }

    // Color Chrome FX Blue: target blue/cyan band (~225..270 deg => 4.25 rad)
    if (chromeBlueStrength > 0.001) {
      float blueDist = angularDistance(hue, 4.28);
      float blueWeight = exp(-(blueDist * blueDist) / (2.0 * 0.52 * 0.52)) * smoothstep(0.02, 0.12, chroma);
      lab.x *= (1.0 - 0.15 * chromeBlueStrength * blueWeight * smoothstep(0.15, 0.50, lab.x));
      float blueBoost = 1.0 + 0.10 * chromeBlueStrength * blueWeight;
      lab.y *= blueBoost;
      lab.z *= blueBoost;
    }

    lin = clamp(oklabToLinearRgb(lab), 0.0, 1.0);
  }

  // 6. Clarity (-4..+4): positive = midtone local contrast, negative = halation / Pro-Mist bloom
  float clarityVal = chromeAndClarity.z;
  if (abs(clarityVal) > 0.001) {
    float origLum = dot(exposedLin, float3(0.2126, 0.7152, 0.0722));
    float blurLum = dot(blurLin, float3(0.2126, 0.7152, 0.0722));
    float gradLum = dot(lin, float3(0.2126, 0.7152, 0.0722));

    if (clarityVal > 0.0) {
      float detail = origLum - blurLum;
      float midtoneMask = clamp(4.0 * gradLum * (1.0 - gradLum), 0.0, 1.0);
      float strength = (clarityVal / 4.0) * 0.42;
      float targetLum = clamp(gradLum + detail * strength * midtoneMask, 0.0, 1.0);
      float ratio = (gradLum > 1e-5) ? (targetLum / gradLum) : 1.0;
      lin = clamp(lin * ratio, 0.0, 1.0);
    } else {
      float bloomAmt = (-clarityVal / 4.0) * 0.24;
      float hiGate = smoothstep(0.28, 0.90, blurLum);
      float3 bloomColor = blurLin * hiGate;
      lin = clamp(lin + bloomColor * bloomAmt * (1.0 - lin * 0.65), 0.0, 1.0);
    }
  }

  // 7. Optical Radial Vignette (0..1)
  float2 uv = clamp(dest.coord() / max(imageMetrics.xy, float2(1.0)), 0.0, 1.0);
  lin = applyOpticalVignette(lin, uv, chromeAndClarity.w);

  return float4(linearToSrgb(lin), 1.0);
}

extern "C" float4 filmDetailAndGrain(
  coreimage::sampler graded,
  coreimage::sampler smallBlur,
  coreimage::sampler original,
  coreimage::sampler grainTex,
  float4 detailParams,
  float4 grainParams,
  destination dest
) {
  float3 rgb = clamp(graded.sample(graded.coord()).rgb, 0.0, 1.0);
  float3 blurRgb = clamp(smallBlur.sample(smallBlur.coord()).rgb, 0.0, 1.0);
  float3 origRgb = clamp(original.sample(original.coord()).rgb, 0.0, 1.0);

  float sharpness = detailParams.x;
  float noiseReduction = detailParams.y;
  float intensity = clamp(detailParams.z, 0.0, 1.0);
  float shortEdge = max(480.0, detailParams.w);

  // 1. Sharpness & Noise Reduction
  if (noiseReduction > 0.001) {
    float3 diff = rgb - blurRgb;
    float edgeMask = exp(-dot(diff, diff) * 140.0);
    float nrBlend = clamp((noiseReduction / 4.0) * 0.45 * edgeMask, 0.0, 0.55);
    rgb = mix(rgb, blurRgb, nrBlend);
  }

  if (sharpness > 0.001) {
    float3 hp = rgb - blurRgb;
    float mag = length(hp);
    float threshMask = smoothstep(0.010, 0.032, mag);
    float amount = (sharpness / 4.0) * 0.65 * threshMask;
    rgb = clamp(rgb + hp * amount, 0.0, 1.0);
  } else if (sharpness < -0.001) {
    float softenBlend = clamp((-sharpness / 4.0) * 0.42, 0.0, 0.45);
    rgb = mix(rgb, blurRgb, softenBlend);
  }

  // 2. Organic Scanned 35mm Film Grain (luminance-masked midtone bell curve)
  float grainStrength = grainParams.x;
  float grainScale = max(0.35, grainParams.y);
  if (grainStrength > 0.001) {
    float pxScale = (1600.0 / shortEdge) / grainScale;
    float2 p = dest.coord() * pxScale + float2(grainParams.z * 512.0, grainParams.w * 512.0);
    float2 wrapped = fract(p / 512.0) * 511.0 + 0.5;
    float g = grainTex.sample(grainTex.transform(wrapped)).r - 0.5;

    float lum = dot(rgb, float3(0.2126, 0.7152, 0.0722));
    float env = smoothstep(0.0, 0.25, lum) * (1.0 - smoothstep(0.70, 1.0, lum)) * 0.85 + 0.15;
    rgb = clamp(rgb + float3(g * grainStrength * 0.22 * env), 0.0, 1.0);
  }

  // 3. Intensity mix with original
  float3 finalRgb = mix(origRgb, rgb, intensity);
  return float4(clamp(finalRgb, 0.0, 1.0), 1.0);
}
