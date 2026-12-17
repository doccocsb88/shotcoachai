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

    let parsed = FilmRecipeParsedParams.from(params)
    let maxOutputEdge = parsed.maxOutputEdge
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

    let lutId = parsed.lutId
    let wbMode = parsed.wbMode
    let redShift = parsed.redShift
    let blueShift = parsed.blueShift
    let dynamicRange = parsed.dynamicRange
    let highlight = parsed.highlight
    let shadow = parsed.shadow
    let color = parsed.color
    let colorChrome = parsed.colorChrome
    let colorChromeBlue = parsed.colorChromeBlue
    let clarity = parsed.clarity
    let sharpness = parsed.sharpness
    let noiseReduction = parsed.noiseReduction
    let grainSize = parsed.grainSize
    let grainStrength = parsed.grainStrength
    let exposureBias = parsed.exposureBias
    let vignette = parsed.vignette
    let intensity = parsed.intensity
    let seed = parsed.seed

    let (gradeKernel, detailKernel) = try loadKernels()
    let lutImage = try loadLutImage(lutId: lutId)
    let grainImage = try loadGrainImage()

    let claritySigma = max(4.0, shortEdge * 0.018)
    let clarityBlur = inputImage
      .clampedToExtent()
      .applyingGaussianBlur(sigma: claritySigma)
      .cropped(to: imageExtent)

    let wbGains = FilmWhiteBalance.computeGains(wbMode: wbMode, redShift: redShift, blueShift: blueShift)
    let wbAndDr = CIVector(
      x: CGFloat(wbGains.x),
      y: CGFloat(wbGains.y),
      z: CGFloat(wbGains.z),
      w: CGFloat(dynamicRange)
    )
    let toneAndColor = CIVector(
      x: CGFloat(highlight),
      y: CGFloat(shadow),
      z: CGFloat(color),
      w: CGFloat(exposureBias)
    )
    let chromeAndClarity = CIVector(
      x: CGFloat(colorChrome),
      y: CGFloat(colorChromeBlue),
      z: CGFloat(clarity),
      w: CGFloat(vignette)
    )
    let imageMetrics = CIVector(
      x: imageExtent.width,
      y: imageExtent.height,
      z: 0,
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
      arguments: [inputImage, lutSampler, clarityBlur, wbAndDr, toneAndColor, chromeAndClarity, imageMetrics]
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

    let data = try FilmAssetsLoader.loadLutData(lutId: lutId)

    let lutImage = CIImage(
      bitmapData: data,
      bytesPerRow: FilmAssetsLoader.lutWidth * 4,
      size: CGSize(width: FilmAssetsLoader.lutWidth, height: FilmAssetsLoader.lutHeight),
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

    let rawData = try FilmAssetsLoader.loadGrainData()
    let pixelCount = FilmAssetsLoader.grainSize * FilmAssetsLoader.grainSize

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
      bytesPerRow: FilmAssetsLoader.grainSize * 4,
      size: CGSize(width: FilmAssetsLoader.grainSize, height: FilmAssetsLoader.grainSize),
      format: .RGBA8,
      colorSpace: nil
    )

    cacheLock.lock()
    grainImageCache = grainImage
    cacheLock.unlock()
    return grainImage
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
    try FilmAssetsLoader.makeUniqueOutputFileURL(prefix: "shotcoach-recipe-local")
  }
}
