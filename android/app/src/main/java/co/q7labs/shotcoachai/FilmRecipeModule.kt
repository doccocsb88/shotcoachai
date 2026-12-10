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
      val parsed = FilmAssetStore.parseRecipeParams(params)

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
}
