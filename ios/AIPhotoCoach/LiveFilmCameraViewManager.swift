import AVFoundation
import CoreMotion
import Foundation
import React
import UIKit

/// Shared physical device orientation tracker backed by a single CMMotionManager
/// on hardware devices (ignoring Control Center Orientation Lock) with
/// UIDeviceOrientation fallback on iOS Simulator.
final class PhysicalOrientationTracker {
  static let shared = PhysicalOrientationTracker()

  private let lock = NSLock()
  private let motionManager = CMMotionManager()
  private let motionQueue: OperationQueue = {
    let queue = OperationQueue()
    queue.name = "co.q7labs.shotcoachai.physicalOrientation"
    queue.maxConcurrentOperationCount = 1
    return queue
  }()

  private var subscriberCount = 0
  private var listeners: [UUID: (String) -> Void] = [:]
  private var currentOrientation = "portrait"
  private var smoothedGravity: (x: Double, y: Double)?
  private var hasAccelerometerSample = false
  private var deviceOrientationObserver: NSObjectProtocol?

  private init() {}

  static func mapDeviceOrientation(_ orientation: UIDeviceOrientation) -> String? {
    switch orientation {
    case .portrait:
      return "portrait"
    case .landscapeLeft:
      return "landscape-left"
    case .landscapeRight:
      return "landscape-right"
    case .portraitUpsideDown:
      return "portrait-upside-down"
    default:
      return nil
    }
  }

  static func classifyGravity(gx: Double, gy: Double, current: String) -> String {
    let xyNorm = hypot(gx, gy)
    if xyNorm < 0.45 {
      return current
    }

    let angleDeg = atan2(gx, -gy) * (180.0 / .pi)
    let absAngle = abs(angleDeg)

    if absAngle <= 30 {
      return "portrait"
    }
    if angleDeg >= 60 && angleDeg <= 120 {
      return "landscape-right"
    }
    if angleDeg <= -60 && angleDeg >= -120 {
      return "landscape-left"
    }
    if absAngle >= 150 {
      return "portrait-upside-down"
    }
    return current
  }

  var videoOrientation: AVCaptureVideoOrientation {
    lock.lock()
    let orientation = currentOrientation
    lock.unlock()

    switch orientation {
    case "landscape-left":
      return .landscapeRight
    case "landscape-right":
      return .landscapeLeft
    case "portrait-upside-down":
      return .portraitUpsideDown
    default:
      return .portrait
    }
  }

  func currentOrientationString() -> String {
    lock.lock()
    let value = currentOrientation
    lock.unlock()
    return value
  }

  func hasActiveAccelerometerSample() -> Bool {
    lock.lock()
    let value = hasAccelerometerSample
    lock.unlock()
    return value
  }

  func addListener(_ handler: @escaping (String) -> Void) -> UUID {
    let id = UUID()
    lock.lock()
    listeners[id] = handler
    lock.unlock()
    beginTracking()
    return id
  }

  func removeListener(_ id: UUID) {
    lock.lock()
    listeners.removeValue(forKey: id)
    lock.unlock()
    endTracking()
  }

  func beginTracking() {
    lock.lock()
    subscriberCount += 1
    let shouldStart = subscriberCount == 1
    lock.unlock()

    guard shouldStart else { return }

    let setupDeviceNotifications = { [weak self] in
      guard let self else { return }
      self.lock.lock()
      let stillActive = self.subscriberCount > 0
      self.lock.unlock()
      guard stillActive else { return }

      if self.deviceOrientationObserver == nil {
        UIDevice.current.beginGeneratingDeviceOrientationNotifications()
        self.deviceOrientationObserver = NotificationCenter.default.addObserver(
          forName: UIDevice.orientationDidChangeNotification,
          object: nil,
          queue: .main
        ) { [weak self] _ in
          self?.handleDeviceOrientationDidChange()
        }
      }
      self.handleDeviceOrientationDidChange()
    }

    if Thread.isMainThread {
      setupDeviceNotifications()
    } else {
      DispatchQueue.main.async(execute: setupDeviceNotifications)
    }

    if motionManager.isAccelerometerAvailable && !motionManager.isAccelerometerActive {
      motionManager.accelerometerUpdateInterval = 0.12
      motionManager.startAccelerometerUpdates(to: motionQueue) { [weak self] data, error in
        guard error == nil, let data, let self else { return }
        let gx = data.acceleration.x
        let gy = data.acceleration.y
        guard gx.isFinite, gy.isFinite else { return }

        self.lock.lock()
        let prev = self.smoothedGravity
        let sx = prev != nil ? prev!.x + (gx - prev!.x) * 0.35 : gx
        let sy = prev != nil ? prev!.y + (gy - prev!.y) * 0.35 : gy
        self.smoothedGravity = (sx, sy)
        self.hasAccelerometerSample = true
        let next = Self.classifyGravity(gx: sx, gy: sy, current: self.currentOrientation)
        self.lock.unlock()

        self.publishOrientation(next)
      }
    }
  }

  func endTracking() {
    lock.lock()
    if subscriberCount > 0 {
      subscriberCount -= 1
    }
    let shouldStop = subscriberCount == 0
    if shouldStop {
      smoothedGravity = nil
      hasAccelerometerSample = false
    }
    lock.unlock()

    guard shouldStop else { return }

    if motionManager.isAccelerometerActive {
      motionManager.stopAccelerometerUpdates()
    }

    let teardownDeviceNotifications = { [weak self] in
      guard let self else { return }
      self.lock.lock()
      let stillStopped = self.subscriberCount == 0
      self.lock.unlock()
      guard stillStopped else { return }

      if let observer = self.deviceOrientationObserver {
        NotificationCenter.default.removeObserver(observer)
        self.deviceOrientationObserver = nil
        UIDevice.current.endGeneratingDeviceOrientationNotifications()
      }
    }

    if Thread.isMainThread {
      teardownDeviceNotifications()
    } else {
      DispatchQueue.main.async(execute: teardownDeviceNotifications)
    }
  }

  private func handleDeviceOrientationDidChange() {
    lock.lock()
    let accelerometerOwnsTransitions =
      motionManager.isAccelerometerAvailable && hasAccelerometerSample
    lock.unlock()

    if accelerometerOwnsTransitions {
      return
    }

    if let mapped = Self.mapDeviceOrientation(UIDevice.current.orientation) {
      publishOrientation(mapped)
    }
  }

  private func publishOrientation(_ next: String) {
    lock.lock()
    guard next != currentOrientation else {
      lock.unlock()
      return
    }
    currentOrientation = next
    let callbacks = Array(listeners.values)
    lock.unlock()

    guard !callbacks.isEmpty else { return }
    DispatchQueue.main.async {
      for callback in callbacks {
        callback(next)
      }
    }
  }
}

@objc(CameraOrientationModule)
final class CameraOrientationModule: RCTEventEmitter {
  private var listenerId: UUID?
  private var hasListeners = false

  override static func requiresMainQueueSetup() -> Bool {
    false
  }

  override func supportedEvents() -> [String]! {
    ["onPhysicalOrientationChange"]
  }

  override func startObserving() {
    hasListeners = true
    if listenerId == nil {
      listenerId = PhysicalOrientationTracker.shared.addListener { [weak self] orientation in
        guard let self, self.hasListeners else { return }
        self.sendEvent(
          withName: "onPhysicalOrientationChange",
          body: ["orientation": orientation]
        )
      }
    }

    DispatchQueue.main.async { [weak self] in
      guard let self, self.hasListeners else { return }
      let initial = PhysicalOrientationTracker.shared.currentOrientationString()
      self.sendEvent(
        withName: "onPhysicalOrientationChange",
        body: ["orientation": initial]
      )
    }
  }

  override func stopObserving() {
    hasListeners = false
    if let id = listenerId {
      listenerId = nil
      PhysicalOrientationTracker.shared.removeListener(id)
    }
  }

  override func invalidate() {
    stopObserving()
    super.invalidate()
  }

  @objc(getCurrentOrientation:rejecter:)
  func getCurrentOrientation(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      if PhysicalOrientationTracker.shared.hasActiveAccelerometerSample() {
        resolve(PhysicalOrientationTracker.shared.currentOrientationString())
        return
      }
      let mapped = PhysicalOrientationTracker.mapDeviceOrientation(UIDevice.current.orientation)
      resolve(mapped ?? PhysicalOrientationTracker.shared.currentOrientationString())
    }
  }
}

@objc(LiveFilmCameraViewManager)
final class LiveFilmCameraViewManager: RCTViewManager {
  override static func requiresMainQueueSetup() -> Bool {
    false
  }

  override func view() -> UIView! {
    LiveFilmCameraView()
  }
}

@objc(LiveFilmCameraModule)
final class LiveFilmCameraModule: NSObject {
  @objc var bridge: RCTBridge!

  @objc
  static func requiresMainQueueSetup() -> Bool {
    false
  }

  @objc(capturePhoto:flash:resolver:rejecter:)
  func capturePhoto(
    _ reactTag: NSNumber,
    flash: NSString?,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    // Bridge methods run on this module's own background queue, but
    // `addUIBlock` must be called on the UIManager queue (asserts otherwise).
    // Resolve the view on the main thread via `view(forReactTag:)` instead.
    DispatchQueue.main.async { [weak self] in
      guard let uiManager = self?.bridge?.uiManager else {
        reject("bridge_unavailable", "UIManager is not ready.", nil)
        return
      }
      guard let view = uiManager.view(forReactTag: reactTag) as? LiveFilmCameraView else {
        reject("view_not_found", "LiveFilmCameraView not found for tag \(reactTag).", nil)
        return
      }
      view.capturePhoto(flash: flash as String?, resolver: resolve, rejecter: reject)
    }
  }

  @objc(focusAtPoint:x:y:resolver:rejecter:)
  func focusAtPoint(
    _ reactTag: NSNumber,
    x: NSNumber,
    y: NSNumber,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async { [weak self] in
      guard let uiManager = self?.bridge?.uiManager else {
        reject("bridge_unavailable", "UIManager is not ready.", nil)
        return
      }
      guard let view = uiManager.view(forReactTag: reactTag) as? LiveFilmCameraView else {
        resolve(false)
        return
      }
      view.focusAtPoint(x: x.doubleValue, y: y.doubleValue)
      resolve(true)
    }
  }
}
