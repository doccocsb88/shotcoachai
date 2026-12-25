package co.q7labs.shotcoachai

import com.facebook.react.bridge.ReadableMap
import com.facebook.react.common.MapBuilder
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp

class LiveFilmCameraViewManager : SimpleViewManager<LiveFilmCameraView>() {
  override fun getName(): String = "LiveFilmCameraView"

  override fun createViewInstance(reactContext: ThemedReactContext): LiveFilmCameraView {
    return LiveFilmCameraView(reactContext)
  }

  @ReactProp(name = "recipeParams")
  fun setRecipeParams(view: LiveFilmCameraView, params: ReadableMap?) {
    view.setRecipeParams(FilmAssetStore.parseRecipeParams(params))
  }

  @ReactProp(name = "facing")
  fun setFacing(view: LiveFilmCameraView, facing: String?) {
    view.setFacingMode(facing ?: "back")
  }

  @ReactProp(name = "flash")
  fun setFlash(view: LiveFilmCameraView, flash: String?) {
    view.setFlashMode(flash ?: "off")
  }

  @ReactProp(name = "zoom", defaultFloat = 1.0f)
  fun setZoom(view: LiveFilmCameraView, zoom: Float) {
    view.setZoomRatio(zoom)
  }

  @ReactProp(name = "exposureBias", defaultFloat = 0f)
  fun setExposureBias(view: LiveFilmCameraView, exposureBias: Float) {
    view.setExposureBias(exposureBias)
  }

  @ReactProp(name = "active", defaultBoolean = false)
  fun setActive(view: LiveFilmCameraView, active: Boolean) {
    view.setActiveState(active)
  }

  @ReactProp(name = "cropToPreview", defaultBoolean = false)
  fun setCropToPreview(view: LiveFilmCameraView, crop: Boolean) {
    view.setCropToPreview(crop)
  }

  @ReactProp(name = "subjectDetection", defaultBoolean = false)
  fun setSubjectDetection(view: LiveFilmCameraView, enabled: Boolean) {
    view.setSubjectDetection(enabled)
  }

  override fun getExportedCustomDirectEventTypeConstants(): MutableMap<String, Any> {
    return MapBuilder.of(
      "onCameraReady",
      MapBuilder.of("registrationName", "onCameraReady"),
      "onCameraError",
      MapBuilder.of("registrationName", "onCameraError"),
      "onSubjects",
      MapBuilder.of("registrationName", "onSubjects")
    )
  }
}
