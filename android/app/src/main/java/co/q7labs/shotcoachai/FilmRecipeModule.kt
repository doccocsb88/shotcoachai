package co.q7labs.shotcoachai

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap

class FilmRecipeModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private val renderer by lazy { FilmRecipeGlRenderer(reactContext.applicationContext) }

  override fun getName(): String = "FilmRecipeModule"

  @ReactMethod
  fun isAvailable(promise: Promise) {
    try {
      promise.resolve(renderer.isAvailable())
    } catch (_: Throwable) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun applyRecipe(imageUri: String, params: ReadableMap, promise: Promise) {
    try {
      val parsed = FilmRecipeRenderParams(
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
        grainEnabled = if (params.hasKey("grainEnabled")) params.getBoolean("grainEnabled") else false,
        grainSize = params.getFloatOrDefault("grainSize", 1.0f),
        grainStrength = params.getFloatOrDefault("grainStrength", 0f),
        intensity = params.getFloatOrDefault("intensity", 1.0f),
        maxOutputEdge = params.getIntOrDefault("maxOutputEdge", 3840),
        seed = params.getFloatOrDefault("seed", 0.37f)
      )

      renderer.applyRecipeAsync(
        imageUri = imageUri,
        params = parsed,
        onSuccess = { result ->
          val map = Arguments.createMap().apply {
            putString("uri", result.uri)
            putInt("width", result.width)
            putInt("height", result.height)
            putDouble("elapsedMs", result.elapsedMs.toDouble())
            putString("engine", "android_gles3")
          }
          promise.resolve(map)
        },
        onError = { error ->
          promise.reject(
            "film_recipe_render_failed",
            error.message ?: "Failed to apply local film recipe",
            error
          )
        }
      )
    } catch (error: Throwable) {
      promise.reject(
        "film_recipe_render_failed",
        error.message ?: "Failed to apply local film recipe",
        error
      )
    }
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
