package co.q7labs.shotcoachai

import android.content.Context
import com.facebook.react.bridge.ReadableMap
import java.io.File
import java.util.concurrent.atomic.AtomicLong
import kotlin.math.max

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
  val exposureBias: Float,
  val vignette: Float,
  val intensity: Float,
  val maxOutputEdge: Int,
  val seed: Float
) {
  companion object {
    val DEFAULT = FilmRecipeRenderParams(
      lutId = "studio_neutral",
      wbMode = "auto",
      redShift = 0f,
      blueShift = 0f,
      dynamicRange = 0.35f,
      highlight = 0f,
      shadow = 0f,
      color = 0f,
      colorChrome = 0f,
      colorChromeBlue = 0f,
      clarity = 0f,
      sharpness = 0f,
      noiseReduction = 0f,
      grainEnabled = false,
      grainSize = 1.0f,
      grainStrength = 0f,
      exposureBias = 0f,
      vignette = 0f,
      intensity = 1.0f,
      maxOutputEdge = 3840,
      seed = 0.37f
    )
  }
}

object FilmWhiteBalance {
  fun computeGains(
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
}

object FilmAssetStore {
  const val LUT_SIZE = 33
  const val GRAIN_SIZE = 512

  private val fileSeq = AtomicLong(0L)

  fun loadLutBytes(context: Context, lutId: String): ByteArray {
    val safeId = lutId.replace("/", "")
    val bytes = context.assets.open("film/$safeId.lut3d").use { it.readBytes() }
    val expected = LUT_SIZE * LUT_SIZE * LUT_SIZE * 4
    require(bytes.size == expected) { "Invalid LUT size for $safeId: ${bytes.size}" }
    return bytes
  }

  fun loadGrainBytes(context: Context): ByteArray {
    val bytes = context.assets.open("film/film_grain_512.raw").use { it.readBytes() }
    val expected = GRAIN_SIZE * GRAIN_SIZE
    require(bytes.size == expected) { "Invalid grain size: ${bytes.size}" }
    return bytes
  }

  fun makeUniqueOutputFile(context: Context, prefix: String): File {
    val dir = File(context.filesDir, "shotcoach-images")
    if (!dir.exists()) {
      dir.mkdirs()
    }
    val seq = fileSeq.incrementAndGet()
    val millis = System.currentTimeMillis()
    val nanoSuffix = (System.nanoTime() and 0xFFFFFL).toString(16)
    return File(dir, "$prefix-$millis-$seq-$nanoSuffix.jpg")
  }

  fun parseRecipeParams(params: ReadableMap?): FilmRecipeRenderParams {
    if (params == null) return FilmRecipeRenderParams.DEFAULT
    val grainEnabled =
      if (params.hasKey("grainEnabled") && !params.isNull("grainEnabled")) {
        params.getBoolean("grainEnabled")
      } else {
        false
      }
    return FilmRecipeRenderParams(
      lutId = params.getStringOrDefault("lutId", "studio_neutral"),
      wbMode = params.getStringOrDefault("wbMode", "auto"),
      redShift = params.getFloatOrDefault("redShift", 0f),
      blueShift = params.getFloatOrDefault("blueShift", 0f),
      dynamicRange = params.getFloatOrDefault("dynamicRange", 0.35f),
      highlight = params.getFloatOrDefault("highlight", 0f),
      shadow = params.getFloatOrDefault("shadow", 0f),
      color = params.getFloatOrDefault("color", 0f),
      colorChrome = params.getFloatOrDefault("colorChrome", 0f),
      colorChromeBlue = params.getFloatOrDefault("colorChromeBlue", 0f),
      clarity = params.getFloatOrDefault("clarity", 0f),
      sharpness = params.getFloatOrDefault("sharpness", 0f),
      noiseReduction = params.getFloatOrDefault("noiseReduction", 0f),
      grainEnabled = grainEnabled,
      grainSize = params.getFloatOrDefault("grainSize", 1.0f),
      grainStrength = if (grainEnabled) params.getFloatOrDefault("grainStrength", 0f) else 0f,
      exposureBias = params.getFloatOrDefault("exposureBias", 0f).coerceIn(-2.0f, 2.0f),
      vignette = params.getFloatOrDefault("vignette", 0f).coerceIn(0f, 1.0f),
      intensity = params.getFloatOrDefault("intensity", 1.0f),
      maxOutputEdge = params.getIntOrDefault("maxOutputEdge", 3840),
      seed = params.getFloatOrDefault("seed", 0.37f)
    )
  }

  private fun ReadableMap.getStringOrDefault(key: String, fallback: String): String {
    if (!hasKey(key) || isNull(key)) return fallback
    return getString(key) ?: fallback
  }

  private fun ReadableMap.getFloatOrDefault(key: String, fallback: Float): Float {
    if (!hasKey(key) || isNull(key)) return fallback
    return getDouble(key).toFloat()
  }

  private fun ReadableMap.getIntOrDefault(key: String, fallback: Int): Int {
    if (!hasKey(key) || isNull(key)) return fallback
    return getDouble(key).toInt()
  }
}
