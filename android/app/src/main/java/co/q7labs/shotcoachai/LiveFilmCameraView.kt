package co.q7labs.shotcoachai

import android.annotation.SuppressLint
import android.graphics.BitmapFactory
import android.graphics.SurfaceTexture
import android.media.ExifInterface
import android.view.OrientationEventListener
import android.view.Surface
import android.widget.FrameLayout
import androidx.camera.core.AspectRatio
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.FocusMeteringAction
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.Preview
import androidx.camera.core.SurfaceOrientedMeteringPointFactory
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.findViewTreeLifecycleOwner
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.events.RCTEventEmitter
import java.io.File
import java.util.concurrent.TimeUnit
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

@SuppressLint("ViewConstructor")
class LiveFilmCameraView(private val reactContext: ThemedReactContext) :
  FrameLayout(reactContext),
  LifecycleEventListener {

  private val glView = LiveFilmGlSurfaceView(reactContext)
  private val mainExecutor = ContextCompat.getMainExecutor(reactContext)

  private var cameraProvider: ProcessCameraProvider? = null
  private var boundCamera: Camera? = null
  private var imageCapture: ImageCapture? = null
  private var activeSurfaceTexture: SurfaceTexture? = null
  private var previewSurface: Surface? = null

  private var facing: String = "back"
  private var flash: String = "off"
  private var zoomRatio: Float = 1.0f
  private var exposureBiasEv: Float = 0f
  private var isActiveProp: Boolean = false
  private var isHostResumed: Boolean = true
  private var isTornDown: Boolean = false
  @Volatile private var captureTargetRotation: Int = Surface.ROTATION_0

  private val orientationEventListener by lazy {
    val ctx = reactContext.currentActivity ?: reactContext
    object : OrientationEventListener(ctx) {
      override fun onOrientationChanged(orientation: Int) {
        if (orientation == ORIENTATION_UNKNOWN) return
        val rotation = when (orientation) {
          in 45 until 135 -> Surface.ROTATION_270
          in 135 until 225 -> Surface.ROTATION_180
          in 225 until 315 -> Surface.ROTATION_90
          else -> Surface.ROTATION_0
        }
        captureTargetRotation = rotation
        imageCapture?.targetRotation = rotation
      }
    }
  }

  private val measureAndLayoutRunnable = Runnable {
    measure(
      MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY),
      MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY)
    )
    layout(left, top, right, bottom)
  }

  init {
    addView(
      glView,
      LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
    )
    reactContext.addLifecycleEventListener(this)

    glView.onSurfaceTextureReady = { st ->
      activeSurfaceTexture = st
      if (isActiveProp && isHostResumed && !isTornDown) {
        bindCameraWhenReady()
      }
    }
    glView.onShaderError = { msg ->
      emitCameraError(msg)
    }
  }

  override fun requestLayout() {
    super.requestLayout()
    post(measureAndLayoutRunnable)
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    if (isActiveProp && isHostResumed && !isTornDown) {
      enableOrientationListener()
      glView.onResume()
      bindCameraWhenReady()
    }
  }

  override fun onDetachedFromWindow() {
    super.onDetachedFromWindow()
    teardown()
  }

  override fun onHostResume() {
    isHostResumed = true
    if (isActiveProp && !isTornDown) {
      enableOrientationListener()
      glView.onResume()
      bindCameraWhenReady()
    }
  }

  override fun onHostPause() {
    isHostResumed = false
    disableOrientationListener()
    unbindCamera()
    glView.onPause()
  }

  override fun onHostDestroy() {
    teardown()
  }

  fun setRecipeParams(params: FilmRecipeRenderParams) {
    glView.updateRecipeParams(params)
  }

  fun setFacingMode(nextFacing: String) {
    val normalized = if (nextFacing == "front") "front" else "back"
    if (normalized != facing) {
      facing = normalized
      if (isActiveProp && isHostResumed && !isTornDown) {
        bindCameraWhenReady()
      }
    }
  }

  fun setFlashMode(nextFlash: String) {
    flash = nextFlash
    imageCapture?.flashMode = toImageCaptureFlashMode(nextFlash)
  }

  fun setZoomRatio(nextZoom: Float) {
    zoomRatio = nextZoom
    applyZoomToBoundCamera()
  }

  fun setExposureBias(nextEv: Float) {
    exposureBiasEv = if (nextEv.isFinite()) nextEv.coerceIn(-2.0f, 2.0f) else 0f
    applyExposureToBoundCamera()
  }

  fun setActiveState(active: Boolean) {
    if (active == isActiveProp) return
    isActiveProp = active
    if (active && isHostResumed && !isTornDown) {
      enableOrientationListener()
      glView.onResume()
      bindCameraWhenReady()
    } else {
      disableOrientationListener()
      unbindCamera()
      glView.onPause()
    }
  }

  private fun enableOrientationListener() {
    if (orientationEventListener.canDetectOrientation()) {
      orientationEventListener.enable()
    }
  }

  private fun disableOrientationListener() {
    orientationEventListener.disable()
  }

  fun focusAtPoint(x: Double, y: Double) {
    val cam = boundCamera ?: return
    val w = max(1f, width.toFloat())
    val h = max(1f, height.toFloat())
    val px = (x.toFloat().coerceIn(0f, 1f)) * w
    val py = (y.toFloat().coerceIn(0f, 1f)) * h
    val factory = SurfaceOrientedMeteringPointFactory(w, h)
    val point = factory.createPoint(px, py)
    val action = FocusMeteringAction.Builder(point, FocusMeteringAction.FLAG_AF or FocusMeteringAction.FLAG_AE)
      .setAutoCancelDuration(3, TimeUnit.SECONDS)
      .build()
    cam.cameraControl.startFocusAndMetering(action)
  }

  fun capturePhoto(flashOverride: String?, promise: Promise) {
    val capture = imageCapture
    if (capture == null || boundCamera == null) {
      promise.reject("camera_unavailable", "Camera is not ready to capture.")
      return
    }

    val effectiveFlash = flashOverride ?: flash
    capture.flashMode = toImageCaptureFlashMode(effectiveFlash)

    val outFile = FilmAssetStore.makeUniqueOutputFile(reactContext, "shotcoach-live")
    val metadata = ImageCapture.Metadata().apply {
      isReversedHorizontal = (facing == "front")
    }
    val outputOptions = ImageCapture.OutputFileOptions.Builder(outFile)
      .setMetadata(metadata)
      .build()

    capture.takePicture(
      outputOptions,
      mainExecutor,
      object : ImageCapture.OnImageSavedCallback {
        override fun onImageSaved(outputFileResults: ImageCapture.OutputFileResults) {
          val dims = readOrientedDimensions(outFile)
          val map = Arguments.createMap().apply {
            putString("uri", "file://${outFile.absolutePath}")
            putInt("width", dims.first)
            putInt("height", dims.second)
          }
          promise.resolve(map)
        }

        override fun onError(exception: ImageCaptureException) {
          promise.reject("capture_failed", exception.message ?: "Failed to capture photo.", exception)
        }
      }
    )
  }

  private fun teardown() {
    if (isTornDown) return
    isTornDown = true
    disableOrientationListener()
    reactContext.removeLifecycleEventListener(this)
    unbindCamera()
    glView.onPause()
    glView.releaseGlResources()
    previewSurface?.release()
    previewSurface = null
    activeSurfaceTexture = null
  }

  private fun unbindCamera() {
    try {
      cameraProvider?.unbindAll()
    } catch (_: Throwable) {
      // Ignore unbind errors during teardown
    }
    boundCamera = null
  }

  private fun resolveLifecycleOwner(): LifecycleOwner? {
    val activityOwner = reactContext.currentActivity as? LifecycleOwner
    if (activityOwner != null) return activityOwner
    return findViewTreeLifecycleOwner()
  }

  private fun bindCameraWhenReady() {
    if (isTornDown || !isActiveProp || !isHostResumed) return
    val st = activeSurfaceTexture ?: return
    val lifecycleOwner = resolveLifecycleOwner() ?: return

    val future = ProcessCameraProvider.getInstance(reactContext)
    future.addListener({
      if (isTornDown || !isActiveProp || !isHostResumed) return@addListener
      try {
        val provider = future.get()
        cameraProvider = provider
        bindUseCases(provider, lifecycleOwner, st)
      } catch (t: Throwable) {
        emitCameraError(t.message ?: "Failed to initialize CameraX provider.")
      }
    }, mainExecutor)
  }

  private fun bindUseCases(
    provider: ProcessCameraProvider,
    lifecycleOwner: LifecycleOwner,
    surfaceTexture: SurfaceTexture
  ) {
    val lensFacing = if (facing == "front") {
      CameraSelector.LENS_FACING_FRONT
    } else {
      CameraSelector.LENS_FACING_BACK
    }
    val selector = CameraSelector.Builder().requireLensFacing(lensFacing).build()

    if (!provider.hasCamera(selector)) {
      emitCameraReady(
        available = false,
        hasUltrawide = false,
        minZoom = 1.0,
        maxZoom = 1.0,
        supportsExposureCompensation = false,
        minEv = 0.0,
        maxEv = 0.0
      )
      return
    }

    val preview = Preview.Builder()
      .setTargetAspectRatio(AspectRatio.RATIO_4_3)
      .build()

    preview.setSurfaceProvider { request ->
      val res = request.resolution
      surfaceTexture.setDefaultBufferSize(res.width, res.height)
      previewSurface?.release()
      val surface = Surface(surfaceTexture)
      previewSurface = surface

      request.setTransformationInfoListener(mainExecutor) { info ->
        glView.updateCameraGeometry(
          bufferWidth = res.width,
          bufferHeight = res.height,
          rotationDegrees = info.rotationDegrees,
          frontFacing = (facing == "front")
        )
      }

      request.provideSurface(surface, mainExecutor) {
        // Surface released when CameraX finishes with it
      }
    }

    val capture = ImageCapture.Builder()
      .setTargetAspectRatio(AspectRatio.RATIO_4_3)
      .setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY)
      .setFlashMode(toImageCaptureFlashMode(flash))
      .setTargetRotation(captureTargetRotation)
      .build()
    imageCapture = capture

    provider.unbindAll()
    val camera = provider.bindToLifecycle(lifecycleOwner, selector, preview, capture)
    boundCamera = camera
    applyZoomToBoundCamera()
    applyExposureToBoundCamera()

    val zoomState = camera.cameraInfo.zoomState.value
    val minZoom = zoomState?.minZoomRatio?.toDouble() ?: 1.0
    val maxZoom = min(6.0, zoomState?.maxZoomRatio?.toDouble() ?: 1.0)
    val hasUltrawide = minZoom < 0.95

    val exposureState = camera.cameraInfo.exposureState
    val stepEv = exposureState.exposureCompensationStep.toDouble()
    val rangeEv = exposureState.exposureCompensationRange
    val supportsEv = exposureState.isExposureCompensationSupported &&
      stepEv > 0.0 &&
      rangeEv.upper > rangeEv.lower
    val minEv = if (supportsEv) rangeEv.lower * stepEv else 0.0
    val maxEv = if (supportsEv) rangeEv.upper * stepEv else 0.0

    emitCameraReady(
      available = true,
      hasUltrawide = hasUltrawide,
      minZoom = minZoom,
      maxZoom = maxZoom,
      supportsExposureCompensation = supportsEv,
      minEv = minEv,
      maxEv = maxEv
    )
  }

  private fun applyZoomToBoundCamera() {
    val cam = boundCamera ?: return
    val zoomState = cam.cameraInfo.zoomState.value
    val minZ = zoomState?.minZoomRatio ?: 1.0f
    val maxZ = min(6.0f, zoomState?.maxZoomRatio ?: 1.0f)
    val clamped = zoomRatio.coerceIn(minZ, max(minZ, maxZ))
    cam.cameraControl.setZoomRatio(clamped)
  }

  private fun applyExposureToBoundCamera() {
    val cam = boundCamera ?: return
    val state = cam.cameraInfo.exposureState
    val step = state.exposureCompensationStep.toFloat()
    val range = state.exposureCompensationRange
    if (!state.isExposureCompensationSupported || step <= 0f || range.upper <= range.lower) {
      return
    }
    val targetIndex = (exposureBiasEv / step).roundToInt().coerceIn(range.lower, range.upper)
    if (state.exposureCompensationIndex != targetIndex) {
      cam.cameraControl.setExposureCompensationIndex(targetIndex)
    }
  }

  private fun toImageCaptureFlashMode(mode: String): Int {
    return when (mode) {
      "on" -> ImageCapture.FLASH_MODE_ON
      "auto" -> ImageCapture.FLASH_MODE_AUTO
      else -> ImageCapture.FLASH_MODE_OFF
    }
  }

  private fun readOrientedDimensions(file: File): Pair<Int, Int> {
    val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(file.absolutePath, opts)
    val rawW = max(0, opts.outWidth)
    val rawH = max(0, opts.outHeight)
    val orientation = try {
      ExifInterface(file.absolutePath).getAttributeInt(
        ExifInterface.TAG_ORIENTATION,
        ExifInterface.ORIENTATION_NORMAL
      )
    } catch (_: Throwable) {
      ExifInterface.ORIENTATION_NORMAL
    }
    return when (orientation) {
      ExifInterface.ORIENTATION_ROTATE_90,
      ExifInterface.ORIENTATION_ROTATE_270,
      ExifInterface.ORIENTATION_TRANSPOSE,
      ExifInterface.ORIENTATION_TRANSVERSE -> Pair(rawH, rawW)
      else -> Pair(rawW, rawH)
    }
  }

  private fun emitCameraReady(
    available: Boolean,
    hasUltrawide: Boolean,
    minZoom: Double,
    maxZoom: Double,
    supportsExposureCompensation: Boolean,
    minEv: Double,
    maxEv: Double
  ) {
    val event = Arguments.createMap().apply {
      putBoolean("available", available)
      putBoolean("simulated", !available)
      putBoolean("hasUltrawide", hasUltrawide)
      putDouble("minZoom", minZoom)
      putDouble("maxZoom", maxZoom)
      putBoolean("supportsExposureCompensation", supportsExposureCompensation)
      putDouble("minEv", minEv)
      putDouble("maxEv", maxEv)
    }
    reactContext
      .getJSModule(RCTEventEmitter::class.java)
      .receiveEvent(id, "onCameraReady", event)
  }

  private fun emitCameraError(message: String) {
    val event = Arguments.createMap().apply {
      putString("message", message)
    }
    reactContext
      .getJSModule(RCTEventEmitter::class.java)
      .receiveEvent(id, "onCameraError", event)
  }
}
