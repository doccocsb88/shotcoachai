#include <metal_stdlib>
using namespace metal;

struct LiveFilmUniforms {
  float4 cropScaleOffset; // xy = uvScale, zw = uvOffset
  float4 wbAndDr;         // rgb = wbGains, a = dynamicRange
  float4 toneAndColor;    // x = highlight, y = shadow, z = color, w = intensity
  float4 chromeParams;    // x = colorChrome, y = colorChromeBlue, z = exposureBias, w = vignette
  float4 grainParams;     // x = grainStrength, y = grainSize, z = seedFracX, w = seedFracY
  float4 viewportParams;  // x = drawableWidth, y = drawableHeight, z = shortEdge, w = 0
};

struct LiveFilmVertexOut {
  float4 position [[position]];
  float2 texCoord;
};

vertex LiveFilmVertexOut liveFilmVertex(
  uint vid [[vertex_id]],
  constant LiveFilmUniforms& u [[buffer(0)]]
) {
  constexpr float2 positions[4] = {
    float2(-1.0, -1.0),
    float2( 1.0, -1.0),
    float2(-1.0,  1.0),
    float2( 1.0,  1.0)
  };
  constexpr float2 uvs[4] = {
    float2(0.0, 1.0),
    float2(1.0, 1.0),
    float2(0.0, 0.0),
    float2(1.0, 0.0)
  };

  LiveFilmVertexOut out;
  out.position = float4(positions[vid], 0.0, 1.0);
  out.texCoord = (uvs[vid] - 0.5) * u.cropScaleOffset.xy + 0.5 + u.cropScaleOffset.zw;
  return out;
}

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

static inline float3 sampleLut3DTetrahedral(texture3d<float> lut3D, float3 srgb) {
  float3 scaled = clamp(srgb, 0.0, 1.0) * 32.0;
  uint r0 = min(31u, uint(floor(scaled.r)));
  uint g0 = min(31u, uint(floor(scaled.g)));
  uint b0 = min(31u, uint(floor(scaled.b)));

  uint r1 = r0 + 1u;
  uint g1 = g0 + 1u;
  uint b1 = b0 + 1u;

  float dr = scaled.r - float(r0);
  float dg = scaled.g - float(g0);
  float db = scaled.b - float(b0);

  float3 c000 = lut3D.read(uint3(r0, g0, b0)).rgb;
  float3 c111 = lut3D.read(uint3(r1, g1, b1)).rgb;

  float3 outRgb;
  if (dr >= dg) {
    if (dg >= db) {
      float3 c100 = lut3D.read(uint3(r1, g0, b0)).rgb;
      float3 c110 = lut3D.read(uint3(r1, g1, b0)).rgb;
      outRgb = (1.0 - dr) * c000 + (dr - dg) * c100 + (dg - db) * c110 + db * c111;
    } else if (dr >= db) {
      float3 c100 = lut3D.read(uint3(r1, g0, b0)).rgb;
      float3 c101 = lut3D.read(uint3(r1, g0, b1)).rgb;
      outRgb = (1.0 - dr) * c000 + (dr - db) * c100 + (db - dg) * c101 + dg * c111;
    } else {
      float3 c001 = lut3D.read(uint3(r0, g0, b1)).rgb;
      float3 c101 = lut3D.read(uint3(r1, g0, b1)).rgb;
      outRgb = (1.0 - db) * c000 + (db - dr) * c001 + (dr - dg) * c101 + dg * c111;
    }
  } else {
    if (db >= dg) {
      float3 c001 = lut3D.read(uint3(r0, g0, b1)).rgb;
      float3 c011 = lut3D.read(uint3(r0, g1, b1)).rgb;
      outRgb = (1.0 - db) * c000 + (db - dg) * c001 + (dg - dr) * c011 + dr * c111;
    } else if (db >= dr) {
      float3 c010 = lut3D.read(uint3(r0, g1, b0)).rgb;
      float3 c011 = lut3D.read(uint3(r0, g1, b1)).rgb;
      outRgb = (1.0 - dg) * c000 + (dg - db) * c010 + (db - dr) * c011 + dr * c111;
    } else {
      float3 c010 = lut3D.read(uint3(r0, g1, b0)).rgb;
      float3 c110 = lut3D.read(uint3(r1, g1, b0)).rgb;
      outRgb = (1.0 - dg) * c000 + (dg - dr) * c010 + (dr - db) * c110 + db * c111;
    }
  }
  return clamp(outRgb, 0.0, 1.0);
}

static inline float applyToneScalar(float x, float highlightVal, float shadowVal) {
  float xc = clamp(x, 0.0, 1.0);
  float shWeight = pow(1.0 - xc, 2.2) * xc * 2.4;
  float shDelta = -shadowVal * 0.085 * shWeight;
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

fragment float4 liveFilmFragment(
  LiveFilmVertexOut in [[stage_in]],
  texture2d<float> cameraTex [[texture(0)]],
  texture3d<float> lut3D [[texture(1)]],
  texture2d<float> grainTex [[texture(2)]],
  constant LiveFilmUniforms& u [[buffer(0)]]
) {
  constexpr sampler camSampler(coord::normalized, address::clamp_to_edge, filter::linear);
  constexpr sampler grainSampler(coord::normalized, address::repeat, filter::linear);

  float3 origSrgb = clamp(cameraTex.sample(camSampler, in.texCoord).rgb, 0.0, 1.0);
  float intensity = clamp(u.toneAndColor.w, 0.0, 1.0);
  if (intensity <= 0.005) {
    return float4(origSrgb, 1.0);
  }

  float3 lin = srgbToLinear(origSrgb);

  // 0. Exposure Compensation fallback in Linear RGB (0 when sensor EV handles it)
  lin = applyExposureBias(lin, u.chromeParams.z);

  // 1. White Balance gains in Linear RGB
  lin = clamp(lin * u.wbAndDr.rgb, 0.0, 1.25);

  // 2. Fast 1-pass Dynamic Range: highlight knee compression & shadow toe lift
  float drStrength = u.wbAndDr.a;
  if (drStrength > 0.001) {
    float lum = dot(lin, float3(0.2126, 0.7152, 0.0722));
    float over = max(0.0, lum - 0.50);
    float compressedLum = lum - drStrength * (over * over) * 0.42;
    float shadowLift = drStrength * 0.085 * pow(max(0.0, 1.0 - lum), 2.6) * smoothstep(0.0, 0.08, lum);
    float targetLum = max(0.0, compressedLum + shadowLift);
    float scale = (lum > 1e-5) ? (targetLum / lum) : 1.0;
    lin = clamp(lin * scale, 0.0, 1.0);
  } else {
    lin = clamp(lin, 0.0, 1.0);
  }

  // 3. Base Film Simulation 3D LUT (Tetrahedral interpolation)
  float3 lutInput = linearToSrgb(lin);
  float3 lutSrgb = sampleLut3DTetrahedral(lut3D, lutInput);
  lin = srgbToLinear(lutSrgb);

  // 4. Filmic Tone Curve (Highlight & Shadow)
  lin = applyFilmicToneCurve(lin, u.toneAndColor.x, u.toneAndColor.y);

  // 5. OKLab / OKLCH Color Science (Color/Vibrance, Color Chrome, Color Chrome FX Blue)
  float colorVal = u.toneAndColor.z;
  float chromeStrength = u.chromeParams.x;
  float chromeBlueStrength = u.chromeParams.y;

  if (abs(colorVal) > 0.001 || chromeStrength > 0.001 || chromeBlueStrength > 0.001) {
    float3 lab = linearRgbToOklab(lin);
    float chroma = sqrt(lab.y * lab.y + lab.z * lab.z);
    float hue = atan2(lab.z, lab.y);
    if (hue < 0.0) hue += 6.28318530;

    float skinDist = angularDistance(hue, 0.733);
    float skinMask = exp(-(skinDist * skinDist) / (2.0 * 0.31 * 0.31))
                   * smoothstep(0.02, 0.07, chroma)
                   * (1.0 - smoothstep(0.18, 0.28, chroma));

    if (abs(colorVal) > 0.001) {
      float normC = clamp(colorVal / 4.0, -1.0, 1.0);
      float satAtten = (normC > 0.0)
        ? (1.0 - 0.45 * smoothstep(0.10, 0.30, chroma)) * (1.0 - 0.55 * skinMask)
        : (1.0 - 0.25 * skinMask);
      float cScale = 1.0 + normC * 0.38 * satAtten;
      lab.y *= cScale;
      lab.z *= cScale;
    }

    if (chromeStrength > 0.001) {
      float cNorm = clamp(chroma * 3.8, 0.0, 1.0);
      float darken = 1.0 - 0.14 * chromeStrength * pow(cNorm, 1.6) * smoothstep(0.12, 0.45, lab.x);
      lab.x *= darken;
    }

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

  // 5.5 Optical Radial Vignette (0..1)
  float2 screenUv = clamp(in.position.xy / max(u.viewportParams.xy, float2(1.0)), 0.0, 1.0);
  lin = applyOpticalVignette(lin, screenUv, u.chromeParams.w);

  float3 gradedSrgb = linearToSrgb(lin);

  // 6. Organic Scanned 35mm Film Grain
  float grainStrength = u.grainParams.x;
  float grainScale = max(0.35, u.grainParams.y);
  if (grainStrength > 0.001) {
    float shortEdge = max(480.0, u.viewportParams.z);
    float pxScale = (1600.0 / shortEdge) / grainScale;
    float2 grainUv = (in.position.xy * pxScale) / 512.0 + float2(u.grainParams.z, u.grainParams.w);
    float g = grainTex.sample(grainSampler, grainUv).r - 0.5;
    float lum = dot(gradedSrgb, float3(0.2126, 0.7152, 0.0722));
    float env = smoothstep(0.0, 0.25, lum) * (1.0 - smoothstep(0.70, 1.0, lum)) * 0.85 + 0.15;
    gradedSrgb = clamp(gradedSrgb + float3(g * grainStrength * 0.22 * env), 0.0, 1.0);
  }

  float3 finalRgb = mix(origSrgb, gradedSrgb, intensity);
  return float4(clamp(finalRgb, 0.0, 1.0), 1.0);
}
