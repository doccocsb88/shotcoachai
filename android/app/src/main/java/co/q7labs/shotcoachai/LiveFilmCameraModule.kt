package co.q7labs.shotcoachai

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.UIManagerModule

class LiveFilmCameraModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "LiveFilmCameraModule"

  @ReactMethod
  fun capturePhoto(viewTag: Int, flash: String?, promise: Promise) {
    val uiManager = reactApplicationContext.getNativeModule(UIManagerModule::class.java)
    if (uiManager == null) {
      promise.reject("uimanager_unavailable", "UIManagerModule is not available.")
      return
    }
    uiManager.addUIBlock { nativeViewHierarchyManager ->
      val view = nativeViewHierarchyManager.resolveView(viewTag) as? LiveFilmCameraView
      if (view == null) {
        promise.reject("view_not_found", "LiveFilmCameraView not found for tag $viewTag.")
        return@addUIBlock
      }
      view.capturePhoto(flash, promise)
    }
  }

  @ReactMethod
  fun focusAtPoint(viewTag: Int, x: Double, y: Double, promise: Promise) {
    val uiManager = reactApplicationContext.getNativeModule(UIManagerModule::class.java)
    if (uiManager == null) {
      promise.resolve(false)
      return
    }
    uiManager.addUIBlock { nativeViewHierarchyManager ->
      val view = nativeViewHierarchyManager.resolveView(viewTag) as? LiveFilmCameraView
      if (view == null) {
        promise.resolve(false)
        return@addUIBlock
      }
      view.focusAtPoint(x, y)
      promise.resolve(true)
    }
  }
}
