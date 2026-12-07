package co.q7labs.shotcoachai

import android.content.ComponentName
import android.content.pm.PackageManager
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class AppIconModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private val idToAliasSuffix = linkedMapOf(
    "default" to ".MainActivityDefault",
    "live_coach" to ".MainActivityLiveCoach",
    "pose_horizon" to ".MainActivityPoseHorizon",
    "silver_monolith" to ".MainActivitySilverMonolith",
    "obsidian_crimson" to ".MainActivityObsidianCrimson",
    "cobalt_iris" to ".MainActivityCobaltIris"
  )

  override fun getName(): String = "AppIconModule"

  @ReactMethod
  fun isSupported(promise: Promise) {
    promise.resolve(true)
  }

  @ReactMethod
  fun getCurrentIcon(promise: Promise) {
    try {
      val pm = reactContext.packageManager
      val pkg = reactContext.packageName
      for ((id, suffix) in idToAliasSuffix) {
        val state = pm.getComponentEnabledSetting(ComponentName(pkg, "$pkg$suffix"))
        if (state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED) {
          promise.resolve(id)
          return
        }
      }
      promise.resolve("default")
    } catch (e: Exception) {
      promise.reject("get_app_icon_failed", e.message, e)
    }
  }

  @ReactMethod
  fun setIcon(iconId: String?, promise: Promise) {
    val normalizedId = if (iconId.isNullOrEmpty()) "default" else iconId
    val targetSuffix = idToAliasSuffix[normalizedId]
    if (targetSuffix == null) {
      promise.reject("invalid_app_icon_id", "Unknown app icon id: $normalizedId")
      return
    }

    try {
      val pm = reactContext.packageManager
      val pkg = reactContext.packageName
      val targetComponent = ComponentName(pkg, "$pkg$targetSuffix")
      val currentState = pm.getComponentEnabledSetting(targetComponent)

      if (currentState == PackageManager.COMPONENT_ENABLED_STATE_ENABLED ||
        (normalizedId == "default" && currentState == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT)
      ) {
        promise.resolve(normalizedId)
        return
      }

      // Enable the target launcher alias first so the launcher icon never disappears mid-switch.
      pm.setComponentEnabledSetting(
        targetComponent,
        PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
        PackageManager.DONT_KILL_APP
      )

      for ((id, suffix) in idToAliasSuffix) {
        if (id == normalizedId) continue
        pm.setComponentEnabledSetting(
          ComponentName(pkg, "$pkg$suffix"),
          PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
          PackageManager.DONT_KILL_APP
        )
      }

      promise.resolve(normalizedId)
    } catch (e: Exception) {
      promise.reject("set_app_icon_failed", e.message, e)
    }
  }
}
