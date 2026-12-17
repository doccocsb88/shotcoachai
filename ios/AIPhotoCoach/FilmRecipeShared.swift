import Foundation
import simd

struct FilmRecipeParsedParams {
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
  let maxOutputEdge: Double
  let seed: Double

  static let defaultParams = FilmRecipeParsedParams(
    lutId: "studio_neutral",
    wbMode: "auto",
    redShift: 0,
    blueShift: 0,
    dynamicRange: 0.35,
    highlight: 0,
    shadow: 0,
    color: 0,
    colorChrome: 0,
    colorChromeBlue: 0,
    clarity: 0,
    sharpness: 0,
    noiseReduction: 0,
    grainEnabled: false,
    grainSize: 1.0,
    grainStrength: 0,
    exposureBias: 0,
    vignette: 0,
    intensity: 1.0,
    maxOutputEdge: 3840,
    seed: 0.37
  )

  static func from(_ dict: NSDictionary?) -> FilmRecipeParsedParams {
    guard let params = dict else {
      return .defaultParams
    }
    let grainEnabled = (params["grainEnabled"] as? Bool) ?? false
    let rawGrainStrength = numberValue(params["grainStrength"], default: 0)
    return FilmRecipeParsedParams(
      lutId: (params["lutId"] as? String) ?? "studio_neutral",
      wbMode: (params["wbMode"] as? String) ?? "auto",
      redShift: numberValue(params["redShift"], default: 0),
      blueShift: numberValue(params["blueShift"], default: 0),
      dynamicRange: numberValue(params["dynamicRange"], default: 0.35),
      highlight: numberValue(params["highlight"], default: 0),
      shadow: numberValue(params["shadow"], default: 0),
      color: numberValue(params["color"], default: 0),
      colorChrome: numberValue(params["colorChrome"], default: 0),
      colorChromeBlue: numberValue(params["colorChromeBlue"], default: 0),
      clarity: numberValue(params["clarity"], default: 0),
      sharpness: numberValue(params["sharpness"], default: 0),
      noiseReduction: numberValue(params["noiseReduction"], default: 0),
      grainEnabled: grainEnabled,
      grainSize: numberValue(params["grainSize"], default: 1.0),
      grainStrength: grainEnabled ? rawGrainStrength : 0.0,
      exposureBias: max(-2.0, min(2.0, numberValue(params["exposureBias"], default: 0))),
      vignette: max(0.0, min(1.0, numberValue(params["vignette"], default: 0))),
      intensity: numberValue(params["intensity"], default: 1.0),
      maxOutputEdge: max(512, numberValue(params["maxOutputEdge"], default: 3840)),
      seed: numberValue(params["seed"], default: 0.37)
    )
  }

  private static func numberValue(_ value: Any?, default fallback: Double) -> Double {
    if let num = value as? NSNumber {
      return num.doubleValue
    }
    return fallback
  }
}

enum FilmWhiteBalance {
  static func computeGains(
    wbMode: String,
    redShift: Double,
    blueShift: Double
  ) -> SIMD3<Float> {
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
    return SIMD3<Float>(
      Float(rawR * invLum),
      Float(rawG * invLum),
      Float(rawB * invLum)
    )
  }
}

enum FilmAssetsLoader {
  static let lutGridSize = 33
  static let lutWidth = 33 * 33
  static let lutHeight = 33
  static let grainSize = 512

  private static let fileSeqLock = NSLock()
  private static var fileSeq: UInt64 = 0

  static func loadLutData(lutId: String) throws -> Data {
    let safeId = lutId.replacingOccurrences(of: "/", with: "")
    guard let url =
      Bundle.main.url(forResource: safeId, withExtension: "lut3d", subdirectory: "FilmAssets") ??
      Bundle.main.url(forResource: safeId, withExtension: "lut3d")
    else {
      throw NSError(
        domain: "FilmAssetsLoader",
        code: 105,
        userInfo: [NSLocalizedDescriptionKey: "Missing 3D LUT asset: \(safeId).lut3d"]
      )
    }

    let data = try Data(contentsOf: url)
    let expectedBytes = lutGridSize * lutGridSize * lutGridSize * 4
    guard data.count == expectedBytes else {
      throw NSError(
        domain: "FilmAssetsLoader",
        code: 106,
        userInfo: [NSLocalizedDescriptionKey: "Invalid LUT byte size for \(safeId): \(data.count)"]
      )
    }
    return data
  }

  static func loadGrainData() throws -> Data {
    guard let url =
      Bundle.main.url(forResource: "film_grain_512", withExtension: "raw", subdirectory: "FilmAssets") ??
      Bundle.main.url(forResource: "film_grain_512", withExtension: "raw")
    else {
      throw NSError(
        domain: "FilmAssetsLoader",
        code: 107,
        userInfo: [NSLocalizedDescriptionKey: "Missing film_grain_512.raw asset"]
      )
    }

    let rawData = try Data(contentsOf: url)
    let pixelCount = grainSize * grainSize
    guard rawData.count == pixelCount else {
      throw NSError(
        domain: "FilmAssetsLoader",
        code: 108,
        userInfo: [NSLocalizedDescriptionKey: "Invalid grain byte size: \(rawData.count)"]
      )
    }
    return rawData
  }

  static func makeUniqueOutputFileURL(prefix: String) throws -> URL {
    let docsDir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    let imageDir = docsDir.appendingPathComponent("shotcoach-images", isDirectory: true)
    if !FileManager.default.fileExists(atPath: imageDir.path) {
      try FileManager.default.createDirectory(at: imageDir, withIntermediateDirectories: true)
    }
    let timestampMs = Int64(Date().timeIntervalSince1970 * 1000.0)
    fileSeqLock.lock()
    fileSeq &+= 1
    let seq = fileSeq
    fileSeqLock.unlock()
    let shortUuid = UUID().uuidString.prefix(8).lowercased()
    return imageDir.appendingPathComponent("\(prefix)-\(timestampMs)-\(seq)-\(shortUuid).jpg")
  }
}
