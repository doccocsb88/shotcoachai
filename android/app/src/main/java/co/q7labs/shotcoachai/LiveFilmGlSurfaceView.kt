package co.q7labs.shotcoachai

import android.content.Context
import android.graphics.SurfaceTexture
import android.opengl.GLES11Ext
import android.opengl.GLES30
import android.opengl.GLSurfaceView
import android.opengl.Matrix
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import java.util.concurrent.atomic.AtomicReference
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

class LiveFilmGlSurfaceView(context: Context) : GLSurfaceView(context), GLSurfaceView.Renderer {
  companion object {
    private const val LUT_SIZE = FilmAssetStore.LUT_SIZE
    private const val GRAIN_SIZE = FilmAssetStore.GRAIN_SIZE

    private val QUAD_VERTICES = floatArrayOf(
      -1f, -1f, 0f, 0f,
      1f, -1f, 1f, 0f,
      -1f, 1f, 0f, 1f,
      1f, 1f, 1f, 1f
    )

    internal const val VERTEX_SHADER = """#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec2 aUv;

uniform mat4 uTexMatrix;
uniform vec2 uCropScale;
uniform float uMirrorX;
uniform float uFallbackRotDeg;

out vec2 vCamUv;

void main() {
  vec2 uv = (aUv - 0.5) * uCropScale + 0.5;
  if (uMirrorX > 0.5) {
    uv.x = 1.0 - uv.x;
  }
  vec2 centered = uv - 0.5;
  vec2 rotUv = uv;
  if (abs(uFallbackRotDeg - 90.0) < 1.0) {
    rotUv = vec2(-centered.y, centered.x) + 0.5;
  } else if (abs(uFallbackRotDeg - 180.0) < 1.0) {
    rotUv = vec2(-centered.x, -centered.y) + 0.5;
  } else if (abs(uFallbackRotDeg - 270.0) < 1.0) {
    rotUv = vec2(centered.y, -centered.x) + 0.5;
  }
  vCamUv = (uTexMatrix * vec4(rotUv, 0.0, 1.0)).xy;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
"""

    internal const val FRAGMENT_SHADER = """#version 300 es
#extension GL_OES_EGL_image_external_essl3 : require
precision highp float;
precision highp sampler3D;

uniform samplerExternalOES uCameraTex;
uniform sampler3D uLut3D;
uniform sampler2D uGrainTex;

uniform vec4 uWbAndDr;
uniform vec4 uToneAndColor;
uniform vec4 uChromeParams;
uniform vec4 uGrainParams;
uniform vec4 uViewportParams;

in vec2 vCamUv;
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
  // Negative H softens the shoulder but keeps clipped white at 1.0 (was dimming whites to ~230).
  float hiWeight = pow(xc, 1.8) * (1.0 - xc * 0.35);
  if (highlightVal < 0.0) hiWeight *= 1.0 - smoothstep(0.75, 1.0, xc);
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

vec3 applyExposureBias(vec3 lin, float ev) {
  if (abs(ev) <= 0.001) {
    return lin;
  }
  float gain = exp2(clamp(ev, -2.0, 2.0));
  vec3 outLin = lin * gain;
  if (ev > 0.0) {
    vec3 excess = max(outLin - vec3(0.85), vec3(0.0));
    outLin = min(outLin, vec3(0.85)) + excess / (1.0 + excess * 1.4);
  }
  return outLin;
}

vec3 applyOpticalVignette(vec3 lin, vec2 uv, float vignetteVal) {
  if (vignetteVal <= 0.001) {
    return lin;
  }
  vec2 d = (uv - 0.5) * 2.0;
  float r2 = dot(d, d) * 0.5;
  float falloff = smoothstep(0.18, 1.05, r2);
  float vigFactor = 1.0 - clamp(vignetteVal, 0.0, 1.0) * 0.62 * falloff;
  return lin * max(0.25, vigFactor);
}

void main() {
  vec3 origSrgb = clamp(texture(uCameraTex, vCamUv).rgb, 0.0, 1.0);
  float intensity = clamp(uToneAndColor.w, 0.0, 1.0);
  if (intensity <= 0.005) {
    fragColor = vec4(origSrgb, 1.0);
    return;
  }

  vec3 lin = srgbToLinear(origSrgb);
  lin = applyExposureBias(lin, uChromeParams.z);
  lin = clamp(lin * uWbAndDr.rgb, 0.0, 1.25);

  float drStrength = uWbAndDr.a;
  if (drStrength > 0.001) {
    float lum = dot(lin, vec3(0.2126, 0.7152, 0.0722));
    float over = max(0.0, lum - 0.50);
    float compressedLum = lum - drStrength * (over * over) * 0.42;
    float shadowLift = drStrength * 0.085 * pow(max(0.0, 1.0 - lum), 2.6) * smoothstep(0.0, 0.08, lum);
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
  float chromeStrength = uChromeParams.x;
  float chromeBlueStrength = uChromeParams.y;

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

  vec2 screenUv = clamp(gl_FragCoord.xy / max(uViewportParams.xy, vec2(1.0)), 0.0, 1.0);
  lin = applyOpticalVignette(lin, screenUv, uChromeParams.w);

  vec3 gradedSrgb = linearToSrgb(lin);

  float grainStrength = uGrainParams.x;
  float grainScale = max(0.35, uGrainParams.y);
  if (grainStrength > 0.001) {
    float shortEdge = max(480.0, uViewportParams.z);
    float pxScale = (1600.0 / shortEdge) / grainScale;
    vec2 grainUv = (gl_FragCoord.xy * pxScale) / 512.0 + vec2(uGrainParams.z, uGrainParams.w);
    float g = texture(uGrainTex, grainUv).r - 0.5;
    float lum = dot(gradedSrgb, vec3(0.2126, 0.7152, 0.0722));
    float env = smoothstep(0.0, 0.25, lum) * (1.0 - smoothstep(0.70, 1.0, lum)) * 0.85 + 0.15;
    gradedSrgb = clamp(gradedSrgb + vec3(g * grainStrength * 0.22 * env), 0.0, 1.0);
  }

  vec3 finalRgb = mix(origSrgb, gradedSrgb, intensity);
  fragColor = vec4(clamp(finalRgb, 0.0, 1.0), 1.0);
}
"""
  }

  var onSurfaceTextureReady: ((SurfaceTexture) -> Unit)? = null
  var onShaderError: ((String) -> Unit)? = null

  private val currentParams = AtomicReference(FilmRecipeRenderParams.DEFAULT)
  private val stMatrix = FloatArray(16).apply { Matrix.setIdentityM(this, 0) }

  @Volatile private var viewWidth = 1
  @Volatile private var viewHeight = 1
  @Volatile private var bufferWidth = 1080
  @Volatile private var bufferHeight = 1440
  @Volatile private var rotationDegrees = 0
  @Volatile private var isFrontFacing = false
  @Volatile private var hasFirstFrame = false

  private var quadBuffer: FloatBuffer? = null
  private var program = 0
  private var oesTexId = 0
  private var grainTexId = 0
  private var surfaceTexture: SurfaceTexture? = null
  private val lutTexCache = HashMap<String, Int>()

  init {
    setEGLContextClientVersion(3)
    setEGLConfigChooser(8, 8, 8, 8, 0, 0)
    setPreserveEGLContextOnPause(false)
    setRenderer(this)
    renderMode = RENDERMODE_WHEN_DIRTY
  }

  fun updateRecipeParams(params: FilmRecipeRenderParams) {
    currentParams.set(params)
    requestRender()
  }

  fun updateCameraGeometry(
    bufferWidth: Int,
    bufferHeight: Int,
    rotationDegrees: Int,
    frontFacing: Boolean
  ) {
    this.bufferWidth = max(1, bufferWidth)
    this.bufferHeight = max(1, bufferHeight)
    this.rotationDegrees = rotationDegrees
    this.isFrontFacing = frontFacing
    requestRender()
  }

  fun releaseGlResources() {
    queueEvent {
      surfaceTexture?.setOnFrameAvailableListener(null)
      surfaceTexture?.release()
      surfaceTexture = null

      val texIds = ArrayList<Int>()
      if (oesTexId != 0) {
        texIds.add(oesTexId)
        oesTexId = 0
      }
      if (grainTexId != 0) {
        texIds.add(grainTexId)
        grainTexId = 0
      }
      if (lutTexCache.isNotEmpty()) {
        texIds.addAll(lutTexCache.values)
        lutTexCache.clear()
      }
      if (texIds.isNotEmpty()) {
        val arr = texIds.toIntArray()
        GLES30.glDeleteTextures(arr.size, arr, 0)
      }
      if (program != 0) {
        GLES30.glDeleteProgram(program)
        program = 0
      }
    }
  }

  override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
    // New EGL context: clear stale texture IDs
    lutTexCache.clear()
    grainTexId = 0
    oesTexId = 0
    program = 0
    hasFirstFrame = false

    GLES30.glClearColor(0.024f, 0.031f, 0.047f, 1.0f)

    quadBuffer = ByteBuffer
      .allocateDirect(QUAD_VERTICES.size * 4)
      .order(ByteOrder.nativeOrder())
      .asFloatBuffer()
      .apply {
        put(QUAD_VERTICES)
        position(0)
      }

    try {
      program = createProgram(VERTEX_SHADER, FRAGMENT_SHADER)

      val tex = IntArray(1)
      GLES30.glGenTextures(1, tex, 0)
      oesTexId = tex[0]
      GLES30.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, oesTexId)
      GLES30.glTexParameteri(
        GLES11Ext.GL_TEXTURE_EXTERNAL_OES,
        GLES30.GL_TEXTURE_MIN_FILTER,
        GLES30.GL_LINEAR
      )
      GLES30.glTexParameteri(
        GLES11Ext.GL_TEXTURE_EXTERNAL_OES,
        GLES30.GL_TEXTURE_MAG_FILTER,
        GLES30.GL_LINEAR
      )
      GLES30.glTexParameteri(
        GLES11Ext.GL_TEXTURE_EXTERNAL_OES,
        GLES30.GL_TEXTURE_WRAP_S,
        GLES30.GL_CLAMP_TO_EDGE
      )
      GLES30.glTexParameteri(
        GLES11Ext.GL_TEXTURE_EXTERNAL_OES,
        GLES30.GL_TEXTURE_WRAP_T,
        GLES30.GL_CLAMP_TO_EDGE
      )

      surfaceTexture?.setOnFrameAvailableListener(null)
      surfaceTexture?.release()
      val st = SurfaceTexture(oesTexId)
      st.setOnFrameAvailableListener {
        hasFirstFrame = true
        requestRender()
      }
      surfaceTexture = st

      post {
        onSurfaceTextureReady?.invoke(st)
      }
    } catch (t: Throwable) {
      val msg = t.message ?: "Live GL shader setup failed"
      post { onShaderError?.invoke(msg) }
    }
  }

  override fun onSurfaceChanged(gl: GL10?, width: Int, height: Int) {
    viewWidth = max(1, width)
    viewHeight = max(1, height)
    GLES30.glViewport(0, 0, viewWidth, viewHeight)
  }

  override fun onDrawFrame(gl: GL10?) {
    GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT)
    val st = surfaceTexture ?: return
    if (program == 0 || oesTexId == 0) return

    try {
      st.updateTexImage()
      st.getTransformMatrix(stMatrix)
    } catch (_: Throwable) {
      return
    }
    if (!hasFirstFrame) return

    val params = currentParams.get()
    val lutTex = try {
      getOrLoadLutTexture(params.lutId)
    } catch (_: Throwable) {
      return
    }
    val grainTex = try {
      getOrLoadGrainTexture()
    } catch (_: Throwable) {
      return
    }

    val stHasRotated90or270 = abs(stMatrix[0]) < 0.001f && abs(stMatrix[5]) < 0.001f
    val fallbackRotDeg = if (!stHasRotated90or270 && (rotationDegrees == 90 || rotationDegrees == 180 || rotationDegrees == 270)) {
      rotationDegrees.toFloat()
    } else {
      0f
    }

    val rotated90or270 = stHasRotated90or270 || rotationDegrees == 90 || rotationDegrees == 270
    val uprightW = if (rotated90or270) bufferHeight.toFloat() else bufferWidth.toFloat()
    val uprightH = if (rotated90or270) bufferWidth.toFloat() else bufferHeight.toFloat()
    val bufAspect = max(0.01f, uprightW / max(1f, uprightH))
    val viewAspect = max(0.01f, viewWidth.toFloat() / max(1f, viewHeight.toFloat()))

    val cropScaleX: Float
    val cropScaleY: Float
    if (viewAspect > bufAspect) {
      cropScaleX = 1f
      cropScaleY = bufAspect / viewAspect
    } else {
      cropScaleX = viewAspect / bufAspect
      cropScaleY = 1f
    }

    val wb = FilmWhiteBalance.computeGains(params.wbMode, params.redShift, params.blueShift)
    val grainStrength = if (params.grainEnabled) params.grainStrength else 0f
    val seedX = abs(params.seed % 1f)
    val seedY = abs((params.seed * 1.6180339f) % 1f)
    val shortEdge = min(viewWidth, viewHeight).toFloat()

    GLES30.glUseProgram(program)
    bindQuadAttributes()

    GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(program, "uTexMatrix"), 1, false, stMatrix, 0)
    GLES30.glUniform2f(GLES30.glGetUniformLocation(program, "uCropScale"), cropScaleX, cropScaleY)
    GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uMirrorX"), if (isFrontFacing) 1f else 0f)
    GLES30.glUniform1f(GLES30.glGetUniformLocation(program, "uFallbackRotDeg"), fallbackRotDeg)

    GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
    GLES30.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, oesTexId)
    GLES30.glUniform1i(GLES30.glGetUniformLocation(program, "uCameraTex"), 0)

    GLES30.glActiveTexture(GLES30.GL_TEXTURE1)
    GLES30.glBindTexture(GLES30.GL_TEXTURE_3D, lutTex)
    GLES30.glUniform1i(GLES30.glGetUniformLocation(program, "uLut3D"), 1)

    GLES30.glActiveTexture(GLES30.GL_TEXTURE2)
    GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, grainTex)
    GLES30.glUniform1i(GLES30.glGetUniformLocation(program, "uGrainTex"), 2)

    GLES30.glUniform4f(
      GLES30.glGetUniformLocation(program, "uWbAndDr"),
      wb.first,
      wb.second,
      wb.third,
      params.dynamicRange
    )
    GLES30.glUniform4f(
      GLES30.glGetUniformLocation(program, "uToneAndColor"),
      params.highlight,
      params.shadow,
      params.color,
      params.intensity
    )
    GLES30.glUniform4f(
      GLES30.glGetUniformLocation(program, "uChromeParams"),
      params.colorChrome,
      params.colorChromeBlue,
      params.exposureBias,
      params.vignette
    )
    GLES30.glUniform4f(
      GLES30.glGetUniformLocation(program, "uGrainParams"),
      grainStrength,
      params.grainSize,
      seedX,
      seedY
    )
    GLES30.glUniform4f(
      GLES30.glGetUniformLocation(program, "uViewportParams"),
      viewWidth.toFloat(),
      viewHeight.toFloat(),
      shortEdge,
      0f
    )

    GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4)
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

  private fun getOrLoadLutTexture(lutId: String): Int {
    lutTexCache[lutId]?.let { return it }
    val bytes = FilmAssetStore.loadLutBytes(context, lutId)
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
    val bytes = FilmAssetStore.loadGrainBytes(context)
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

  private fun createProgram(vertexSrc: String, fragmentSrc: String): Int {
    val vs = compileShader(GLES30.GL_VERTEX_SHADER, vertexSrc)
    val fs = compileShader(GLES30.GL_FRAGMENT_SHADER, fragmentSrc)
    val prog = GLES30.glCreateProgram()
    GLES30.glAttachShader(prog, vs)
    GLES30.glAttachShader(prog, fs)
    GLES30.glLinkProgram(prog)
    val linkStatus = IntArray(1)
    GLES30.glGetProgramiv(prog, GLES30.GL_LINK_STATUS, linkStatus, 0)
    GLES30.glDeleteShader(vs)
    GLES30.glDeleteShader(fs)
    if (linkStatus[0] == 0) {
      val log = GLES30.glGetProgramInfoLog(prog)
      GLES30.glDeleteProgram(prog)
      throw IllegalStateException("Live GL program link failed: $log")
    }
    return prog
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
      throw IllegalStateException("Live GL shader compile failed: $log")
    }
    return shader
  }
}
