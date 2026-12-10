package co.q7labs.shotcoachai

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.EGLContext
import android.opengl.EGLDisplay
import android.opengl.EGLSurface
import android.opengl.GLES20
import android.opengl.GLES30
import android.opengl.GLUtils
import android.os.Build
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

data class FilmRecipeRenderParams(
  val lutId: String,
  val wbMode: String,
  val redShift: Float,
  val blueShift: Float,
  val dynamicRange: Float,
  val highlight: Float,
  val shadow: Float,
  val color: Float,
  val colorChrome: Float,
  val colorChromeBlue: Float,
  val clarity: Float,
  val sharpness: Float,
  val noiseReduction: Float,
  val grainEnabled: Boolean,
  val grainSize: Float,
  val grainStrength: Float,
  val intensity: Float,
  val maxOutputEdge: Int,
  val seed: Float
)

data class FilmRecipeRenderResult(
  val uri: String,
  val width: Int,
  val height: Int,
  val elapsedMs: Long
)

class FilmRecipeGlRenderer(private val context: Context) {
  companion object {
    private const val LUT_SIZE = 33
    private const val GRAIN_SIZE = 512
    private const val EGL_OPENGL_ES3_BIT_KHR = 0x0040

    private val QUAD_VERTICES = floatArrayOf(
      -1f, -1f, 0f, 0f,
      1f, -1f, 1f, 0f,
      -1f, 1f, 0f, 1f,
      1f, 1f, 1f, 1f
    )

    private const val VERTEX_SHADER = """#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec2 aUv;
out vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
"""

    private const val BLUR_FRAGMENT_SHADER = """#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uTexelOffset;
uniform int uTaps;
in vec2 vUv;
out vec4 fragColor;

void main() {
  if (uTaps <= 5) {
    vec3 sum = texture(uTex, vUv).rgb * 0.227027;
    sum += texture(uTex, vUv + uTexelOffset * 1.384615).rgb * 0.316216;
    sum += texture(uTex, vUv - uTexelOffset * 1.384615).rgb * 0.316216;
    sum += texture(uTex, vUv + uTexelOffset * 3.230769).rgb * 0.070270;
    sum += texture(uTex, vUv - uTexelOffset * 3.230769).rgb * 0.070270;
    fragColor = vec4(sum, 1.0);
  } else {
    vec3 sum = texture(uTex, vUv).rgb * 0.197448;
    sum += (texture(uTex, vUv + uTexelOffset * 1.0).rgb + texture(uTex, vUv - uTexelOffset * 1.0).rgb) * 0.174697;
    sum += (texture(uTex, vUv + uTexelOffset * 2.0).rgb + texture(uTex, vUv - uTexelOffset * 2.0).rgb) * 0.120985;
    sum += (texture(uTex, vUv + uTexelOffset * 3.0).rgb + texture(uTex, vUv - uTexelOffset * 3.0).rgb) * 0.065591;
    sum += (texture(uTex, vUv + uTexelOffset * 4.0).rgb + texture(uTex, vUv - uTexelOffset * 4.0).rgb) * 0.027835;
    sum += (texture(uTex, vUv + uTexelOffset * 5.0).rgb + texture(uTex, vUv - uTexelOffset * 5.0).rgb) * 0.012168;
    fragColor = vec4(sum, 1.0);
  }
}
"""

    private const val GRADE_FRAGMENT_SHADER = """#version 300 es
precision highp float;
precision highp sampler3D;

uniform sampler2D uSrc;
uniform sampler3D uLut3D;
uniform sampler2D uBlurred;
uniform vec4 uWbAndDr;
uniform vec4 uToneAndColor;
uniform vec4 uChromeAndClarity;

in vec2 vUv;
out vec4 fragColor;

vec3 srgbToLinear(vec3 c) {
  vec3 clamped = clamp(c, 0.0, 1.0);
  vec3 low = clamped / 12.92;
  vec3 high = pow((clamped + 0.055) / 1.055, vec3(2.4));
  return mix(high, low, lessThanEqual(clamped, vec3(0.04045)));
}

vec3 linearToSrgb(vec3 c) {
  vec3 clamped = clamp(c, 0.0, 1.0);
  vec3 low = clamped * 12.92;
  vec3 high = 1.055 * pow(clamped, vec3(1.0 / 2.4)) - 0.055;
  return mix(high, low, lessThanEqual(clamped, vec3(0.0031308)));
}

vec3 linearRgbToOklab(vec3 rgb) {
  float l = 0.4122214708 * rgb.r + 0.5363325363 * rgb.g + 0.0514459929 * rgb.b;
  float m = 0.2119034982 * rgb.r + 0.6806995451 * rgb.g + 0.1073969566 * rgb.b;
  float s = 0.0883024619 * rgb.r + 0.2817188376 * rgb.g + 0.6299787005 * rgb.b;

  float l_ = pow(max(0.0, l), 1.0 / 3.0);
  float m_ = pow(max(0.0, m), 1.0 / 3.0);
  float s_ = pow(max(0.0, s), 1.0 / 3.0);

  return vec3(
    0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
    1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
    0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_
  );
}

vec3 oklabToLinearRgb(vec3 lab) {
  float l_ = lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z;
  float m_ = lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z;
  float s_ = lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z;

  float l = l_ * l_ * l_;
  float m = m_ * m_ * m_;
  float s = s_ * s_ * s_;

  return vec3(
    +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  );
}

vec3 fetchLutTexel(int r, int g, int b) {
  return texelFetch(uLut3D, ivec3(r, g, b), 0).rgb;
}

vec3 sampleLut3DTetrahedral(vec3 srgb) {
  vec3 scaled = clamp(srgb, 0.0, 1.0) * 32.0;
  int r0 = min(31, int(floor(scaled.r)));
  int g0 = min(31, int(floor(scaled.g)));
  int b0 = min(31, int(floor(scaled.b)));

  int r1 = r0 + 1;
  int g1 = g0 + 1;
  int b1 = b0 + 1;

  float dr = scaled.r - float(r0);
  float dg = scaled.g - float(g0);
  float db = scaled.b - float(b0);

  vec3 c000 = fetchLutTexel(r0, g0, b0);
  vec3 c111 = fetchLutTexel(r1, g1, b1);

  vec3 outRgb;
  if (dr >= dg) {
    if (dg >= db) {
      vec3 c100 = fetchLutTexel(r1, g0, b0);
      vec3 c110 = fetchLutTexel(r1, g1, b0);
      outRgb = (1.0 - dr) * c000 + (dr - dg) * c100 + (dg - db) * c110 + db * c111;
    } else if (dr >= db) {
      vec3 c100 = fetchLutTexel(r1, g0, b0);
      vec3 c101 = fetchLutTexel(r1, g0, b1);
      outRgb = (1.0 - dr) * c000 + (dr - db) * c100 + (db - dg) * c101 + dg * c111;
    } else {
      vec3 c001 = fetchLutTexel(r0, g0, b1);
      vec3 c101 = fetchLutTexel(r1, g0, b1);
      outRgb = (1.0 - db) * c000 + (db - dr) * c001 + (dr - dg) * c101 + dg * c111;
    }
  } else {
    if (db >= dg) {
      vec3 c001 = fetchLutTexel(r0, g0, b1);
      vec3 c011 = fetchLutTexel(r0, g1, b1);
      outRgb = (1.0 - db) * c000 + (db - dg) * c001 + (dg - dr) * c011 + dr * c111;
    } else if (db >= dr) {
      vec3 c010 = fetchLutTexel(r0, g1, b0);
      vec3 c011 = fetchLutTexel(r0, g1, b1);
      outRgb = (1.0 - dg) * c000 + (dg - db) * c010 + (db - dr) * c011 + dr * c111;
    } else {
      vec3 c010 = fetchLutTexel(r0, g1, b0);
      vec3 c110 = fetchLutTexel(r1, g1, b0);
      outRgb = (1.0 - dg) * c000 + (dg - dr) * c010 + (dr - db) * c110 + db * c111;
    }
  }
  return clamp(outRgb, 0.0, 1.0);
}

float applyToneScalar(float x, float highlightVal, float shadowVal) {
  float xc = clamp(x, 0.0, 1.0);
  float shWeight = pow(1.0 - xc, 2.2) * xc * 2.4;
  float shDelta = -shadowVal * 0.085 * shWeight;
  float hiWeight = pow(xc, 1.8) * (1.0 - xc * 0.35);
  float hiDelta = highlightVal * 0.075 * hiWeight;
  return clamp(xc + shDelta + hiDelta, 0.0, 1.0);
}

vec3 applyFilmicToneCurve(vec3 lin, float highlightVal, float shadowVal) {
  if (abs(highlightVal) < 0.001 && abs(shadowVal) < 0.001) {
    return lin;
  }
  vec3 srgb = linearToSrgb(lin);
  vec3 curved = vec3(
    applyToneScalar(srgb.r, highlightVal, shadowVal),
    applyToneScalar(srgb.g, highlightVal, shadowVal),
    applyToneScalar(srgb.b, highlightVal, shadowVal)
  );
  float lum = dot(lin, vec3(0.2126, 0.7152, 0.0722));
  float sLum = linearToSrgb(vec3(lum)).r;
  float cLum = applyToneScalar(sLum, highlightVal, shadowVal);
  float linCLum = srgbToLinear(vec3(cLum)).r;
  float ratio = (lum > 1e-5) ? (linCLum / lum) : 1.0;
  vec3 linCurved = srgbToLinear(curved);
  return clamp(mix(lin * ratio, linCurved, 0.70), 0.0, 1.0);
}

float angularDistance(float a, float b) {
  float d = abs(a - b);
  if (d > 3.14159265) {
    d = 6.28318530 - d;
  }
  return d;
}

void main() {
  vec3 origSrgb = clamp(texture(uSrc, vUv).rgb, 0.0, 1.0);
  vec3 blurSrgb = clamp(texture(uBlurred, vUv).rgb, 0.0, 1.0);

  vec3 lin = srgbToLinear(origSrgb);
  vec3 blurLin = srgbToLinear(blurSrgb);

  lin = clamp(lin * uWbAndDr.rgb, 0.0, 1.25);

  float drStrength = uWbAndDr.a;
  if (drStrength > 0.001) {
    float lum = dot(lin, vec3(0.2126, 0.7152, 0.0722));
    float blurLum = dot(blurLin, vec3(0.2126, 0.7152, 0.0722));
    float over = max(0.0, lum - 0.50);
    float compressedLum = lum - drStrength * (over * over) * 0.42;
    float shadowLift = drStrength * 0.095 * pow(max(0.0, 1.0 - blurLum), 2.4) * smoothstep(0.0, 0.08, lum);
    float targetLum = max(0.0, compressedLum + shadowLift);
    float scale = (lum > 1e-5) ? (targetLum / lum) : 1.0;
    lin = clamp(lin * scale, 0.0, 1.0);
  } else {
    lin = clamp(lin, 0.0, 1.0);
  }

  vec3 lutInput = linearToSrgb(lin);
  vec3 lutSrgb = sampleLut3DTetrahedral(lutInput);
  lin = srgbToLinear(lutSrgb);

  lin = applyFilmicToneCurve(lin, uToneAndColor.x, uToneAndColor.y);

  float colorVal = uToneAndColor.z;
  float chromeStrength = uChromeAndClarity.x;
  float chromeBlueStrength = uChromeAndClarity.y;

  if (abs(colorVal) > 0.001 || chromeStrength > 0.001 || chromeBlueStrength > 0.001) {
    vec3 lab = linearRgbToOklab(lin);
    float chroma = sqrt(lab.y * lab.y + lab.z * lab.z);
    float hue = atan(lab.z, lab.y);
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

  float clarityVal = uChromeAndClarity.z;
  if (abs(clarityVal) > 0.001) {
    float origLum = dot(srgbToLinear(origSrgb), vec3(0.2126, 0.7152, 0.0722));
    float blurLum = dot(blurLin, vec3(0.2126, 0.7152, 0.0722));
    float gradLum = dot(lin, vec3(0.2126, 0.7152, 0.0722));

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
      vec3 bloomColor = blurLin * hiGate;
      lin = clamp(lin + bloomColor * bloomAmt * (1.0 - lin * 0.65), 0.0, 1.0);
    }
  }

  fragColor = vec4(linearToSrgb(lin), 1.0);
}
"""

    private const val DETAIL_GRAIN_FRAGMENT_SHADER = """#version 300 es
precision highp float;

uniform sampler2D uGraded;
uniform sampler2D uSmallBlur;
uniform sampler2D uOriginal;
uniform sampler2D uGrainTex;
uniform vec4 uDetailParams;
uniform vec4 uGrainParams;

in vec2 vUv;
out vec4 fragColor;

void main() {
  vec3 rgb = clamp(texture(uGraded, vUv).rgb, 0.0, 1.0);
  vec3 blurRgb = clamp(texture(uSmallBlur, vUv).rgb, 0.0, 1.0);
  vec3 origRgb = clamp(texture(uOriginal, vUv).rgb, 0.0, 1.0);

  float sharpness = uDetailParams.x;
  float noiseReduction = uDetailParams.y;
  float intensity = clamp(uDetailParams.z, 0.0, 1.0);
  float shortEdge = max(480.0, uDetailParams.w);

  if (noiseReduction > 0.001) {
    vec3 diff = rgb - blurRgb;
    float edgeMask = exp(-dot(diff, diff) * 140.0);
    float nrBlend = clamp((noiseReduction / 4.0) * 0.45 * edgeMask, 0.0, 0.55);
    rgb = mix(rgb, blurRgb, nrBlend);
  }

  if (sharpness > 0.001) {
    vec3 hp = rgb - blurRgb;
    float mag = length(hp);
    float threshMask = smoothstep(0.010, 0.032, mag);
    float amount = (sharpness / 4.0) * 0.65 * threshMask;
    rgb = clamp(rgb + hp * amount, 0.0, 1.0);
  } else if (sharpness < -0.001) {
    float softenBlend = clamp((-sharpness / 4.0) * 0.42, 0.0, 0.45);
    rgb = mix(rgb, blurRgb, softenBlend);
  }

  float grainStrength = uGrainParams.x;
  float grainScale = max(0.35, uGrainParams.y);
  if (grainStrength > 0.001) {
    float pxScale = (1600.0 / shortEdge) / grainScale;
    vec2 grainUv = (gl_FragCoord.xy * pxScale) / 512.0 + vec2(uGrainParams.z, uGrainParams.w);
    float g = texture(uGrainTex, grainUv).r - 0.5;
    float lum = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
    float env = smoothstep(0.0, 0.25, lum) * (1.0 - smoothstep(0.70, 1.0, lum)) * 0.85 + 0.15;
    rgb = clamp(rgb + vec3(g * grainStrength * 0.22 * env), 0.0, 1.0);
  }

  vec3 finalRgb = mix(origRgb, rgb, intensity);
  fragColor = vec4(clamp(finalRgb, 0.0, 1.0), 1.0);
}
"""
  }

  private val glExecutor = Executors.newSingleThreadExecutor { runnable ->
    Thread(runnable, "ShotCoachFilmGL").apply { isDaemon = true }
  }

  private var eglDisplay: EGLDisplay = EGL14.EGL_NO_DISPLAY
  private var eglContext: EGLContext = EGL14.EGL_NO_CONTEXT
  private var eglSurface: EGLSurface = EGL14.EGL_NO_SURFACE
  private var maxTextureSize = 4096
  private var supportsHalfFloatFbo = false

  private var quadBuffer: FloatBuffer? = null
  private var blurProgram = 0
  private var gradeProgram = 0
  private var detailProgram = 0
  private var grainTexId = 0
  private val lutTexCache = HashMap<String, Int>()

  fun isAvailable(): Boolean {
    return glExecutor.submit(Callable {
      try {
        ensureGlReady()
        true
      } catch (_: Throwable) {
        false
      }
    }).get()
  }

  fun applyRecipeAsync(
    imageUri: String,
    params: FilmRecipeRenderParams,
    onSuccess: (FilmRecipeRenderResult) -> Unit,
    onError: (Throwable) -> Unit
  ) {
    glExecutor.execute {
      try {
        onSuccess(applyRecipeOnGlThread(imageUri, params))
      } catch (t: Throwable) {
        onError(t)
      }
    }
  }

  fun applyRecipe(imageUri: String, params: FilmRecipeRenderParams): FilmRecipeRenderResult {
    return glExecutor.submit(Callable {
      applyRecipeOnGlThread(imageUri, params)
    }).get()
  }

  private fun applyRecipeOnGlThread(
    imageUri: String,
    params: FilmRecipeRenderParams
  ): FilmRecipeRenderResult {
      val startNs = System.nanoTime()
      ensureGlReady()

      val cappedMaxEdge = min(max(512, params.maxOutputEdge), maxTextureSize)
      val sourceBitmap = decodeOrientedBitmap(imageUri, cappedMaxEdge)
      val width = sourceBitmap.width
      val height = sourceBitmap.height

      val tempTexIds = ArrayList<Int>()
      val tempFboIds = ArrayList<Int>()
      return try {
        val srcTex = uploadBitmapTexture(sourceBitmap)
        tempTexIds.add(srcTex)
        sourceBitmap.recycle()

        val lutTex = getOrLoadLutTexture(params.lutId)
        val grainTex = getOrLoadGrainTexture()

        // Pass 1A: Quarter-res clarity blur (2 iterations of separable 11-tap Gaussian)
        val blurW = max(64, (width / 4.0f).roundToInt())
        val blurH = max(64, (height / 4.0f).roundToInt())
        val (blurTexA, blurFboA) = createRenderTarget(blurW, blurH, useHalfFloat = supportsHalfFloatFbo)
        val (blurTexB, blurFboB) = createRenderTarget(blurW, blurH, useHalfFloat = supportsHalfFloatFbo)
        tempTexIds.add(blurTexA)
        tempTexIds.add(blurTexB)
        tempFboIds.add(blurFboA)
        tempFboIds.add(blurFboB)

        // Downscale + H pass -> A, V pass -> B, then repeat A -> B for smooth wide radius
        val stepScale = max(1.0f, min(blurW, blurH) * 0.0045f)
        drawBlurPass(srcTex, blurFboA, blurW, blurH, stepScale / blurW, 0f, taps = 11)
        drawBlurPass(blurTexA, blurFboB, blurW, blurH, 0f, stepScale / blurH, taps = 11)
        drawBlurPass(blurTexB, blurFboA, blurW, blurH, (stepScale * 1.4f) / blurW, 0f, taps = 11)
        drawBlurPass(blurTexA, blurFboB, blurW, blurH, 0f, (stepScale * 1.4f) / blurH, taps = 11)

        // Pass 2: Fused Color Science Grade -> gradedTex
        val (gradedTex, gradedFbo) = createRenderTarget(width, height, useHalfFloat = supportsHalfFloatFbo)
        tempTexIds.add(gradedTex)
        tempFboIds.add(gradedFbo)

        val wb = computeWhiteBalanceGains(params.wbMode, params.redShift, params.blueShift)
        drawGradePass(
          srcTex = srcTex,
          lutTex = lutTex,
          blurTex = blurTexB,
          targetFbo = gradedFbo,
          width = width,
          height = height,
          wb = wb,
          params = params
        )

        // Pass 1B: Full-res small blur of graded image for sharpness / NR
        val (smallBlurTexA, smallBlurFboA) = createRenderTarget(width, height, useHalfFloat = supportsHalfFloatFbo)
        val (smallBlurTexB, smallBlurFboB) = createRenderTarget(width, height, useHalfFloat = supportsHalfFloatFbo)
        tempTexIds.add(smallBlurTexA)
        tempTexIds.add(smallBlurTexB)
        tempFboIds.add(smallBlurFboA)
        tempFboIds.add(smallBlurFboB)

        val detailStep = max(0.8f, min(width, height) * 0.0009f)
        drawBlurPass(gradedTex, smallBlurFboA, width, height, detailStep / width, 0f, taps = 5)
        drawBlurPass(smallBlurTexA, smallBlurFboB, width, height, 0f, detailStep / height, taps = 5)

        // Pass 3: Detail & Analog Grain -> RGBA8 FBO for glReadPixels
        val (outTex, outFbo) = createRenderTarget(width, height, useHalfFloat = false)
        tempTexIds.add(outTex)
        tempFboIds.add(outFbo)

        drawDetailAndGrainPass(
          gradedTex = gradedTex,
          smallBlurTex = smallBlurTexB,
          originalTex = srcTex,
          grainTex = grainTex,
          targetFbo = outFbo,
          width = width,
          height = height,
          params = params
        )

        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, outFbo)
        val pixelBuffer = ByteBuffer.allocateDirect(width * height * 4).order(ByteOrder.nativeOrder())
        GLES30.glReadPixels(0, 0, width, height, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, pixelBuffer)
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0)

        pixelBuffer.rewind()
        val outBitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        outBitmap.copyPixelsFromBuffer(pixelBuffer)

        val outFile = saveBitmapAsJpeg(outBitmap)
        outBitmap.recycle()

        val elapsedMs = (System.nanoTime() - startNs) / 1_000_000L
        FilmRecipeRenderResult(
          uri = "file://${outFile.absolutePath}",
          width = width,
          height = height,
          elapsedMs = elapsedMs
        )
      } finally {
        if (tempFboIds.isNotEmpty()) {
          val arr = tempFboIds.toIntArray()
          GLES30.glDeleteFramebuffers(arr.size, arr, 0)
        }
        if (tempTexIds.isNotEmpty()) {
          val arr = tempTexIds.toIntArray()
          GLES30.glDeleteTextures(arr.size, arr, 0)
        }
      }
  }

  private fun ensureGlReady() {
    if (eglContext != EGL14.EGL_NO_CONTEXT && gradeProgram != 0) {
      EGL14.eglMakeCurrent(eglDisplay, eglSurface, eglSurface, eglContext)
      return
    }

    eglDisplay = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
    if (eglDisplay == EGL14.EGL_NO_DISPLAY) {
      throw IllegalStateException("eglGetDisplay failed")
    }
    val version = IntArray(2)
    if (!EGL14.eglInitialize(eglDisplay, version, 0, version, 1)) {
      throw IllegalStateException("eglInitialize failed")
    }

    val configAttribs = intArrayOf(
      EGL14.EGL_RENDERABLE_TYPE, EGL_OPENGL_ES3_BIT_KHR,
      EGL14.EGL_SURFACE_TYPE, EGL14.EGL_PBUFFER_BIT,
      EGL14.EGL_RED_SIZE, 8,
      EGL14.EGL_GREEN_SIZE, 8,
      EGL14.EGL_BLUE_SIZE, 8,
      EGL14.EGL_ALPHA_SIZE, 8,
      EGL14.EGL_NONE
    )
    val configs = arrayOfNulls<EGLConfig>(1)
    val numConfigs = IntArray(1)
    if (!EGL14.eglChooseConfig(eglDisplay, configAttribs, 0, configs, 0, 1, numConfigs, 0) || numConfigs[0] == 0) {
      throw IllegalStateException("eglChooseConfig for ES 3.0 failed")
    }
    val config = configs[0]!!

    val ctxAttribs = intArrayOf(
      EGL14.EGL_CONTEXT_CLIENT_VERSION, 3,
      EGL14.EGL_NONE
    )
    eglContext = EGL14.eglCreateContext(eglDisplay, config, EGL14.EGL_NO_CONTEXT, ctxAttribs, 0)
    if (eglContext == EGL14.EGL_NO_CONTEXT) {
      throw IllegalStateException("eglCreateContext failed")
    }

    val surfAttribs = intArrayOf(
      EGL14.EGL_WIDTH, 1,
      EGL14.EGL_HEIGHT, 1,
      EGL14.EGL_NONE
    )
    eglSurface = EGL14.eglCreatePbufferSurface(eglDisplay, config, surfAttribs, 0)
    if (eglSurface == EGL14.EGL_NO_SURFACE) {
      throw IllegalStateException("eglCreatePbufferSurface failed")
    }

    if (!EGL14.eglMakeCurrent(eglDisplay, eglSurface, eglSurface, eglContext)) {
      throw IllegalStateException("eglMakeCurrent failed")
    }

    val maxTex = IntArray(1)
    GLES30.glGetIntegerv(GLES30.GL_MAX_TEXTURE_SIZE, maxTex, 0)
    maxTextureSize = max(2048, maxTex[0])

    val extensions = GLES30.glGetString(GLES30.GL_EXTENSIONS) ?: ""
    supportsHalfFloatFbo =
      extensions.contains("EXT_color_buffer_float") ||
      extensions.contains("EXT_color_buffer_half_float")

    quadBuffer = ByteBuffer
      .allocateDirect(QUAD_VERTICES.size * 4)
      .order(ByteOrder.nativeOrder())
      .asFloatBuffer()
      .apply {
        put(QUAD_VERTICES)
        position(0)
      }

    blurProgram = createProgram(VERTEX_SHADER, BLUR_FRAGMENT_SHADER)
    gradeProgram = createProgram(VERTEX_SHADER, GRADE_FRAGMENT_SHADER)
    detailProgram = createProgram(VERTEX_SHADER, DETAIL_GRAIN_FRAGMENT_SHADER)
  }

  private fun createProgram(vertexSrc: String, fragmentSrc: String): Int {
    val vs = compileShader(GLES30.GL_VERTEX_SHADER, vertexSrc)
    val fs = compileShader(GLES30.GL_FRAGMENT_SHADER, fragmentSrc)
    val program = GLES30.glCreateProgram()
    GLES30.glAttachShader(program, vs)
    GLES30.glAttachShader(program, fs)
    GLES30.glLinkProgram(program)
    val linkStatus = IntArray(1)
    GLES30.glGetProgramiv(program, GLES30.GL_LINK_STATUS, linkStatus, 0)
    GLES30.glDeleteShader(vs)
    GLES30.glDeleteShader(fs)
    if (linkStatus[0] == 0) {
      val log = GLES30.glGetProgramInfoLog(program)
      GLES30.glDeleteProgram(program)
      throw IllegalStateException("GL program link failed: $log")
    }
    return program
  }

  private fun compileShader(type: Int, src: String): Int {
    val shader = GLES30.glCreateShader(type)
    GLES30.glShaderSource(shader, src)
    GLES30.glCompileShader(shader)
    val status = IntArray(1)
    GLES30.glGetShaderiv(shader, GLES30.GL_COMPILE_STATUS, status, 0)
    if (status[0] == 0) {
      val log = GLES30.glGetShaderInfoLog(shader)
      GLES30.glDeleteShader(shader)
      throw IllegalStateException("GL shader compile failed: $log")
    }
    return shader
  }

  private fun bindQuadAttributes() {
    val buf = quadBuffer ?: return
    buf.position(0)
    GLES30.glEnableVertexAttribArray(0)
    GLES30.glVertexAttribPointer(0, 2, GLES30.GL_FLOAT, false, 16, buf)
    buf.position(2)
    GLES30.glEnableVertexAttribArray(1)
    GLES30.glVertexAttribPointer(1, 2, GLES30.GL_FLOAT, false, 16, buf)
  }

  private fun drawBlurPass(
    srcTex: Int,
    targetFbo: Int,
    width: Int,
    height: Int,
    offsetX: Float,
    offsetY: Float,
    taps: Int
  ) {
    GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, targetFbo)
    GLES30.glViewport(0, 0, width, height)
    GLES30.glUseProgram(blurProgram)
    bindQuadAttributes()

    GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
    GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, srcTex)
    GLES30.glUniform1i(GLES30.glGetUniformLocation(blurProgram, "uTex"), 0)
    GLES30.glUniform2f(GLES30.glGetUniformLocation(blurProgram, "uTexelOffset"), offsetX, offsetY)
    GLES30.glUniform1i(GLES30.glGetUniformLocation(blurProgram, "uTaps"), taps)

    GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)
  }

  private fun drawGradePass(
    srcTex: Int,
    lutTex: Int,
    blurTex: Int,
    targetFbo: Int,
    width: Int,
    height: Int,
    wb: Triple<Float, Float, Float>,
    params: FilmRecipeRenderParams
  ) {
    GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, targetFbo)
    GLES30.glViewport(0, 0, width, height)
    GLES30.glUseProgram(gradeProgram)
    bindQuadAttributes()

    GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
    GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, srcTex)
    GLES30.glUniform1i(GLES30.glGetUniformLocation(gradeProgram, "uSrc"), 0)

    GLES30.glActiveTexture(GLES30.GL_TEXTURE1)
    GLES30.glBindTexture(GLES30.GL_TEXTURE_3D, lutTex)
    GLES30.glUniform1i(GLES30.glGetUniformLocation(gradeProgram, "uLut3D"), 1)

    GLES30.glActiveTexture(GLES30.GL_TEXTURE2)
    GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, blurTex)
    GLES30.glUniform1i(GLES30.glGetUniformLocation(gradeProgram, "uBlurred"), 2)

    GLES30.glUniform4f(
      GLES30.glGetUniformLocation(gradeProgram, "uWbAndDr"),
      wb.first,
      wb.second,
      wb.third,
      params.dynamicRange
    )
    GLES30.glUniform4f(
      GLES30.glGetUniformLocation(gradeProgram, "uToneAndColor"),
      params.highlight,
      params.shadow,
      params.color,
      0f
    )
    GLES30.glUniform4f(
      GLES30.glGetUniformLocation(gradeProgram, "uChromeAndClarity"),
      params.colorChrome,
      params.colorChromeBlue,
      params.clarity,
      0f
    )

    GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)
  }

  private fun drawDetailAndGrainPass(
    gradedTex: Int,
    smallBlurTex: Int,
    originalTex: Int,
    grainTex: Int,
    targetFbo: Int,
    width: Int,
    height: Int,
    params: FilmRecipeRenderParams
  ) {
    GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, targetFbo)
    GLES30.glViewport(0, 0, width, height)
    GLES30.glUseProgram(detailProgram)
    bindQuadAttributes()

    GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
    GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, gradedTex)
    GLES30.glUniform1i(GLES30.glGetUniformLocation(detailProgram, "uGraded"), 0)

    GLES30.glActiveTexture(GLES30.GL_TEXTURE1)
    GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, smallBlurTex)
    GLES30.glUniform1i(GLES30.glGetUniformLocation(detailProgram, "uSmallBlur"), 1)

    GLES30.glActiveTexture(GLES30.GL_TEXTURE2)
    GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, originalTex)
    GLES30.glUniform1i(GLES30.glGetUniformLocation(detailProgram, "uOriginal"), 2)

    GLES30.glActiveTexture(GLES30.GL_TEXTURE3)
    GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, grainTex)
    GLES30.glUniform1i(GLES30.glGetUniformLocation(detailProgram, "uGrainTex"), 3)

    val shortEdge = max(1, min(width, height)).toFloat()
    val grainStrength = if (params.grainEnabled) params.grainStrength else 0f
    val seedX = abs(params.seed % 1f)
    val seedY = abs((params.seed * 1.6180339f) % 1f)

    GLES30.glUniform4f(
      GLES30.glGetUniformLocation(detailProgram, "uDetailParams"),
      params.sharpness,
      params.noiseReduction,
      params.intensity,
      shortEdge
    )
    GLES30.glUniform4f(
      GLES30.glGetUniformLocation(detailProgram, "uGrainParams"),
      grainStrength,
      params.grainSize,
      seedX,
      seedY
    )

    GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)
  }

  private fun createRenderTarget(width: Int, height: Int, useHalfFloat: Boolean): Pair<Int, Int> {
    val tex = IntArray(1)
    val fbo = IntArray(1)
    GLES30.glGenTextures(1, tex, 0)
    GLES30.glGenFramebuffers(1, fbo, 0)

    fun configure(halfFloat: Boolean): Boolean {
      GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, tex[0])
      GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR)
      GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
      GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE)
      GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE)

      if (halfFloat) {
        GLES30.glTexImage2D(
          GLES30.GL_TEXTURE_2D,
          0,
          GLES30.GL_RGBA16F,
          width,
          height,
          0,
          GLES30.GL_RGBA,
          GLES30.GL_HALF_FLOAT,
          null
        )
      } else {
        GLES30.glTexImage2D(
          GLES30.GL_TEXTURE_2D,
          0,
          GLES30.GL_RGBA8,
          width,
          height,
          0,
          GLES30.GL_RGBA,
          GLES30.GL_UNSIGNED_BYTE,
          null
        )
      }

      GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbo[0])
      GLES30.glFramebufferTexture2D(
        GLES30.GL_FRAMEBUFFER,
        GLES30.GL_COLOR_ATTACHMENT0,
        GLES30.GL_TEXTURE_2D,
        tex[0],
        0
      )
      return GLES30.glCheckFramebufferStatus(GLES30.GL_FRAMEBUFFER) == GLES30.GL_FRAMEBUFFER_COMPLETE
    }

    var ok = configure(useHalfFloat)
    if (!ok && useHalfFloat) {
      supportsHalfFloatFbo = false
      ok = configure(false)
    }
    if (!ok) {
      GLES30.glDeleteFramebuffers(1, fbo, 0)
      GLES30.glDeleteTextures(1, tex, 0)
      throw IllegalStateException("Framebuffer incomplete for ${width}x${height}")
    }
    return Pair(tex[0], fbo[0])
  }

  private fun uploadBitmapTexture(bitmap: Bitmap): Int {
    val tex = IntArray(1)
    GLES30.glGenTextures(1, tex, 0)
    GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, tex[0])
    GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR)
    GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
    GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE)
    GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE)
    GLUtils.texImage2D(GLES30.GL_TEXTURE_2D, 0, bitmap, 0)
    return tex[0]
  }

  private fun getOrLoadLutTexture(lutId: String): Int {
    lutTexCache[lutId]?.let { return it }
    val safeId = lutId.replace("/", "")
    val bytes = context.assets.open("film/$safeId.lut3d").use { it.readBytes() }
    val expected = LUT_SIZE * LUT_SIZE * LUT_SIZE * 4
    require(bytes.size == expected) { "Invalid LUT size for $safeId: ${bytes.size}" }

    val buf = ByteBuffer.allocateDirect(bytes.size).order(ByteOrder.nativeOrder())
    buf.put(bytes)
    buf.position(0)

    val tex = IntArray(1)
    GLES30.glGenTextures(1, tex, 0)
    GLES30.glBindTexture(GLES30.GL_TEXTURE_3D, tex[0])
    GLES30.glPixelStorei(GLES30.GL_UNPACK_ALIGNMENT, 1)
    GLES30.glTexParameteri(GLES30.GL_TEXTURE_3D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_NEAREST)
    GLES30.glTexParameteri(GLES30.GL_TEXTURE_3D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_NEAREST)
    GLES30.glTexParameteri(GLES30.GL_TEXTURE_3D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE)
    GLES30.glTexParameteri(GLES30.GL_TEXTURE_3D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE)
    GLES30.glTexParameteri(GLES30.GL_TEXTURE_3D, GLES30.GL_TEXTURE_WRAP_R, GLES30.GL_CLAMP_TO_EDGE)
    GLES30.glTexImage3D(
      GLES30.GL_TEXTURE_3D,
      0,
      GLES30.GL_RGBA8,
      LUT_SIZE,
      LUT_SIZE,
      LUT_SIZE,
      0,
      GLES30.GL_RGBA,
      GLES30.GL_UNSIGNED_BYTE,
      buf
    )
    lutTexCache[lutId] = tex[0]
    return tex[0]
  }

  private fun getOrLoadGrainTexture(): Int {
    if (grainTexId != 0) return grainTexId
    val bytes = context.assets.open("film/film_grain_512.raw").use { it.readBytes() }
    val expected = GRAIN_SIZE * GRAIN_SIZE
    require(bytes.size == expected) { "Invalid grain size: ${bytes.size}" }

    val buf = ByteBuffer.allocateDirect(bytes.size).order(ByteOrder.nativeOrder())
    buf.put(bytes)
    buf.position(0)

    val tex = IntArray(1)
    GLES30.glGenTextures(1, tex, 0)
    GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, tex[0])
    GLES30.glPixelStorei(GLES30.GL_UNPACK_ALIGNMENT, 1)
    GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR)
    GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR)
    GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_REPEAT)
    GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_REPEAT)
    GLES30.glTexImage2D(
      GLES30.GL_TEXTURE_2D,
      0,
      GLES30.GL_R8,
      GRAIN_SIZE,
      GRAIN_SIZE,
      0,
      GLES30.GL_RED,
      GLES30.GL_UNSIGNED_BYTE,
      buf
    )
    grainTexId = tex[0]
    return grainTexId
  }

  private fun computeWhiteBalanceGains(
    wbMode: String,
    redShift: Float,
    blueShift: Float
  ): Triple<Float, Float, Float> {
    var baseR = 1.0f
    var baseG = 1.0f
    var baseB = 1.0f

    when (wbMode) {
      "auto_white" -> {
        baseR = 0.985f; baseG = 1.0f; baseB = 1.020f
      }
      "daylight" -> {
        baseR = 1.025f; baseG = 1.0f; baseB = 0.965f
      }
      "6500k" -> {
        baseR = 1.030f; baseG = 1.0f; baseB = 0.955f
      }
      "5800k" -> {
        baseR = 1.018f; baseG = 1.0f; baseB = 0.975f
      }
      "5200k" -> {
        baseR = 1.005f; baseG = 1.0f; baseB = 0.992f
      }
      "shade" -> {
        baseR = 1.055f; baseG = 1.0f; baseB = 0.930f
      }
      "cloudy" -> {
        baseR = 1.038f; baseG = 1.0f; baseB = 0.950f
      }
      "tungsten" -> {
        baseR = 0.915f; baseG = 0.995f; baseB = 1.105f
      }
      "fluorescent_1" -> {
        baseR = 0.970f; baseG = 1.025f; baseB = 1.035f
      }
      "fluorescent_3" -> {
        baseR = 0.935f; baseG = 1.015f; baseB = 1.080f
      }
    }

    val rMul = 1.0f + redShift * 0.024f
    val bMul = 1.0f + blueShift * 0.024f
    val rawR = max(0.5f, baseR * rMul)
    val rawG = max(0.5f, baseG)
    val rawB = max(0.5f, baseB * bMul)
    val lum = 0.2126f * rawR + 0.7152f * rawG + 0.0722f * rawB
    val invLum = if (lum > 1e-4f) 1.0f / lum else 1.0f
    return Triple(rawR * invLum, rawG * invLum, rawB * invLum)
  }

  private fun openImageStream(imageUri: String): InputStream {
    if (imageUri.startsWith("content://")) {
      val uri = Uri.parse(imageUri)
      return context.contentResolver.openInputStream(uri)
        ?: throw IllegalArgumentException("Unable to open content URI: $imageUri")
    }
    val filePath = if (imageUri.startsWith("file://")) {
      Uri.parse(imageUri).path ?: imageUri.removePrefix("file://")
    } else {
      imageUri
    }
    return FileInputStream(File(filePath))
  }

  private fun readExifOrientation(imageUri: String): Int {
    return try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        openImageStream(imageUri).use { stream ->
          ExifInterface(stream).getAttributeInt(
            ExifInterface.TAG_ORIENTATION,
            ExifInterface.ORIENTATION_NORMAL
          )
        }
      } else if (!imageUri.startsWith("content://")) {
        val filePath = if (imageUri.startsWith("file://")) {
          Uri.parse(imageUri).path ?: imageUri.removePrefix("file://")
        } else {
          imageUri
        }
        ExifInterface(filePath).getAttributeInt(
          ExifInterface.TAG_ORIENTATION,
          ExifInterface.ORIENTATION_NORMAL
        )
      } else {
        ExifInterface.ORIENTATION_NORMAL
      }
    } catch (_: Throwable) {
      ExifInterface.ORIENTATION_NORMAL
    }
  }

  private fun decodeOrientedBitmap(imageUri: String, maxEdge: Int): Bitmap {
    val orientation = readExifOrientation(imageUri)

    val boundsOpts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    openImageStream(imageUri).use { stream ->
      BitmapFactory.decodeStream(stream, null, boundsOpts)
    }
    val rawW = boundsOpts.outWidth
    val rawH = boundsOpts.outHeight
    if (rawW <= 0 || rawH <= 0) {
      throw IllegalArgumentException("Failed to decode image bounds for $imageUri")
    }

    var sampleSize = 1
    while ((rawW / sampleSize) > maxEdge * 2 || (rawH / sampleSize) > maxEdge * 2) {
      sampleSize *= 2
    }

    val decodeOpts = BitmapFactory.Options().apply {
      inSampleSize = sampleSize
      inPreferredConfig = Bitmap.Config.ARGB_8888
    }
    var bitmap = openImageStream(imageUri).use { stream ->
      BitmapFactory.decodeStream(stream, null, decodeOpts)
    } ?: throw IllegalArgumentException("Failed to decode bitmap for $imageUri")

    val matrix = Matrix()
    when (orientation) {
      ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
      ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
      ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
      ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.postScale(-1f, 1f)
      ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.postScale(1f, -1f)
      ExifInterface.ORIENTATION_TRANSPOSE -> {
        matrix.postRotate(90f)
        matrix.postScale(-1f, 1f)
      }
      ExifInterface.ORIENTATION_TRANSVERSE -> {
        matrix.postRotate(270f)
        matrix.postScale(-1f, 1f)
      }
    }

    val rotated = if (!matrix.isIdentity) {
      Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true).also {
        if (it !== bitmap) bitmap.recycle()
      }
    } else {
      bitmap
    }

    val longEdge = max(rotated.width, rotated.height)
    if (longEdge > maxEdge && longEdge > 0) {
      val scale = maxEdge.toFloat() / longEdge.toFloat()
      val targetW = max(1, (rotated.width * scale).roundToInt())
      val targetH = max(1, (rotated.height * scale).roundToInt())
      return Bitmap.createScaledBitmap(rotated, targetW, targetH, true).also {
        if (it !== rotated) rotated.recycle()
      }
    }
    return rotated
  }

  private fun saveBitmapAsJpeg(bitmap: Bitmap): File {
    val dir = File(context.filesDir, "shotcoach-images")
    if (!dir.exists()) {
      dir.mkdirs()
    }
    val outFile = File(dir, "shotcoach-recipe-local-${System.currentTimeMillis()}.jpg")
    FileOutputStream(outFile).use { fos ->
      if (!bitmap.compress(Bitmap.CompressFormat.JPEG, 94, fos)) {
        throw IllegalStateException("Bitmap.compress failed for ${outFile.absolutePath}")
      }
    }
    return outFile
  }
}
