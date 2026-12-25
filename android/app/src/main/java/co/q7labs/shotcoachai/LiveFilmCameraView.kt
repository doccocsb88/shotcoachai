package co.q7labs.shotcoachai

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.BitmapFactory
import android.graphics.SurfaceTexture
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CameraMetadata
import android.hardware.camera2.CaptureRequest
import android.hardware.camera2.CaptureResult
import android.hardware.camera2.TotalCaptureResult
import android.media.ExifInterface
import android.os.Build
import android.os.SystemClock
import android.util.Rational
import android.view.OrientationEventListener
import android.view.Surface
import android.widget.FrameLayout
import androidx.annotation.OptIn
import androidx.camera.camera2.interop.Camera2CameraControl
import androidx.camera.camera2.interop.Camera2CameraInfo
import androidx.camera.camera2.interop.Camera2Interop
import androidx.camera.camera2.interop.CaptureRequestOptions
import androidx.camera.camera2.interop.ExperimentalCamera2Interop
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
@OptIn(ExperimentalCamera2Interop::class)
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
  private var cropToPreview: Boolean = false

  @Volatile private var subjectDetection: Boolean = false
  private var faceDetectMode: Int = CameraMetadata.STATISTICS_FACE_DETECT_MODE_OFF
  private var lastSubjectsAt = 0L // camera callback thread only
  /** Preview buffer width / height in sensor orientation. */
  @Volatile private var streamAspect: Float = 4f / 3f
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

  fun setCropToPreview(crop: Boolean) {
    cropToPreview = crop
  }

  fun setSubjectDetection(enabled: Boolean) {
    if (enabled == subjectDetection) return
    subjectDetection = enabled
    applySubjectDetection()
  }

  private fun applySubjectDetection() {
    val cam = boundCamera ?: return
    if (faceDetectMode == CameraMetadata.STATISTICS_FACE_DETECT_MODE_OFF) return
    val mode = if (subjectDetection) faceDetectMode else CameraMetadata.STATISTICS_FACE_DETECT_MODE_OFF
    Camera2CameraControl.from(cam.cameraControl).setCaptureRequestOptions(
      CaptureRequestOptions.Builder()
        .setCaptureRequestOption(CaptureRequest.STATISTICS_FACE_DETECT_MODE, mode)
        .build()
    )
  }

  private fun handleCaptureResult(
    result: CaptureResult,
    activeArray: Rect?,
    sensorOrientation: Int,
    frontFacing: Boolean
  ) {
    if (!subjectDetection) return
    val now = SystemClock.elapsedRealtime()
    if (now - lastSubjectsAt < 90) return
    val faces = result.get(CaptureResult.STATISTICS_FACES)
    if (faces.isNullOrEmpty()) return
    val region = result.get(CaptureResult.SCALER_CROP_REGION) ?: activeArray ?: return
    lastSubjectsAt = now

    val viewAspect = width.toFloat() / max(1, height)
    val subjects = Arguments.createArray()
    for (face in faces) {
      val rect = ViewfinderGeometry.fromSensor(
        face.bounds, region, streamAspect, sensorOrientation, frontFacing, viewAspect
      )
      subjects.pushMap(Arguments.createMap().apply {
        putString("kind", "face")
        putDouble("x", rect.left.toDouble())
        putDouble("y", rect.top.toDouble())
        putDouble("w", rect.width().toDouble())
        putDouble("h", rect.height().toDouble())
      })
    }
    val event = Arguments.createMap().apply { putArray("subjects", subjects) }
    post {
      if (!isTornDown) {
        reactContext.getJSModule(RCTEventEmitter::class.java).receiveEvent(id, "onSubjects", event)
      }
    }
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

    if (cropToPreview && width > 0 && height > 0) {
      // The ratio is expressed in the capture rotation, so it flips when the phone is sideways.
      val sideways = captureTargetRotation == Surface.ROTATION_90 ||
        captureTargetRotation == Surface.ROTATION_270
      capture.setCropAspectRatio(if (sideways) Rational(height, width) else Rational(width, height))
    }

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

    val cameraInfo = Camera2CameraInfo.from(provider.getCameraInfo(selector))
    val faceModes = cameraInfo.getCameraCharacteristic(
      CameraCharacteristics.STATISTICS_INFO_AVAILABLE_FACE_DETECT_MODES
    )
    faceDetectMode = when {
      faceModes == null -> CameraMetadata.STATISTICS_FACE_DETECT_MODE_OFF
      CameraMetadata.STATISTICS_FACE_DETECT_MODE_SIMPLE in faceModes ->
        CameraMetadata.STATISTICS_FACE_DETECT_MODE_SIMPLE
      CameraMetadata.STATISTICS_FACE_DETECT_MODE_FULL in faceModes ->
        CameraMetadata.STATISTICS_FACE_DETECT_MODE_FULL
      else -> CameraMetadata.STATISTICS_FACE_DETECT_MODE_OFF
    }
    val activeArray = cameraInfo.getCameraCharacteristic(
      CameraCharacteristics.SENSOR_INFO_ACTIVE_ARRAY_SIZE
    )
    val sensorOrientation = cameraInfo.getCameraCharacteristic(
      CameraCharacteristics.SENSOR_ORIENTATION
    ) ?: 90
    val frontFacing = facing == "front"

    val previewBuilder = Preview.Builder().setTargetAspectRatio(AspectRatio.RATIO_4_3)
    Camera2Interop.Extender(previewBuilder).setSessionCaptureCallback(
      object : CameraCaptureSession.CaptureCallback() {
        override fun onCaptureCompleted(
          session: CameraCaptureSession,
          request: CaptureRequest,
          result: TotalCaptureResult
        ) {
          handleCaptureResult(result, activeArray, sensorOrientation, frontFacing)
        }
      }
    )
    val preview = previewBuilder.build()

    preview.setSurfaceProvider { request ->
      val res = request.resolution
      surfaceTexture.setDefaultBufferSize(res.width, res.height)
      streamAspect = res.width.toFloat() / max(1, res.height)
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
    applySubjectDetection()

    val zoomState = camera.cameraInfo.zoomState.value
    val minZoom = zoomState?.minZoomRatio?.toDouble() ?: 1.0
    val maxZoom = min(6.0, zoomState?.maxZoomRatio?.toDouble() ?: 1.0)
    val hasUltrawide = minZoom < 0.95
    val telephotoZoom = readTelephotoZoom(Camera2CameraInfo.from(camera.cameraInfo).cameraId)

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
      maxEv = maxEv,
      telephotoZoom = telephotoZoom,
      supportsSubjectDetection = faceDetectMode != CameraMetadata.STATISTICS_FACE_DETECT_MODE_OFF
    )
  }

  /**
   * Magnification of the first telephoto lens over the main one, or 0 when there is none.
   * CameraX throws on intrinsicZoomRatio for physical cameras, so it comes from Camera2.
   */
  private fun readTelephotoZoom(cameraId: String): Double {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return 0.0
    return runCatching {
      val manager = reactContext.getSystemService(Context.CAMERA_SERVICE) as CameraManager
      fun reach(id: String): Double? {
        val lens = manager.getCameraCharacteristics(id)
        val focal = lens.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS)?.firstOrNull()
        val sensor = lens.get(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE)
        return if (focal == null || sensor == null) null else focal.toDouble() / sensor.width
      }
      val main = reach(cameraId) ?: return 0.0
      manager.getCameraCharacteristics(cameraId).physicalCameraIds
        .mapNotNull { id -> reach(id)?.div(main) }
        .filter { it >= 1.9 }
        .minOrNull() ?: 0.0
    }.getOrDefault(0.0)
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
    maxEv: Double,
    telephotoZoom: Double = 0.0,
    supportsSubjectDetection: Boolean = false
  ) {
    val event = Arguments.createMap().apply {
      putBoolean("available", available)
      putBoolean("simulated", !available)
      putBoolean("hasUltrawide", hasUltrawide)
      putDouble("minZoom", minZoom)
      putDouble("maxZoom", maxZoom)
      putDouble("telephotoZoom", telephotoZoom)
      putBoolean("supportsExposureCompensation", supportsExposureCompensation)
      putDouble("minEv", minEv)
      putDouble("maxEv", maxEv)
      putBoolean("supportsSubjectDetection", supportsSubjectDetection)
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

internal object ViewfinderGeometry {
  /**
   * Maps a sensor-space box to the upright, display-mirrored viewfinder, normalized 0..1.
   * The preview is the centered [streamAspect] part of [region], aspect-filled into [viewAspect].
   */
  fun fromSensor(
    box: Rect,
    region: Rect,
    streamAspect: Float,
    sensorOrientation: Int,
    frontFacing: Boolean,
    viewAspect: Float
  ): RectF {
    val streamW = min(region.width().toFloat(), region.height() * streamAspect)
    val streamH = min(region.height().toFloat(), region.width() / streamAspect)
    val l = (box.left - region.exactCenterX()) / streamW
    val r = (box.right - region.exactCenterX()) / streamW
    val t = (box.top - region.exactCenterY()) / streamH
    val b = (box.bottom - region.exactCenterY()) / streamH

    // Centered coordinates (-0.5..0.5), rotated clockwise by the sensor orientation.
    val upright = when (sensorOrientation) {
      90 -> RectF(-b, l, -t, r)
      180 -> RectF(-r, -b, -l, -t)
      270 -> RectF(t, -r, b, -l)
      else -> RectF(l, t, r, b)
    }
    if (frontFacing) upright.set(-upright.right, upright.top, -upright.left, upright.bottom)

    val bufferAspect = if (sensorOrientation % 180 == 90) 1f / streamAspect else streamAspect
    val cropX = min(1f, viewAspect / bufferAspect)
    val cropY = min(1f, bufferAspect / viewAspect)
    return RectF(
      upright.left / cropX + 0.5f,
      upright.top / cropY + 0.5f,
      upright.right / cropX + 0.5f,
      upright.bottom / cropY + 0.5f
    )
  }
}
