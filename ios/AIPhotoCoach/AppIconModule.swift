import Foundation
import UIKit
import React

@objc(AppIconModule)
final class AppIconModule: NSObject {
  private let idToAlternateName: [String: String?] = [
    "default": nil,
    "live_coach": "AppIconLiveCoach",
    "pose_horizon": "AppIconPoseHorizon",
    "silver_monolith": "AppIconSilverMonolith",
    "obsidian_crimson": "AppIconObsidianCrimson",
    "cobalt_iris": "AppIconCobaltIris"
  ]

  private let alternateNameToId: [String: String] = [
    "AppIconLiveCoach": "live_coach",
    "AppIconPoseHorizon": "pose_horizon",
    "AppIconSilverMonolith": "silver_monolith",
    "AppIconObsidianCrimson": "obsidian_crimson",
    "AppIconCobaltIris": "cobalt_iris"
  ]

  @objc
  static func requiresMainQueueSetup() -> Bool {
    false
  }

  @objc(isSupported:rejecter:)
  func isSupported(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      resolve(UIApplication.shared.supportsAlternateIcons)
    }
  }

  @objc(getCurrentIcon:rejecter:)
  func getCurrentIcon(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      guard let currentName = UIApplication.shared.alternateIconName else {
        resolve("default")
        return
      }
      resolve(self.alternateNameToId[currentName] ?? "default")
    }
  }

  @objc(setIcon:resolver:rejecter:)
  func setIcon(
    _ iconId: String?,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    let normalizedId = (iconId?.isEmpty == false ? iconId : nil) ?? "default"

    guard let targetEntry = idToAlternateName[normalizedId] else {
      reject("invalid_app_icon_id", "Unknown app icon id: \(normalizedId)", nil)
      return
    }

    DispatchQueue.main.async {
      guard UIApplication.shared.supportsAlternateIcons else {
        reject("app_icon_unsupported", "Alternate app icons are not supported on this device.", nil)
        return
      }

      if UIApplication.shared.alternateIconName == targetEntry {
        resolve(normalizedId)
        return
      }

      UIApplication.shared.setAlternateIconName(targetEntry) { error in
        if let error {
          reject("set_app_icon_failed", error.localizedDescription, error)
          return
        }
        resolve(normalizedId)
      }
    }
  }
}
