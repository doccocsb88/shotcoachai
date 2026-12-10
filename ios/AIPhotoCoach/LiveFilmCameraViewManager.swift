import Foundation
import React
import UIKit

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
