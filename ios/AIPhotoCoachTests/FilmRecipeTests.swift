@testable import AIPhotoCoach
import CoreImage
import ImageIO
import Metal
import UIKit
import XCTest

final class FilmRecipeTests: XCTestCase {
  private struct RecipeFixture: Decodable {
    let id: String
    let title: String
    let filmSimulation: String
    let params: FixtureParams
  }

  private struct FixtureParams: Decodable {
    let lutId: String
    let wbMode: String
    let redShift: Double
    let blueShift: Double
    let dynamicRange: Double
    let highlight: Double
    let shadow: Double
    let color: Double
    let colorChrome: Double
    let colorChromeBlue: Double
    let clarity: Double
    let sharpness: Double
    let noiseReduction: Double
    let grainEnabled: Bool
    let grainSize: Double
    let grainStrength: Double
    let exposureBias: Double
    let vignette: Double
    let intensity: Double
    let maxOutputEdge: Int
    let seed: Double

    func toNSDictionary(
      lutIdOverride: String? = nil,
      exposureBiasOverride: Double? = nil,
      vignetteOverride: Double? = nil,
      clarityOverride: Double? = nil,
      sharpnessOverride: Double? = nil,
      noiseReductionOverride: Double? = nil,
      grainEnabledOverride: Bool? = nil,
      grainSizeOverride: Double? = nil,
      grainStrengthOverride: Double? = nil,
      dynamicRangeOverride: Double? = nil,
      colorChromeOverride: Double? = nil,
      colorChromeBlueOverride: Double? = nil,
      highlightOverride: Double? = nil,
      shadowOverride: Double? = nil,
      colorOverride: Double? = nil,
      intensityOverride: Double? = nil,
      maxOutputEdgeOverride: Int? = nil
    ) -> NSDictionary {
      [
        "lutId": lutIdOverride ?? lutId,
        "wbMode": wbMode,
        "redShift": redShift,
        "blueShift": blueShift,
        "dynamicRange": dynamicRangeOverride ?? dynamicRange,
        "highlight": highlightOverride ?? highlight,
        "shadow": shadowOverride ?? shadow,
        "color": colorOverride ?? color,
        "colorChrome": colorChromeOverride ?? colorChrome,
        "colorChromeBlue": colorChromeBlueOverride ?? colorChromeBlue,
        "clarity": clarityOverride ?? clarity,
        "sharpness": sharpnessOverride ?? sharpness,
        "noiseReduction": noiseReductionOverride ?? noiseReduction,
        "grainEnabled": grainEnabledOverride ?? grainEnabled,
        "grainSize": grainSizeOverride ?? grainSize,
        "grainStrength": grainStrengthOverride ?? grainStrength,
        "exposureBias": exposureBiasOverride ?? exposureBias,
        "vignette": vignetteOverride ?? vignette,
        "intensity": intensityOverride ?? intensity,
        "maxOutputEdge": maxOutputEdgeOverride ?? maxOutputEdge,
        "seed": seed
      ]
    }
  }

  private struct ImageStats {
    let width: Int
    let height: Int
    let minLuma: Double
    let maxLuma: Double
    let centerAvgLuma: Double
    let cornerAvgLuma: Double
    let stdDev: Double
  }

  private var module: FilmRecipeModule!
  private var testImageURL: URL!
  private var highResImageURL: URL!

  override func setUpWithError() throws {
    try super.setUpWithError()
    module = FilmRecipeModule()
    let tmpDir = FileManager.default.temporaryDirectory
    testImageURL = tmpDir.appendingPathComponent("ios_recipe_test_640x480.jpg")
    highResImageURL = tmpDir.appendingPathComponent("ios_recipe_test_1600x1200.jpg")
    try createSyntheticTestImage(at: testImageURL, width: 640, height: 480)
    try createSyntheticTestImage(at: highResImageURL, width: 1600, height: 1200)
  }

  override func tearDownWithError() throws {
    if let url = testImageURL {
      try? FileManager.default.removeItem(at: url)
    }
    if let url = highResImageURL {
      try? FileManager.default.removeItem(at: url)
    }
    try super.tearDownWithError()
  }

  func testCoreImageMetalEngineIsAvailable() {
    let exp = expectation(description: "FilmRecipeModule.isAvailable")
    var available = false
    module.isAvailable({ value in
      available = (value as? Bool) ?? false
      exp.fulfill()
    }, rejecter: { code, message, _ in
      XCTFail("isAvailable rejected: \(code ?? "") \(message ?? "")")
      exp.fulfill()
    })
    wait(for: [exp], timeout: 10.0)
    XCTAssertTrue(available, "FilmRecipeModule should be available with CoreImage + Metal")
  }

  func testLiveFilmMetalShaderCompilesPipeline() throws {
    guard let device = MTLCreateSystemDefaultDevice() else {
      throw XCTSkip("Metal device unavailable in this environment")
    }
    guard let library = device.makeDefaultLibrary() else {
      XCTFail("Missing default Metal library in main bundle")
      return
    }
    guard let vertexFn = library.makeFunction(name: "liveFilmVertex"),
          let fragmentFn = library.makeFunction(name: "liveFilmFragment") else {
      XCTFail("Missing liveFilmVertex or liveFilmFragment in default Metal library")
      return
    }
    let desc = MTLRenderPipelineDescriptor()
    desc.vertexFunction = vertexFn
    desc.fragmentFunction = fragmentFn
    desc.colorAttachments[0].pixelFormat = .bgra8Unorm
    let pipeline = try device.makeRenderPipelineState(descriptor: desc)
    XCTAssertNotNil(pipeline)
  }

  func testAllBundledFilmAssetsAreValid() throws {
    let grainData = try FilmAssetsLoader.loadGrainData()
    XCTAssertEqual(grainData.count, 512 * 512)

    let lutURLs = Bundle.main.urls(forResourcesWithExtension: "lut3d", subdirectory: "FilmAssets")
      ?? Bundle.main.urls(forResourcesWithExtension: "lut3d", subdirectory: nil)
      ?? []
    XCTAssertGreaterThanOrEqual(lutURLs.count, 39, "Expected at least 39 .lut3d files in FilmAssets")

    var availableLutIds = Set<String>()
    for url in lutURLs {
      let lutId = url.deletingPathExtension().lastPathComponent
      let data = try FilmAssetsLoader.loadLutData(lutId: lutId)
      XCTAssertEqual(data.count, 33 * 33 * 33 * 4, "Unexpected LUT byte size for \(lutId)")
      availableLutIds.insert(lutId)
    }

    let fixtures = try loadRecipeFixtures()
    XCTAssertEqual(fixtures.count, 73, "Expected 73 recipe fixtures")
    for fixture in fixtures {
      XCTAssertTrue(
        availableLutIds.contains(fixture.params.lutId),
        "Recipe \(fixture.id) references missing LUT \(fixture.params.lutId)"
      )
    }
  }

  func testAllRecipesRenderWithoutCrash() throws {
    let fixtures = try loadRecipeFixtures()
    XCTAssertEqual(fixtures.count, 73)

    for (idx, fixture) in fixtures.enumerated() {
      let result = try runApplyRecipe(
        imageURL: testImageURL,
        params: fixture.params.toNSDictionary()
      )
      guard let uriStr = result["uri"] as? String,
            let outURL = URL(string: uriStr) else {
        XCTFail("Missing output uri for \(fixture.id)")
        continue
      }
      defer { try? FileManager.default.removeItem(at: outURL) }

      XCTAssertEqual(result["engine"] as? String, "ios_coreimage_metal")
      XCTAssertEqual(result["width"] as? Int, 640, "Width mismatch for \(fixture.id)")
      XCTAssertEqual(result["height"] as? Int, 480, "Height mismatch for \(fixture.id)")
      XCTAssertTrue(FileManager.default.fileExists(atPath: outURL.path), "Missing output file for \(fixture.id)")

      let stats = try analyzeImage(at: outURL)
      XCTAssertEqual(stats.width, 640)
      XCTAssertEqual(stats.height, 480)
      XCTAssertGreaterThan(stats.stdDev, 5.0, "Flat/blank output for \(fixture.id)")
      XCTAssertGreaterThan(stats.maxLuma, stats.minLuma + 20.0, "Low dynamic range output for \(fixture.id)")

      let elapsed = result["elapsedMs"] as? Int ?? -1
      print("[FilmRecipeTest] [\(idx + 1)/\(fixtures.count)] PASS \(fixture.id) lut=\(fixture.params.lutId) \(elapsed)ms")
    }
  }

  func testExposureBiasAndVignettePipeline() throws {
    let fixtures = try loadRecipeFixtures()
    let neutralBase = try XCTUnwrap(fixtures.first).params

    let neutral = try renderAndAnalyze(
      params: neutralBase.toNSDictionary(
        lutIdOverride: "studio_neutral",
        exposureBiasOverride: 0.0,
        vignetteOverride: 0.0,
        clarityOverride: 0.0,
        sharpnessOverride: 0.0,
        noiseReductionOverride: 0.0,
        grainEnabledOverride: false,
        grainStrengthOverride: 0.0,
        dynamicRangeOverride: 0.35,
        colorChromeOverride: 0.0,
        colorChromeBlueOverride: 0.0,
        highlightOverride: 0.0,
        shadowOverride: 0.0,
        colorOverride: 0.0,
        intensityOverride: 1.0,
        maxOutputEdgeOverride: 640
      )
    )
    let bright = try renderAndAnalyze(
      params: neutralBase.toNSDictionary(
        lutIdOverride: "studio_neutral",
        exposureBiasOverride: 1.5,
        vignetteOverride: 0.0,
        clarityOverride: 0.0,
        sharpnessOverride: 0.0,
        noiseReductionOverride: 0.0,
        grainEnabledOverride: false,
        grainStrengthOverride: 0.0,
        dynamicRangeOverride: 0.35,
        colorChromeOverride: 0.0,
        colorChromeBlueOverride: 0.0,
        highlightOverride: 0.0,
        shadowOverride: 0.0,
        colorOverride: 0.0,
        intensityOverride: 1.0,
        maxOutputEdgeOverride: 640
      )
    )
    let dark = try renderAndAnalyze(
      params: neutralBase.toNSDictionary(
        lutIdOverride: "studio_neutral",
        exposureBiasOverride: -1.5,
        vignetteOverride: 0.0,
        clarityOverride: 0.0,
        sharpnessOverride: 0.0,
        noiseReductionOverride: 0.0,
        grainEnabledOverride: false,
        grainStrengthOverride: 0.0,
        dynamicRangeOverride: 0.35,
        colorChromeOverride: 0.0,
        colorChromeBlueOverride: 0.0,
        highlightOverride: 0.0,
        shadowOverride: 0.0,
        colorOverride: 0.0,
        intensityOverride: 1.0,
        maxOutputEdgeOverride: 640
      )
    )
    let vignetted = try renderAndAnalyze(
      params: neutralBase.toNSDictionary(
        lutIdOverride: "studio_neutral",
        exposureBiasOverride: 0.0,
        vignetteOverride: 0.85,
        clarityOverride: 0.0,
        sharpnessOverride: 0.0,
        noiseReductionOverride: 0.0,
        grainEnabledOverride: false,
        grainStrengthOverride: 0.0,
        dynamicRangeOverride: 0.35,
        colorChromeOverride: 0.0,
        colorChromeBlueOverride: 0.0,
        highlightOverride: 0.0,
        shadowOverride: 0.0,
        colorOverride: 0.0,
        intensityOverride: 1.0,
        maxOutputEdgeOverride: 640
      )
    )

    print("[FilmRecipeTest] EV centerAvg: neutral=\(neutral.centerAvgLuma), bright=\(bright.centerAvgLuma), dark=\(dark.centerAvgLuma)")
    let neutralRatio = neutral.cornerAvgLuma / neutral.centerAvgLuma
    let vignettedRatio = vignetted.cornerAvgLuma / vignetted.centerAvgLuma
    print("[FilmRecipeTest] Vignette corner/center: neutral=\(neutralRatio), vignetted=\(vignettedRatio)")

    XCTAssertGreaterThan(bright.centerAvgLuma, neutral.centerAvgLuma + 15.0)
    XCTAssertLessThan(dark.centerAvgLuma, neutral.centerAvgLuma - 15.0)
    XCTAssertLessThan(vignettedRatio, neutralRatio - 0.10)

    let extremeCombos: [NSDictionary] = [
      neutralBase.toNSDictionary(
        lutIdOverride: "halation_800",
        exposureBiasOverride: -2.0,
        vignetteOverride: 1.0,
        clarityOverride: -4.0,
        sharpnessOverride: -4.0,
        noiseReductionOverride: 0.0,
        grainEnabledOverride: true,
        grainSizeOverride: 1.45,
        grainStrengthOverride: 0.85,
        dynamicRangeOverride: 1.0,
        colorChromeOverride: 1.0,
        colorChromeBlueOverride: 1.0,
        highlightOverride: -2.0,
        shadowOverride: -2.0,
        colorOverride: -4.0,
        intensityOverride: 1.0,
        maxOutputEdgeOverride: 640
      ),
      neutralBase.toNSDictionary(
        lutIdOverride: "bleach_bypass",
        exposureBiasOverride: 2.0,
        vignetteOverride: 1.0,
        clarityOverride: 4.0,
        sharpnessOverride: 4.0,
        noiseReductionOverride: 4.0,
        grainEnabledOverride: true,
        grainSizeOverride: 0.65,
        grainStrengthOverride: 0.85,
        dynamicRangeOverride: 1.0,
        colorChromeOverride: 1.0,
        colorChromeBlueOverride: 1.0,
        highlightOverride: 4.0,
        shadowOverride: 4.0,
        colorOverride: 4.0,
        intensityOverride: 1.0,
        maxOutputEdgeOverride: 640
      ),
      neutralBase.toNSDictionary(
        lutIdOverride: "studio_neutral",
        exposureBiasOverride: 1.5,
        vignetteOverride: 1.0,
        intensityOverride: 0.0,
        maxOutputEdgeOverride: 640
      ),
      neutralBase.toNSDictionary(
        lutIdOverride: "studio_neutral",
        exposureBiasOverride: -1.0,
        vignetteOverride: 0.5,
        intensityOverride: 0.5,
        maxOutputEdgeOverride: 640
      )
    ]

    for combo in extremeCombos {
      let stats = try renderAndAnalyze(params: combo)
      XCTAssertEqual(stats.width, 640)
      XCTAssertEqual(stats.height, 480)
      XCTAssertGreaterThan(stats.stdDev, 3.0)
    }
  }

  func testAllWhiteBalanceModesAndNilParamsSafe() {
    let wbModes = [
      "auto",
      "auto_white",
      "daylight",
      "6500k",
      "5800k",
      "5200k",
      "shade",
      "cloudy",
      "tungsten",
      "fluorescent_1",
      "fluorescent_3"
    ]
    let shifts: [Double] = [-9, 0, 9]
    for mode in wbModes {
      for rShift in shifts {
        for bShift in shifts {
          let gains = FilmWhiteBalance.computeGains(wbMode: mode, redShift: rShift, blueShift: bShift)
          XCTAssertTrue(gains.x.isFinite && gains.x > 0)
          XCTAssertTrue(gains.y.isFinite && gains.y > 0)
          XCTAssertTrue(gains.z.isFinite && gains.z > 0)
        }
      }
    }

    let defaults = FilmRecipeParsedParams.from(nil)
    XCTAssertEqual(defaults.lutId, "studio_neutral")
    XCTAssertEqual(defaults.wbMode, "auto")
    XCTAssertEqual(defaults.exposureBias, 0)
    XCTAssertEqual(defaults.vignette, 0)
    XCTAssertEqual(defaults.intensity, 1.0)
    XCTAssertEqual(defaults.maxOutputEdge, 3840)
  }

  func testStressRepeatedHighResRenders() throws {
    let fixtures = try loadRecipeFixtures()
    var seenLuts = Set<String>()
    var distinctFixtures: [RecipeFixture] = []
    for f in fixtures where !seenLuts.contains(f.params.lutId) {
      seenLuts.insert(f.params.lutId)
      distinctFixtures.append(f)
      if distinctFixtures.count == 15 {
        break
      }
    }
    XCTAssertEqual(distinctFixtures.count, 15)

    for (idx, fixture) in distinctFixtures.enumerated() {
      let result = try runApplyRecipe(
        imageURL: highResImageURL,
        params: fixture.params.toNSDictionary(maxOutputEdgeOverride: 1600)
      )
      guard let uriStr = result["uri"] as? String,
            let outURL = URL(string: uriStr) else {
        XCTFail("Missing high-res output uri for \(fixture.id)")
        continue
      }
      defer { try? FileManager.default.removeItem(at: outURL) }

      XCTAssertEqual(result["width"] as? Int, 1600)
      XCTAssertEqual(result["height"] as? Int, 1200)
      XCTAssertTrue(FileManager.default.fileExists(atPath: outURL.path))
      let elapsed = result["elapsedMs"] as? Int ?? -1
      print("[FilmRecipeTest] [Stress \(idx + 1)/15] PASS \(fixture.id) 1600x1200 \(elapsed)ms")
    }
  }

  // MARK: - Helpers

  private func loadRecipeFixtures() throws -> [RecipeFixture] {
    let bundle = Bundle(for: type(of: self))
    let url = try XCTUnwrap(
      bundle.url(forResource: "film_recipe_fixtures", withExtension: "json"),
      "Missing film_recipe_fixtures.json in test bundle"
    )
    let data = try Data(contentsOf: url)
    return try JSONDecoder().decode([RecipeFixture].self, from: data)
  }

  private func runApplyRecipe(imageURL: URL, params: NSDictionary) throws -> [String: Any] {
    let exp = expectation(description: "applyRecipe")
    var output: [String: Any]?
    var failure: Error?

    module.applyRecipe(
      imageURL.absoluteString,
      params: params,
      resolver: { result in
        output = result as? [String: Any]
        exp.fulfill()
      },
      rejecter: { code, message, err in
        failure = err ?? NSError(
          domain: "FilmRecipeTests",
          code: 1,
          userInfo: [NSLocalizedDescriptionKey: "\(code ?? "error"): \(message ?? "unknown")"]
        )
        exp.fulfill()
      }
    )

    wait(for: [exp], timeout: 30.0)
    if let failure {
      throw failure
    }
    return try XCTUnwrap(output)
  }

  private func renderAndAnalyze(params: NSDictionary) throws -> ImageStats {
    let result = try runApplyRecipe(imageURL: testImageURL, params: params)
    let uriStr = try XCTUnwrap(result["uri"] as? String)
    let outURL = try XCTUnwrap(URL(string: uriStr))
    defer { try? FileManager.default.removeItem(at: outURL) }
    return try analyzeImage(at: outURL)
  }

  private func createSyntheticTestImage(at url: URL, width: Int, height: Int) throws {
    var rgba = [UInt8](repeating: 255, count: width * height * 4)
    for y in 0..<height {
      let fy = Double(y) / Double(height - 1)
      for x in 0..<width {
        let fx = Double(x) / Double(width - 1)
        let r = UInt8(max(0, min(255, Int(140.0 + 70.0 * fx + 25.0 * (1.0 - fy)))))
        let g = UInt8(max(0, min(255, Int(145.0 + 60.0 * (1.0 - fx) + 30.0 * fy))))
        let b = UInt8(max(0, min(255, Int(155.0 + 65.0 * fy + 25.0 * (1.0 - fx)))))
        let idx = (y * width + x) * 4
        rgba[idx] = r
        rgba[idx + 1] = g
        rgba[idx + 2] = b
        rgba[idx + 3] = 255
      }
    }

    let colorSpace = CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB()
    let data = Data(rgba)
    guard let provider = CGDataProvider(data: data as CFData),
          let baseCgImage = CGImage(
            width: width,
            height: height,
            bitsPerComponent: 8,
            bitsPerPixel: 32,
            bytesPerRow: width * 4,
            space: colorSpace,
            bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue),
            provider: provider,
            decode: nil,
            shouldInterpolate: false,
            intent: .defaultIntent
          ) else {
      throw NSError(domain: "FilmRecipeTests", code: 2, userInfo: [NSLocalizedDescriptionKey: "Failed to build CGImage"])
    }

    let w = CGFloat(width)
    let h = CGFloat(height)
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1.0
    format.opaque = true
    let renderer = UIGraphicsImageRenderer(size: CGSize(width: w, height: h), format: format)
    let uiImage = renderer.image { ctx in
      let cg = ctx.cgContext
      UIImage(cgImage: baseCgImage).draw(in: CGRect(x: 0, y: 0, width: w, height: h))

      // Center neutral patch (~135 luma)
      cg.setFillColor(UIColor(red: 135/255.0, green: 135/255.0, blue: 135/255.0, alpha: 1).cgColor)
      cg.fill(CGRect(x: w * 0.36, y: h * 0.36, width: w * 0.28, height: h * 0.28))

      // Warm skin-tone block
      cg.setFillColor(UIColor(red: 218/255.0, green: 165/255.0, blue: 132/255.0, alpha: 1).cgColor)
      cg.fill(CGRect(x: w * 0.18, y: h * 0.36, width: w * 0.16, height: h * 0.24))

      // Blue sky block
      cg.setFillColor(UIColor(red: 64/255.0, green: 138/255.0, blue: 224/255.0, alpha: 1).cgColor)
      cg.fill(CGRect(x: w * 0.66, y: h * 0.36, width: w * 0.16, height: h * 0.24))

      // Dark shadow band
      cg.setFillColor(UIColor(red: 20/255.0, green: 22/255.0, blue: 26/255.0, alpha: 1).cgColor)
      cg.fill(CGRect(x: w * 0.20, y: h * 0.68, width: w * 0.30, height: h * 0.14))

      // Bright highlight band
      cg.setFillColor(UIColor(red: 242/255.0, green: 240/255.0, blue: 236/255.0, alpha: 1).cgColor)
      cg.fill(CGRect(x: w * 0.20, y: h * 0.18, width: w * 0.30, height: h * 0.12))

      // High-frequency checkerboard
      let cell = max(4, width / 40)
      let startX = Int(w * 0.52)
      let endX = Int(w * 0.80)
      let startY = Int(h * 0.68)
      let endY = Int(h * 0.82)
      for cy in stride(from: startY, to: endY, by: cell) {
        for cx in stride(from: startX, to: endX, by: cell) {
          let even = (((cx - startX) / cell) + ((cy - startY) / cell)) % 2 == 0
          let v: CGFloat = even ? 225.0 / 255.0 : 45.0 / 255.0
          cg.setFillColor(UIColor(red: v, green: v, blue: v, alpha: 1).cgColor)
          cg.fill(CGRect(x: cx, y: cy, width: cell, height: cell))
        }
      }
    }

    guard let jpegData = uiImage.jpegData(compressionQuality: 0.95) else {
      throw NSError(domain: "FilmRecipeTests", code: 3, userInfo: [NSLocalizedDescriptionKey: "Failed to encode synthetic JPEG"])
    }
    try jpegData.write(to: url, options: .atomic)
  }

  private func analyzeImage(at url: URL) throws -> ImageStats {
    let data = try Data(contentsOf: url)
    let image = try XCTUnwrap(UIImage(data: data), "Failed to decode output image at \(url.path)")
    let cgImage = try XCTUnwrap(image.cgImage)
    let w = cgImage.width
    let h = cgImage.height

    var pixels = [UInt8](repeating: 0, count: w * h * 4)
    let colorSpace = CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB()
    guard let ctx = CGContext(
      data: &pixels,
      width: w,
      height: h,
      bitsPerComponent: 8,
      bytesPerRow: w * 4,
      space: colorSpace,
      bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    ) else {
      throw NSError(domain: "FilmRecipeTests", code: 4, userInfo: [NSLocalizedDescriptionKey: "Failed to create CGContext"])
    }
    ctx.draw(cgImage, in: CGRect(x: 0, y: 0, width: w, height: h))

    var minLuma = 255.0
    var maxLuma = 0.0
    var sum = 0.0
    var sumSq = 0.0

    let cxMin = Int(Double(w) * 0.40)
    let cxMax = Int(Double(w) * 0.60)
    let cyMin = Int(Double(h) * 0.40)
    let cyMax = Int(Double(h) * 0.60)
    var centerSum = 0.0
    var centerCount = 0

    let cornerW = max(1, Int(Double(w) * 0.10))
    let cornerH = max(1, Int(Double(h) * 0.10))
    var cornerSum = 0.0
    var cornerCount = 0

    for y in 0..<h {
      for x in 0..<w {
        let idx = (y * w + x) * 4
        let r = Double(pixels[idx])
        let g = Double(pixels[idx + 1])
        let b = Double(pixels[idx + 2])
        let luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
        if luma < minLuma { minLuma = luma }
        if luma > maxLuma { maxLuma = luma }
        sum += luma
        sumSq += luma * luma

        if x >= cxMin && x < cxMax && y >= cyMin && y < cyMax {
          centerSum += luma
          centerCount += 1
        }
        let inCorner = (x < cornerW || x >= w - cornerW) && (y < cornerH || y >= h - cornerH)
        if inCorner {
          cornerSum += luma
          cornerCount += 1
        }
      }
    }

    let n = Double(w * h)
    let mean = sum / n
    let variance = max(0.0, sumSq / n - mean * mean)
    return ImageStats(
      width: w,
      height: h,
      minLuma: minLuma,
      maxLuma: maxLuma,
      centerAvgLuma: centerSum / Double(max(1, centerCount)),
      cornerAvgLuma: cornerSum / Double(max(1, cornerCount)),
      stdDev: sqrt(variance)
    )
  }
}

final class LiveCameraGeometryTests: XCTestCase {
  // 390x844 viewfinder over a 3:4 upright buffer: only the middle 61.6% of the width shows.
  private let crop = SIMD2<Float>((390.0 / 844.0) / 0.75, 1)

  func testSensorRectMapsToViewfinder() {
    // Sensor space is landscape: its x runs down the upright screen, its y runs right to left.
    let sensor = CGRect(x: 0.2, y: 0.6, width: 0.1, height: 0.1)
    let back = LiveFilmCameraView.viewfinderRect(fromSensorRect: sensor, crop: crop, isFront: false)
    XCTAssertEqual(back.midX, (0.35 - 0.5) / CGFloat(crop.x) + 0.5, accuracy: 0.0001)
    XCTAssertEqual(back.midY, 0.25, accuracy: 0.0001)
    XCTAssertEqual(back.width, 0.1 / CGFloat(crop.x), accuracy: 0.0001)

    let front = LiveFilmCameraView.viewfinderRect(fromSensorRect: sensor, crop: crop, isFront: true)
    XCTAssertEqual(front.midX, 1 - back.midX, accuracy: 0.0001)
    XCTAssertEqual(front.midY, back.midY, accuracy: 0.0001)
  }

  func testCroppedJPEGMatchesViewfinderAndKeepsOrientation() throws {
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    let raw = UIGraphicsImageRenderer(size: CGSize(width: 400, height: 300), format: format)
      .image { context in
        UIColor.red.setFill()
        context.fill(CGRect(x: 0, y: 0, width: 400, height: 300))
      }
    let data = NSMutableData()
    let destination = try XCTUnwrap(
      CGImageDestinationCreateWithData(data, "public.jpeg" as CFString, 1, nil)
    )
    let orientation = [kCGImagePropertyOrientation: 6] as CFDictionary
    CGImageDestinationAddImage(destination, try XCTUnwrap(raw.cgImage), orientation)
    XCTAssertTrue(CGImageDestinationFinalize(destination))

    let cropped = try XCTUnwrap(LiveFilmCameraView.croppedJPEG(data as Data, crop: crop))
    let size = LiveFilmCameraView.readOrientedPixelDimensions(from: cropped)
    XCTAssertEqual(size.height, 400)
    XCTAssertEqual(Double(size.width) / Double(size.height), 390.0 / 844.0, accuracy: 0.005)
    XCTAssertNil(LiveFilmCameraView.croppedJPEG(data as Data, crop: SIMD2<Float>(1, 1)))
  }
}
