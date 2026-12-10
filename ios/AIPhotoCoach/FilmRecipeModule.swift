import CoreImage
import Foundation
import Metal
import React
import UIKit

@objc(FilmRecipeModule)
final class FilmRecipeModule: NSObject {
  private static let lutGridSize = 33
  private static let lutWidth = 33 * 33
  private static let lutHeight = 33
  private static let grainSize = 512

  private let renderQueue = DispatchQueue(
    label: "co.q7labs.shotcoachai.filmrecipe",
    qos: .userInitiated
  )
  private let cacheLock = NSLock()

  private lazy var srgbColorSpace: CGColorSpace = {
    CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB()
  }()

  private lazy var ciContext: CIContext = {
    let options: [CIContextOption: Any] = [
      .workingColorSpace: srgbColorSpace,
      .workingFormat: CIFormat.RGBAh,
      .cacheIntermediates: false
    ]
    if let device = MTLCreateSystemDefaultDevice() {
      return CIContext(mtlDevice: device, options: options)
    }
    return CIContext(options: options)
  }()

  private var gradeKernel: CIKernel?
  private var detailKernel: CIKernel?
  private var lutCache: [String: CIImage] = [:]
  private var grainImageCache: CIImage?

  @objc
  static func requiresMainQueueSetup() -> Bool {
    false
  }

  @objc(isAvailable:rejecter:)
  func isAvailable(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    renderQueue.async {
      do {
        _ = try self.loadKernels()
        resolve(true)
      } catch {
        resolve(false)
      }
    }
  }

  @objc(applyRecipe:params:resolver:rejecter:)
  func applyRecipe(
    _ imageUri: String,
    params: NSDictionary,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    renderQueue.async {
      let startTime = CFAbsoluteTimeGetCurrent()
      do {
        let result = try self.processImage(imageUri: imageUri, params: params, startTime: startTime)
        resolve(result)
      } catch {
        reject("film_recipe_render_failed", error.localizedDescription, error)
      }
    }
  }

  private func processImage(
    imageUri: String,
    params: NSDictionary,
    startTime: CFAbsoluteTime
  ) throws -> [String: Any] {
    let inputURL = try resolveInputURL(imageUri)
    guard var inputImage = CIImage(contentsOf: inputURL, options: [.applyOrientationProperty: true]) else {
      throw NSError(
        domain: "FilmRecipeModule",
        code: 101,
        userInfo: [NSLocalizedDescriptionKey: "Failed to decode source image at \(imageUri)"]
      )
    }

    if inputImage.extent.origin != .zero {
      inputImage = inputImage.transformed(
        by: CGAffineTransform(
          translationX: -inputImage.extent.origin.x,
          y: -inputImage.extent.origin.y
        )
      )
    }

    let maxOutputEdge = max(512, numberValue(params["maxOutputEdge"], default: 3840))
    let longEdge = max(inputImage.extent.width, inputImage.extent.height)
    if longEdge > CGFloat(maxOutputEdge), longEdge > 0 {
      let scale = CGFloat(maxOutputEdge) / longEdge
      let lanczos = CIFilter(name: "CILanczosScaleTransform")
      lanczos?.setValue(inputImage, forKey: kCIInputImageKey)
      lanczos?.setValue(scale, forKey: kCIInputScaleKey)
      lanczos?.setValue(1.0, forKey: kCIInputAspectRatioKey)
      if let scaled = lanczos?.outputImage {
        inputImage = scaled
        if inputImage.extent.origin != .zero {
          inputImage = inputImage.transformed(
            by: CGAffineTransform(
              translationX: -inputImage.extent.origin.x,
              y: -inputImage.extent.origin.y
            )
          )
        }
      }
    }

    let imageExtent = inputImage.extent
    let shortEdge = max(1.0, min(imageExtent.width, imageExtent.height))

    let lutId = (params["lutId"] as? String) ?? "studio_neutral"
    let wbMode = (params["wbMode"] as? String) ?? "auto"
    let redShift = numberValue(params["redShift"], default: 0)
    let blueShift = numberValue(params["blueShift"], default: 0)
    let dynamicRange = numberValue(params["dynamicRange"], default: 0.35)
    let highlight = numberValue(params["highlight"], default: 0)
    let shadow = numberValue(params["shadow"], default: 0)
    let color = numberValue(params["color"], default: 0)
    let colorChrome = numberValue(params["colorChrome"], default: 0)
    let colorChromeBlue = numberValue(params["colorChromeBlue"], default: 0)
    let clarity = numberValue(params["clarity"], default: 0)
    let sharpness = numberValue(params["sharpness"], default: 0)
    let noiseReduction = numberValue(params["noiseReduction"], default: 0)
    let grainEnabled = (params["grainEnabled"] as? Bool) ?? false
    let grainSize = numberValue(params["grainSize"], default: 1.0)
    let grainStrength = grainEnabled ? numberValue(params["grainStrength"], default: 0) : 0.0
    let intensity = numberValue(params["intensity"], default: 1.0)
    let seed = numberValue(params["seed"], default: 0.37)

    let (gradeKernel, detailKernel) = try loadKernels()
    let lutImage = try loadLutImage(lutId: lutId)
    let grainImage = try loadGrainImage()

    let claritySigma = max(4.0, shortEdge * 0.018)
    let clarityBlur = inputImage
      .clampedToExtent()
      .applyingGaussianBlur(sigma: claritySigma)
      .cropped(to: imageExtent)

    let wbGains = computeWhiteBalanceGains(wbMode: wbMode, redShift: redShift, blueShift: blueShift)
    let wbAndDr = CIVector(x: wbGains.x, y: wbGains.y, z: wbGains.z, w: CGFloat(dynamicRange))
    let toneAndColor = CIVector(x: CGFloat(highlight), y: CGFloat(shadow), z: CGFloat(color), w: 0)
    let chromeAndClarity = CIVector(
      x: CGFloat(colorChrome),
      y: CGFloat(colorChromeBlue),
      z: CGFloat(clarity),
      w: 0
    )

    let lutExtent = lutImage.extent
    let lutSampler = CISampler(
      image: lutImage,
      options: [kCISamplerFilterMode: kCISamplerFilterNearest]
    )
    guard let gradedImage = gradeKernel.apply(
      extent: imageExtent,
      roiCallback: { index, rect in
        index == 1 ? lutExtent : rect
      },
      arguments: [inputImage, lutSampler, clarityBlur, wbAndDr, toneAndColor, chromeAndClarity]
    ) else {
      throw NSError(
        domain: "FilmRecipeModule",
        code: 102,
        userInfo: [NSLocalizedDescriptionKey: "filmGradeCore kernel returned nil"]
      )
    }

    let detailSigma = max(0.8, shortEdge * 0.0012)
    let smallBlur = gradedImage
      .clampedToExtent()
      .applyingGaussianBlur(sigma: detailSigma)
      .cropped(to: imageExtent)

    let seedFracX = seed.truncatingRemainder(dividingBy: 1.0)
    let seedFracY = (seed * 1.6180339).truncatingRemainder(dividingBy: 1.0)
    let detailParams = CIVector(
      x: CGFloat(sharpness),
      y: CGFloat(noiseReduction),
      z: CGFloat(intensity),
      w: shortEdge
    )
    let grainParams = CIVector(
      x: CGFloat(grainStrength),
      y: CGFloat(grainSize),
      z: CGFloat(abs(seedFracX)),
      w: CGFloat(abs(seedFracY))
    )

    let grainExtent = grainImage.extent
    guard let outputImage = detailKernel.apply(
      extent: imageExtent,
      roiCallback: { index, rect in
        index == 3 ? grainExtent : rect
      },
      arguments: [gradedImage, smallBlur, inputImage, grainImage, detailParams, grainParams]
    ) else {
      throw NSError(
        domain: "FilmRecipeModule",
        code: 103,
        userInfo: [NSLocalizedDescriptionKey: "filmDetailAndGrain kernel returned nil"]
      )
    }

    let outURL = try makeOutputFileURL()
    try ciContext.writeJPEGRepresentation(
      of: outputImage,
      to: outURL,
      colorSpace: srgbColorSpace,
      options: [
        kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption: 0.94
      ]
    )

    let elapsedMs = Int(((CFAbsoluteTimeGetCurrent() - startTime) * 1000.0).rounded())
    return [
      "uri": outURL.absoluteString,
      "width": Int(imageExtent.width.rounded()),
      "height": Int(imageExtent.height.rounded()),
      "elapsedMs": elapsedMs,
      "engine": "ios_coreimage_metal"
    ]
  }

  private func loadKernels() throws -> (CIKernel, CIKernel) {
    cacheLock.lock()
    defer { cacheLock.unlock() }

    if let g = gradeKernel, let d = detailKernel {
      return (g, d)
    }

    guard let metallibURL = Bundle.main.url(
      forResource: "FilmRecipeKernels.ci",
      withExtension: "metallib"
    ) else {
      throw NSError(
        domain: "FilmRecipeModule",
        code: 104,
        userInfo: [NSLocalizedDescriptionKey: "Missing FilmRecipeKernels.ci.metallib in app bundle"]
      )
    }

    let data = try Data(contentsOf: metallibURL)
    let g = try CIKernel(functionName: "filmGradeCore", fromMetalLibraryData: data)
    let d = try CIKernel(functionName: "filmDetailAndGrain", fromMetalLibraryData: data)
    gradeKernel = g
    detailKernel = d
    return (g, d)
  }

  private func loadLutImage(lutId: String) throws -> CIImage {
    cacheLock.lock()
    if let cached = lutCache[lutId] {
      cacheLock.unlock()
      return cached
    }
    cacheLock.unlock()

    let safeId = lutId.replacingOccurrences(of: "/", with: "")
    guard let url =
      Bundle.main.url(forResource: safeId, withExtension: "lut3d", subdirectory: "FilmAssets") ??
      Bundle.main.url(forResource: safeId, withExtension: "lut3d")
    else {
      throw NSError(
        domain: "FilmRecipeModule",
        code: 105,
        userInfo: [NSLocalizedDescriptionKey: "Missing 3D LUT asset: \(safeId).lut3d"]
      )
    }

    let data = try Data(contentsOf: url)
    let expectedBytes = Self.lutWidth * Self.lutHeight * 4
    guard data.count == expectedBytes else {
      throw NSError(
        domain: "FilmRecipeModule",
        code: 106,
        userInfo: [NSLocalizedDescriptionKey: "Invalid LUT byte size for \(safeId): \(data.count)"]
      )
    }

    let lutImage = CIImage(
      bitmapData: data,
      bytesPerRow: Self.lutWidth * 4,
      size: CGSize(width: Self.lutWidth, height: Self.lutHeight),
      format: .RGBA8,
      colorSpace: nil
    )

    cacheLock.lock()
    lutCache[lutId] = lutImage
    cacheLock.unlock()
    return lutImage
  }

  private func loadGrainImage() throws -> CIImage {
    cacheLock.lock()
    if let cached = grainImageCache {
      cacheLock.unlock()
      return cached
    }
    cacheLock.unlock()

    guard let url =
      Bundle.main.url(forResource: "film_grain_512", withExtension: "raw", subdirectory: "FilmAssets") ??
      Bundle.main.url(forResource: "film_grain_512", withExtension: "raw")
    else {
      throw NSError(
        domain: "FilmRecipeModule",
        code: 107,
        userInfo: [NSLocalizedDescriptionKey: "Missing film_grain_512.raw asset"]
      )
    }

    let rawData = try Data(contentsOf: url)
    let pixelCount = Self.grainSize * Self.grainSize
    guard rawData.count == pixelCount else {
      throw NSError(
        domain: "FilmRecipeModule",
        code: 108,
        userInfo: [NSLocalizedDescriptionKey: "Invalid grain byte size: \(rawData.count)"]
      )
    }

    // Expand R8 to RGBA8 (colorSpace: nil) for uniform sampling across all iOS versions
    var rgba = Data(count: pixelCount * 4)
    rawData.withUnsafeBytes { srcPtr in
      rgba.withUnsafeMutableBytes { dstPtr in
        guard
          let src = srcPtr.bindMemory(to: UInt8.self).baseAddress,
          let dst = dstPtr.bindMemory(to: UInt8.self).baseAddress
        else { return }
        for i in 0..<pixelCount {
          let v = src[i]
          let base = i * 4
          dst[base] = v
          dst[base + 1] = v
          dst[base + 2] = v
          dst[base + 3] = 255
        }
      }
    }

    let grainImage = CIImage(
      bitmapData: rgba,
      bytesPerRow: Self.grainSize * 4,
      size: CGSize(width: Self.grainSize, height: Self.grainSize),
      format: .RGBA8,
      colorSpace: nil
    )

    cacheLock.lock()
    grainImageCache = grainImage
    cacheLock.unlock()
    return grainImage
  }

  private func computeWhiteBalanceGains(
    wbMode: String,
    redShift: Double,
    blueShift: Double
  ) -> (x: CGFloat, y: CGFloat, z: CGFloat) {
    var baseR = 1.0
    var baseG = 1.0
    var baseB = 1.0

    switch wbMode {
    case "auto_white":
      baseR = 0.985; baseG = 1.0; baseB = 1.020
    case "daylight":
      baseR = 1.025; baseG = 1.0; baseB = 0.965
    case "6500k":
      baseR = 1.030; baseG = 1.0; baseB = 0.955
    case "5800k":
      baseR = 1.018; baseG = 1.0; baseB = 0.975
    case "5200k":
      baseR = 1.005; baseG = 1.0; baseB = 0.992
    case "shade":
      baseR = 1.055; baseG = 1.0; baseB = 0.930
    case "cloudy":
      baseR = 1.038; baseG = 1.0; baseB = 0.950
    case "tungsten":
      baseR = 0.915; baseG = 0.995; baseB = 1.105
    case "fluorescent_1":
      baseR = 0.970; baseG = 1.025; baseB = 1.035
    case "fluorescent_3":
      baseR = 0.935; baseG = 1.015; baseB = 1.080
    default:
      break
    }

    let rMul = 1.0 + redShift * 0.024
    let bMul = 1.0 + blueShift * 0.024
    let rawR = max(0.5, baseR * rMul)
    let rawG = max(0.5, baseG)
    let rawB = max(0.5, baseB * bMul)
    let lum = 0.2126 * rawR + 0.7152 * rawG + 0.0722 * rawB
    let invLum = lum > 1e-4 ? (1.0 / lum) : 1.0
    return (CGFloat(rawR * invLum), CGFloat(rawG * invLum), CGFloat(rawB * invLum))
  }

  private func resolveInputURL(_ imageUri: String) throws -> URL {
    if imageUri.hasPrefix("file://"), let url = URL(string: imageUri) {
      return url
    }
    if imageUri.hasPrefix("/") {
      return URL(fileURLWithPath: imageUri)
    }
    if let url = URL(string: imageUri), url.scheme != nil {
      return url
    }
    throw NSError(
      domain: "FilmRecipeModule",
      code: 109,
      userInfo: [NSLocalizedDescriptionKey: "Unsupported image URI: \(imageUri)"]
    )
  }

  private func makeOutputFileURL() throws -> URL {
    let docsDir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    let imageDir = docsDir.appendingPathComponent("shotcoach-images", isDirectory: true)
    if !FileManager.default.fileExists(atPath: imageDir.path) {
      try FileManager.default.createDirectory(at: imageDir, withIntermediateDirectories: true)
    }
    let timestampMs = Int(Date().timeIntervalSince1970 * 1000.0)
    return imageDir.appendingPathComponent("shotcoach-recipe-local-\(timestampMs).jpg")
  }

  private func numberValue(_ value: Any?, default fallback: Double) -> Double {
    if let num = value as? NSNumber {
      return num.doubleValue
    }
    return fallback
  }
}
