import AVFoundation
import CoreVideo
import ImageIO
import Metal
import MetalKit
import React
import UIKit
import simd

private struct LiveFilmUniforms {
  var cropScaleOffset: SIMD4<Float>
  var wbAndDr: SIMD4<Float>
  var toneAndColor: SIMD4<Float>
  var chromeParams: SIMD4<Float>
  var grainParams: SIMD4<Float>
  var viewportParams: SIMD4<Float>
}

final class LiveFilmCameraView: UIView,
  MTKViewDelegate,
  AVCaptureVideoDataOutputSampleBufferDelegate,
  AVCapturePhotoCaptureDelegate {

  // MARK: - React Props

  @objc var recipeParams: NSDictionary? {
    didSet {
      let parsed = FilmRecipeParsedParams.from(recipeParams)
      paramsLock.lock()
      currentParams = parsed
      paramsLock.unlock()
    }
  }

  @objc var facing: NSString = "back" {
    didSet {
      let next = (facing as String) == "front" ? "front" : "back"
      if next != currentFacing {
        currentFacing = next
        reconfigureSessionIfNeeded()
      }
    }
  }

  @objc var flash: NSString = "off" {
    didSet {
      currentFlash = flash as String
    }
  }

  @objc var zoom: NSNumber = 1.0 {
    didSet {
      applyZoom(zoom.doubleValue)
    }
  }

  @objc var exposureBias: NSNumber = 0.0 {
    didSet {
      applyExposureBias(exposureBias.doubleValue)
    }
  }

  @objc var active: Bool = false {
    didSet {
      if active != isActive {
        isActive = active
        updateSessionActiveState()
      }
    }
  }

  @objc var onCameraReady: RCTDirectEventBlock?
  @objc var onCameraError: RCTDirectEventBlock?

  // MARK: - Metal State

  private let device: MTLDevice?
  private let commandQueue: MTLCommandQueue?
  private var pipelineState: MTLRenderPipelineState?
  private var textureCache: CVMetalTextureCache?
  private var grainTexture: MTLTexture?
  private var lutTextureCache: [String: MTLTexture] = [:]
  private let metalCacheLock = NSLock()

  private var mtkView: MTKView?

  // MARK: - Camera & Threading State

  private let sessionQueue = DispatchQueue(
    label: "co.q7labs.shotcoachai.livefilm.session",
    qos: .userInitiated
  )
  private let frameLock = NSLock()
  private let paramsLock = NSLock()
  private let captureLock = NSLock()

  private var captureSession: AVCaptureSession?
  private var videoInput: AVCaptureDeviceInput?
  private var videoOutput: AVCaptureVideoDataOutput?
  private var photoOutput: AVCapturePhotoOutput?
  private var activeDevice: AVCaptureDevice?
  private var latestPixelBuffer: CVPixelBuffer?

  private var currentParams: FilmRecipeParsedParams = .defaultParams
  private var currentFacing: String = "back"
  private var currentFlash: String = "off"
  private var currentZoom: Double = 1.0
  private var currentExposureBias: Double = 0.0
  private var wideZoomFactor: CGFloat = 1.0
  private var isActive: Bool = false
  private var isSessionConfigured = false
  private var isTornDown = false
  private var flushCounter: Int = 0
  private var cropScaleForFocus: SIMD2<Float> = SIMD2<Float>(1, 1)

  private var pendingPhotoResolve: RCTPromiseResolveBlock?
  private var pendingPhotoReject: RCTPromiseRejectBlock?

  private var isTrackingPhysicalOrientation = false

  // MARK: - Init / Teardown

  override init(frame: CGRect) {
    self.device = MTLCreateSystemDefaultDevice()
    self.commandQueue = device?.makeCommandQueue()
    super.init(frame: frame)
    backgroundColor = UIColor(red: 0.024, green: 0.031, blue: 0.047, alpha: 1.0)
    setupMetalView()
  }

  required init?(coder: NSCoder) {
    self.device = MTLCreateSystemDefaultDevice()
    self.commandQueue = device?.makeCommandQueue()
    super.init(coder: coder)
    backgroundColor = UIColor(red: 0.024, green: 0.031, blue: 0.047, alpha: 1.0)
    setupMetalView()
  }

  deinit {
    teardown()
  }

  override func removeFromSuperview() {
    teardown()
    super.removeFromSuperview()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    mtkView?.frame = bounds
  }

  private func startPhysicalOrientationUpdates() {
    guard !isTrackingPhysicalOrientation else { return }
    isTrackingPhysicalOrientation = true
    PhysicalOrientationTracker.shared.beginTracking()
  }

  private func stopPhysicalOrientationUpdates() {
    guard isTrackingPhysicalOrientation else { return }
    isTrackingPhysicalOrientation = false
    PhysicalOrientationTracker.shared.endTracking()
  }

  private func teardown() {
    if isTornDown { return }
    isTornDown = true

    stopPhysicalOrientationUpdates()
    mtkView?.isPaused = true
    mtkView?.delegate = nil

    frameLock.lock()
    latestPixelBuffer = nil
    frameLock.unlock()

    captureLock.lock()
    let reject = pendingPhotoReject
    pendingPhotoResolve = nil
    pendingPhotoReject = nil
    captureLock.unlock()
    reject?("camera_unmounted", "Camera view was unmounted before capture finished.", nil)

    sessionQueue.async { [weak self] in
      guard let self else { return }
      if let dev = self.activeDevice {
        self.applyExposureBiasOnDevice(0.0, device: dev)
      }
      if let session = self.captureSession, session.isRunning {
        session.stopRunning()
      }
      self.captureSession = nil
      self.videoInput = nil
      self.videoOutput = nil
      self.photoOutput = nil
      self.activeDevice = nil
      if let cache = self.textureCache {
        CVMetalTextureCacheFlush(cache, 0)
      }
    }
  }

  // MARK: - Metal Setup

  private func setupMetalView() {
    guard let device else {
      return
    }

    let view = MTKView(frame: bounds, device: device)
    view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    view.colorPixelFormat = .bgra8Unorm
    view.framebufferOnly = true
    view.enableSetNeedsDisplay = false
    view.preferredFramesPerSecond = 30
    view.isPaused = true
    view.clearColor = MTLClearColor(red: 0.024, green: 0.031, blue: 0.047, alpha: 1.0)
    view.delegate = self
    addSubview(view)
    self.mtkView = view

    var cache: CVMetalTextureCache?
    CVMetalTextureCacheCreate(kCFAllocatorDefault, nil, device, nil, &cache)
    self.textureCache = cache

    do {
      guard let library = device.makeDefaultLibrary(),
            let vertexFn = library.makeFunction(name: "liveFilmVertex"),
            let fragmentFn = library.makeFunction(name: "liveFilmFragment")
      else {
        emitCameraError("Missing Metal shader functions in default library")
        return
      }

      let desc = MTLRenderPipelineDescriptor()
      desc.vertexFunction = vertexFn
      desc.fragmentFunction = fragmentFn
      desc.colorAttachments[0].pixelFormat = view.colorPixelFormat
      self.pipelineState = try device.makeRenderPipelineState(descriptor: desc)
    } catch {
      emitCameraError("Metal pipeline init failed: \(error.localizedDescription)")
    }
  }

  private func getOrLoadLutTexture(lutId: String) -> MTLTexture? {
    metalCacheLock.lock()
    if let cached = lutTextureCache[lutId] {
      metalCacheLock.unlock()
      return cached
    }
    metalCacheLock.unlock()

    guard let device else { return nil }
    do {
      let data = try FilmAssetsLoader.loadLutData(lutId: lutId)
      let size = FilmAssetsLoader.lutGridSize
      let desc = MTLTextureDescriptor()
      desc.textureType = .type3D
      desc.pixelFormat = .rgba8Unorm
      desc.width = size
      desc.height = size
      desc.depth = size
      desc.usage = [.shaderRead]
      desc.storageMode = .shared

      guard let tex = device.makeTexture(descriptor: desc) else { return nil }
      data.withUnsafeBytes { ptr in
        guard let base = ptr.baseAddress else { return }
        tex.replace(
          region: MTLRegionMake3D(0, 0, 0, size, size, size),
          mipmapLevel: 0,
          slice: 0,
          withBytes: base,
          bytesPerRow: size * 4,
          bytesPerImage: size * size * 4
        )
      }

      metalCacheLock.lock()
      lutTextureCache[lutId] = tex
      metalCacheLock.unlock()
      return tex
    } catch {
      return nil
    }
  }

  private func getOrLoadGrainTexture() -> MTLTexture? {
    metalCacheLock.lock()
    if let cached = grainTexture {
      metalCacheLock.unlock()
      return cached
    }
    metalCacheLock.unlock()

    guard let device else { return nil }
    do {
      let data = try FilmAssetsLoader.loadGrainData()
      let size = FilmAssetsLoader.grainSize
      let desc = MTLTextureDescriptor.texture2DDescriptor(
        pixelFormat: .r8Unorm,
        width: size,
        height: size,
        mipmapped: false
      )
      desc.usage = [.shaderRead]
      desc.storageMode = .shared

      guard let tex = device.makeTexture(descriptor: desc) else { return nil }
      data.withUnsafeBytes { ptr in
        guard let base = ptr.baseAddress else { return }
        tex.replace(
          region: MTLRegionMake2D(0, 0, size, size),
          mipmapLevel: 0,
          withBytes: base,
          bytesPerRow: size
        )
      }

      metalCacheLock.lock()
      grainTexture = tex
      metalCacheLock.unlock()
      return tex
    } catch {
      return nil
    }
  }

  // MARK: - Camera Session Configuration

  private func updateSessionActiveState() {
    if isTornDown { return }
    let shouldRun = isActive
    mtkView?.isPaused = !shouldRun
    if shouldRun {
      startPhysicalOrientationUpdates()
    } else {
      stopPhysicalOrientationUpdates()
    }

    sessionQueue.async { [weak self] in
      guard let self, !self.isTornDown else { return }
      if shouldRun {
        if !self.isSessionConfigured {
          self.configureSession()
        }
        if let session = self.captureSession, !session.isRunning {
          session.startRunning()
        }
      } else {
        if let session = self.captureSession, session.isRunning {
          session.stopRunning()
        }
      }
    }
  }

  private func reconfigureSessionIfNeeded() {
    sessionQueue.async { [weak self] in
      guard let self, !self.isTornDown else { return }
      if !self.isSessionConfigured && !self.isActive {
        return
      }
      self.configureSession()
      if self.isActive, let session = self.captureSession, !session.isRunning {
        session.startRunning()
      }
    }
  }

  private func selectCameraDevice(for facing: String) -> (device: AVCaptureDevice?, wideFactor: CGFloat) {
    if facing == "front" {
      let front = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .front)
      return (front, 1.0)
    }

    let preferredTypes: [AVCaptureDevice.DeviceType] = [
      .builtInTripleCamera,
      .builtInDualWideCamera,
      .builtInWideAngleCamera
    ]
    let discovery = AVCaptureDevice.DiscoverySession(
      deviceTypes: preferredTypes,
      mediaType: .video,
      position: .back
    )
    if let device = discovery.devices.first {
      let switchFactors = device.virtualDeviceSwitchOverVideoZoomFactors
      let wideFactor: CGFloat = (device.deviceType != .builtInWideAngleCamera && !switchFactors.isEmpty)
        ? CGFloat(switchFactors[0].doubleValue)
        : 1.0
      return (device, max(1.0, wideFactor))
    }

    let fallback = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back)
    return (fallback, 1.0)
  }

  private func configureSession() {
    let selection = selectCameraDevice(for: currentFacing)
    guard let device = selection.device else {
      isSessionConfigured = true
      DispatchQueue.main.async { [weak self] in
        self?.mtkView?.isPaused = true
        self?.onCameraReady?([
          "available": false,
          "simulated": true,
          "hasUltrawide": false,
          "minZoom": 1.0,
          "maxZoom": 1.0,
          "supportsExposureCompensation": false,
          "minEv": 0.0,
          "maxEv": 0.0
        ])
      }
      return
    }

    let session = self.captureSession ?? AVCaptureSession()
    session.beginConfiguration()
    if session.canSetSessionPreset(.photo) {
      session.sessionPreset = .photo
    } else if session.canSetSessionPreset(.high) {
      session.sessionPreset = .high
    }

    if let existingInput = self.videoInput {
      session.removeInput(existingInput)
      self.videoInput = nil
    }

    do {
      let input = try AVCaptureDeviceInput(device: device)
      guard session.canAddInput(input) else {
        session.commitConfiguration()
        emitCameraError("Unable to attach camera input")
        return
      }
      session.addInput(input)
      self.videoInput = input
      self.activeDevice = device
      self.wideZoomFactor = selection.wideFactor
    } catch {
      session.commitConfiguration()
      emitCameraError("Camera input error: \(error.localizedDescription)")
      return
    }

    if self.videoOutput == nil {
      let vOut = AVCaptureVideoDataOutput()
      vOut.videoSettings = [
        kCVPixelBufferPixelFormatTypeKey as String: NSNumber(value: kCVPixelFormatType_32BGRA)
      ]
      vOut.alwaysDiscardsLateVideoFrames = true
      vOut.setSampleBufferDelegate(self, queue: sessionQueue)
      if session.canAddOutput(vOut) {
        session.addOutput(vOut)
        self.videoOutput = vOut
      }
    }

    if self.photoOutput == nil {
      let pOut = AVCapturePhotoOutput()
      pOut.isHighResolutionCaptureEnabled = true
      if session.canAddOutput(pOut) {
        session.addOutput(pOut)
        self.photoOutput = pOut
      }
    }

    if let conn = self.videoOutput?.connection(with: .video) {
      if conn.isVideoOrientationSupported {
        conn.videoOrientation = .portrait
      }
      if conn.isVideoMirroringSupported {
        conn.automaticallyAdjustsVideoMirroring = false
        conn.isVideoMirrored = (currentFacing == "front")
      }
    }

    session.commitConfiguration()
    self.captureSession = session
    self.isSessionConfigured = true

    applyZoomOnDevice(currentZoom, device: device, wideFactor: selection.wideFactor)
    applyExposureBiasOnDevice(currentExposureBias, device: device)

    let hasUltrawide = selection.wideFactor > 1.01
    let minLogicalZoom = Double(device.minAvailableVideoZoomFactor / selection.wideFactor)
    let maxLogicalZoom = min(6.0, Double(device.maxAvailableVideoZoomFactor / selection.wideFactor))
    let minEv = Double(device.minExposureTargetBias)
    let maxEv = Double(device.maxExposureTargetBias)
    let supportsEv = maxEv > minEv

    DispatchQueue.main.async { [weak self] in
      self?.onCameraReady?([
        "available": true,
        "simulated": false,
        "hasUltrawide": hasUltrawide,
        "minZoom": minLogicalZoom,
        "maxZoom": maxLogicalZoom,
        "supportsExposureCompensation": supportsEv,
        "minEv": minEv,
        "maxEv": maxEv
      ])
    }
  }

  private func applyZoom(_ zoomValue: Double) {
    currentZoom = zoomValue
    sessionQueue.async { [weak self] in
      guard let self, let device = self.activeDevice else { return }
      self.applyZoomOnDevice(zoomValue, device: device, wideFactor: self.wideZoomFactor)
    }
  }

  private func applyZoomOnDevice(
    _ logicalZoom: Double,
    device: AVCaptureDevice,
    wideFactor: CGFloat
  ) {
    let desired = CGFloat(logicalZoom) * wideFactor
    let maxAllowed = min(device.maxAvailableVideoZoomFactor, wideFactor * 6.0)
    let clamped = max(device.minAvailableVideoZoomFactor, min(maxAllowed, desired))
    do {
      try device.lockForConfiguration()
      device.videoZoomFactor = clamped
      device.unlockForConfiguration()
    } catch {
      // Non-fatal zoom lock failure
    }
  }

  private func applyExposureBias(_ evValue: Double) {
    let sanitized = evValue.isFinite ? max(-2.0, min(2.0, evValue)) : 0.0
    currentExposureBias = sanitized
    sessionQueue.async { [weak self] in
      guard let self, let device = self.activeDevice else { return }
      self.applyExposureBiasOnDevice(sanitized, device: device)
    }
  }

  private func applyExposureBiasOnDevice(_ evValue: Double, device: AVCaptureDevice) {
    guard evValue.isFinite, device.maxExposureTargetBias > device.minExposureTargetBias else {
      return
    }
    let clamped = max(
      device.minExposureTargetBias,
      min(device.maxExposureTargetBias, Float(evValue))
    )
    if abs(device.exposureTargetBias - clamped) < 0.005 {
      return
    }
    do {
      try device.lockForConfiguration()
      device.setExposureTargetBias(clamped, completionHandler: nil)
      device.unlockForConfiguration()
    } catch {
      // Non-fatal exposure bias lock failure
    }
  }

  // MARK: - Interactive Controls (Focus & Capture)

  func focusAtPoint(x: Double, y: Double) {
    let clampedX = Float(max(0.0, min(1.0, x)))
    let clampedY = Float(max(0.0, min(1.0, y)))

    sessionQueue.async { [weak self] in
      guard let self, let device = self.activeDevice else { return }
      let crop = self.cropScaleForFocus
      var tx = (clampedX - 0.5) * crop.x + 0.5
      let ty = (clampedY - 0.5) * crop.y + 0.5
      if self.currentFacing == "front" {
        tx = 1.0 - tx
      }
      let sensorPoint = CGPoint(
        x: CGFloat(max(0.0, min(1.0, ty))),
        y: CGFloat(max(0.0, min(1.0, 1.0 - tx)))
      )

      do {
        try device.lockForConfiguration()
        if device.isFocusPointOfInterestSupported {
          device.focusPointOfInterest = sensorPoint
          if device.isFocusModeSupported(.continuousAutoFocus) {
            device.focusMode = .autoFocus
          }
        }
        if device.isExposurePointOfInterestSupported {
          device.exposurePointOfInterest = sensorPoint
          if device.isExposureModeSupported(.continuousAutoExposure) {
            device.exposureMode = .continuousAutoExposure
          }
        }
        device.unlockForConfiguration()
      } catch {
        // Ignore transient focus lock errors
      }
    }
  }

  func capturePhoto(
    flash flashOverride: String?,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    sessionQueue.async { [weak self] in
      guard let self else {
        reject("camera_unavailable", "Camera view was deallocated.", nil)
        return
      }
      guard let photoOutput = self.photoOutput, let device = self.activeDevice else {
        reject("camera_unavailable", "Camera hardware is not available on this device.", nil)
        return
      }

      self.captureLock.lock()
      if self.pendingPhotoResolve != nil {
        self.captureLock.unlock()
        reject("capture_in_progress", "A photo capture is already in progress.", nil)
        return
      }
      self.pendingPhotoResolve = resolve
      self.pendingPhotoReject = reject
      let captureOrientation = PhysicalOrientationTracker.shared.videoOrientation
      self.captureLock.unlock()

      if let conn = photoOutput.connection(with: .video) {
        if conn.isVideoOrientationSupported {
          conn.videoOrientation = captureOrientation
        }
        if conn.isVideoMirroringSupported {
          conn.automaticallyAdjustsVideoMirroring = false
          conn.isVideoMirrored = (self.currentFacing == "front")
        }
      }

      let settings = AVCapturePhotoSettings(format: [AVVideoCodecKey: AVVideoCodecType.jpeg])
      settings.isHighResolutionPhotoEnabled = photoOutput.isHighResolutionCaptureEnabled

      let modeStr = flashOverride ?? self.currentFlash
      let requestedFlash: AVCaptureDevice.FlashMode
      switch modeStr {
      case "on":
        requestedFlash = .on
      case "auto":
        requestedFlash = .auto
      default:
        requestedFlash = .off
      }
      if device.hasFlash && photoOutput.supportedFlashModes.contains(requestedFlash) {
        settings.flashMode = requestedFlash
      } else {
        settings.flashMode = .off
      }

      photoOutput.capturePhoto(with: settings, delegate: self)
    }
  }

  // MARK: - AVCaptureVideoDataOutputSampleBufferDelegate

  func captureOutput(
    _ output: AVCaptureOutput,
    didOutput sampleBuffer: CMSampleBuffer,
    from connection: AVCaptureConnection
  ) {
    guard let pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
    frameLock.lock()
    latestPixelBuffer = pixelBuffer
    frameLock.unlock()
  }

  // MARK: - AVCapturePhotoCaptureDelegate

  func photoOutput(
    _ output: AVCapturePhotoOutput,
    didFinishProcessingPhoto photo: AVCapturePhoto,
    error: Error?
  ) {
    captureLock.lock()
    let resolve = pendingPhotoResolve
    let reject = pendingPhotoReject
    pendingPhotoResolve = nil
    pendingPhotoReject = nil
    captureLock.unlock()

    guard let resolve, let reject else { return }

    if let error {
      reject("capture_failed", error.localizedDescription, error)
      return
    }

    guard let data = photo.fileDataRepresentation() else {
      reject("capture_failed", "Photo capture produced empty JPEG data.", nil)
      return
    }

    do {
      let outURL = try FilmAssetsLoader.makeUniqueOutputFileURL(prefix: "shotcoach-live")
      try data.write(to: outURL, options: .atomic)
      let dimensions = Self.readOrientedPixelDimensions(from: data)
      resolve([
        "uri": outURL.absoluteString,
        "width": dimensions.width,
        "height": dimensions.height
      ])
    } catch {
      reject("capture_save_failed", error.localizedDescription, error)
    }
  }

  private static func readOrientedPixelDimensions(from data: Data) -> (width: Int, height: Int) {
    guard let source = CGImageSourceCreateWithData(data as CFData, nil),
          let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any]
    else {
      return (0, 0)
    }
    let rawW = (props[kCGImagePropertyPixelWidth] as? NSNumber)?.intValue ?? 0
    let rawH = (props[kCGImagePropertyPixelHeight] as? NSNumber)?.intValue ?? 0
    let orientation = (props[kCGImagePropertyOrientation] as? NSNumber)?.intValue ?? 1
    // EXIF orientations 5..8 swap width and height
    if orientation >= 5 && orientation <= 8 {
      return (rawH, rawW)
    }
    return (rawW, rawH)
  }

  // MARK: - MTKViewDelegate

  func mtkView(_ view: MTKView, drawableSizeWillChange size: CGSize) {
    // Aspect-fill crop is recomputed per draw from drawable & pixelBuffer sizes
  }

  func draw(in view: MTKView) {
    guard !isTornDown,
          let pipelineState,
          let commandQueue,
          let textureCache,
          let drawable = view.currentDrawable,
          let renderPassDesc = view.currentRenderPassDescriptor
    else {
      return
    }

    frameLock.lock()
    let pixelBuffer = latestPixelBuffer
    frameLock.unlock()

    guard let pixelBuffer else { return }

    let texW = CVPixelBufferGetWidth(pixelBuffer)
    let texH = CVPixelBufferGetHeight(pixelBuffer)
    guard texW > 0, texH > 0 else { return }

    var cvTextureOut: CVMetalTexture?
    let status = CVMetalTextureCacheCreateTextureFromImage(
      kCFAllocatorDefault,
      textureCache,
      pixelBuffer,
      nil,
      .bgra8Unorm,
      texW,
      texH,
      0,
      &cvTextureOut
    )
    guard status == kCVReturnSuccess,
          let cvTexture = cvTextureOut,
          let cameraTex = CVMetalTextureGetTexture(cvTexture)
    else {
      return
    }

    paramsLock.lock()
    let params = currentParams
    paramsLock.unlock()

    guard let lutTex = getOrLoadLutTexture(lutId: params.lutId),
          let grainTex = getOrLoadGrainTexture()
    else {
      return
    }

    let drawW = Float(max(1.0, view.drawableSize.width))
    let drawH = Float(max(1.0, view.drawableSize.height))
    let texAspect = Float(texW) / Float(texH)
    let viewAspect = drawW / drawH

    let uvScaleX: Float
    let uvScaleY: Float
    if viewAspect > texAspect {
      uvScaleX = 1.0
      uvScaleY = texAspect / viewAspect
    } else {
      uvScaleX = viewAspect / texAspect
      uvScaleY = 1.0
    }
    cropScaleForFocus = SIMD2<Float>(uvScaleX, uvScaleY)

    let wb = FilmWhiteBalance.computeGains(
      wbMode: params.wbMode,
      redShift: params.redShift,
      blueShift: params.blueShift
    )
    let seedFracX = Float(abs(params.seed.truncatingRemainder(dividingBy: 1.0)))
    let seedFracY = Float(abs((params.seed * 1.6180339).truncatingRemainder(dividingBy: 1.0)))
    let shortEdge = min(drawW, drawH)

    var uniforms = LiveFilmUniforms(
      cropScaleOffset: SIMD4<Float>(uvScaleX, uvScaleY, 0, 0),
      wbAndDr: SIMD4<Float>(wb.x, wb.y, wb.z, Float(params.dynamicRange)),
      toneAndColor: SIMD4<Float>(
        Float(params.highlight),
        Float(params.shadow),
        Float(params.color),
        Float(params.intensity)
      ),
      chromeParams: SIMD4<Float>(
        Float(params.colorChrome),
        Float(params.colorChromeBlue),
        Float(params.exposureBias),
        Float(params.vignette)
      ),
      grainParams: SIMD4<Float>(
        Float(params.grainStrength),
        Float(params.grainSize),
        seedFracX,
        seedFracY
      ),
      viewportParams: SIMD4<Float>(drawW, drawH, shortEdge, 0)
    )

    guard let cmdBuffer = commandQueue.makeCommandBuffer(),
          let encoder = cmdBuffer.makeRenderCommandEncoder(descriptor: renderPassDesc)
    else {
      return
    }

    encoder.setRenderPipelineState(pipelineState)
    encoder.setVertexBytes(&uniforms, length: MemoryLayout<LiveFilmUniforms>.stride, index: 0)
    encoder.setFragmentBytes(&uniforms, length: MemoryLayout<LiveFilmUniforms>.stride, index: 0)
    encoder.setFragmentTexture(cameraTex, index: 0)
    encoder.setFragmentTexture(lutTex, index: 1)
    encoder.setFragmentTexture(grainTex, index: 2)
    encoder.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4)
    encoder.endEncoding()

    cmdBuffer.present(drawable)
    cmdBuffer.commit()

    flushCounter += 1
    if flushCounter >= 30 {
      flushCounter = 0
      CVMetalTextureCacheFlush(textureCache, 0)
    }
  }

  private func emitCameraError(_ message: String) {
    DispatchQueue.main.async { [weak self] in
      self?.onCameraError?(["message": message])
    }
  }
}
