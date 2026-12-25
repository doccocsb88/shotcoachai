package co.q7labs.shotcoachai

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.net.Uri
import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.EGLContext
import android.opengl.EGLDisplay
import android.opengl.EGLSurface
import android.opengl.GLES30
import android.util.Log
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.math.sqrt
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class FilmRecipeInstrumentedTest {
  companion object {
    private const val TAG = "FilmRecipeTest"
    private const val EGL_OPENGL_ES3_BIT_KHR = 0x0040
  }

  private val instrumentation = InstrumentationRegistry.getInstrumentation()
  private val targetContext = instrumentation.targetContext
  private val testContext = instrumentation.context

  private lateinit var renderer: FilmRecipeGlRenderer
  private lateinit var testImageFile: File
  private lateinit var testImageUri: String
  private lateinit var highResImageFile: File
  private lateinit var highResImageUri: String

  private data class RecipeFixture(
    val id: String,
    val title: String,
    val filmSimulation: String,
    val params: FilmRecipeRenderParams
  )

  private data class BitmapStats(
    val width: Int,
    val height: Int,
    val minLuma: Double,
    val maxLuma: Double,
    val centerAvgLuma: Double,
    val cornerAvgLuma: Double,
    val stdDev: Double
  )

  @Before
  fun setUp() {
    renderer = FilmRecipeGlRenderer(targetContext.applicationContext)
    testImageFile = createSyntheticTestImage(targetContext.cacheDir, "recipe_test_640x480.jpg", 640, 480)
    testImageUri = "file://${testImageFile.absolutePath}"
    highResImageFile = createSyntheticTestImage(targetContext.cacheDir, "recipe_test_1600x1200.jpg", 1600, 1200)
    highResImageUri = "file://${highResImageFile.absolutePath}"
  }

  @After
  fun tearDown() {
    if (::testImageFile.isInitialized && testImageFile.exists()) {
      testImageFile.delete()
    }
    if (::highResImageFile.isInitialized && highResImageFile.exists()) {
      highResImageFile.delete()
    }
  }

  @Test
  fun testGlEngineIsAvailable() {
    assertTrue("FilmRecipeGlRenderer should be available on GLES 3.0", renderer.isAvailable())
  }

  @Test
  fun testLiveCameraShaderCompilesAndLinks() {
    var display: EGLDisplay = EGL14.EGL_NO_DISPLAY
    var context: EGLContext = EGL14.EGL_NO_CONTEXT
    var surface: EGLSurface = EGL14.EGL_NO_SURFACE
    var vs = 0
    var fs = 0
    var program = 0

    try {
      display = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
      assertNotEquals("eglGetDisplay failed", EGL14.EGL_NO_DISPLAY, display)

      val version = IntArray(2)
      assertTrue("eglInitialize failed", EGL14.eglInitialize(display, version, 0, version, 1))

      val configAttribs = intArrayOf(
        EGL14.EGL_RENDERABLE_TYPE, EGL_OPENGL_ES3_BIT_KHR,
        EGL14.EGL_SURFACE_TYPE, EGL14.EGL_PBUFFER_BIT,
        EGL14.EGL_RED_SIZE, 8,
        EGL14.EGL_GREEN_SIZE, 8,
        EGL14.EGL_BLUE_SIZE, 8,
        EGL14.EGL_ALPHA_SIZE, 8,
        EGL14.EGL_NONE
      )
      val configs = arrayOfNulls<EGLConfig>(1)
      val numConfigs = IntArray(1)
      assertTrue(
        "eglChooseConfig for ES 3.0 failed",
        EGL14.eglChooseConfig(display, configAttribs, 0, configs, 0, 1, numConfigs, 0) && numConfigs[0] > 0
      )
      val config = configs[0]!!

      val ctxAttribs = intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 3, EGL14.EGL_NONE)
      context = EGL14.eglCreateContext(display, config, EGL14.EGL_NO_CONTEXT, ctxAttribs, 0)
      assertNotEquals("eglCreateContext failed", EGL14.EGL_NO_CONTEXT, context)

      val surfAttribs = intArrayOf(EGL14.EGL_WIDTH, 1, EGL14.EGL_HEIGHT, 1, EGL14.EGL_NONE)
      surface = EGL14.eglCreatePbufferSurface(display, config, surfAttribs, 0)
      assertNotEquals("eglCreatePbufferSurface failed", EGL14.EGL_NO_SURFACE, surface)
      assertTrue("eglMakeCurrent failed", EGL14.eglMakeCurrent(display, surface, surface, context))

      vs = compileShader(GLES30.GL_VERTEX_SHADER, LiveFilmGlSurfaceView.VERTEX_SHADER)
      fs = compileShader(GLES30.GL_FRAGMENT_SHADER, LiveFilmGlSurfaceView.FRAGMENT_SHADER)
      program = GLES30.glCreateProgram()
      GLES30.glAttachShader(program, vs)
      GLES30.glAttachShader(program, fs)
      GLES30.glLinkProgram(program)

      val linkStatus = IntArray(1)
      GLES30.glGetProgramiv(program, GLES30.GL_LINK_STATUS, linkStatus, 0)
      val linkLog = GLES30.glGetProgramInfoLog(program)
      assertEquals("LiveFilmGlSurfaceView program link failed: $linkLog", GLES30.GL_TRUE, linkStatus[0])

      val expectedUniforms = listOf(
        "uTexMatrix",
        "uCropScale",
        "uMirrorX",
        "uFallbackRotDeg",
        "uCameraTex",
        "uLut3D",
        "uGrainTex",
        "uWbAndDr",
        "uToneAndColor",
        "uChromeParams",
        "uGrainParams",
        "uViewportParams"
      )
      for (uniform in expectedUniforms) {
        val loc = GLES30.glGetUniformLocation(program, uniform)
        assertNotEquals("Missing uniform $uniform in live camera shader", -1, loc)
      }
      Log.i(TAG, "LiveFilmGlSurfaceView GLES 3.0 shader compiled & linked with all ${expectedUniforms.size} uniforms")
    } finally {
      if (program != 0) GLES30.glDeleteProgram(program)
      if (vs != 0) GLES30.glDeleteShader(vs)
      if (fs != 0) GLES30.glDeleteShader(fs)
      if (display != EGL14.EGL_NO_DISPLAY) {
        EGL14.eglMakeCurrent(display, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT)
        if (surface != EGL14.EGL_NO_SURFACE) EGL14.eglDestroySurface(display, surface)
        if (context != EGL14.EGL_NO_CONTEXT) EGL14.eglDestroyContext(display, context)
        EGL14.eglTerminate(display)
      }
    }
  }

  @Test
  fun testAllBundledFilmAssetsAreValid() {
    val filmFiles = targetContext.assets.list("film")?.toList().orEmpty()
    assertTrue("No assets found under assets/film", filmFiles.isNotEmpty())

    val grainBytes = FilmAssetStore.loadGrainBytes(targetContext)
    assertEquals(512 * 512, grainBytes.size)

    val lutFiles = filmFiles.filter { it.endsWith(".lut3d") }
    assertTrue("Expected at least 39 .lut3d files, found ${lutFiles.size}", lutFiles.size >= 39)

    val availableLutIds = HashSet<String>()
    for (fileName in lutFiles) {
      val lutId = fileName.removeSuffix(".lut3d")
      val bytes = FilmAssetStore.loadLutBytes(targetContext, lutId)
      assertEquals("Unexpected byte size for $lutId", 33 * 33 * 33 * 4, bytes.size)
      availableLutIds.add(lutId)
    }

    val fixtures = loadRecipeFixtures()
    assertEquals("Expected 73 recipe fixtures", 73, fixtures.size)
    for (fixture in fixtures) {
      assertTrue(
        "Recipe ${fixture.id} references missing LUT ${fixture.params.lutId}",
        availableLutIds.contains(fixture.params.lutId)
      )
    }
    Log.i(TAG, "Validated ${lutFiles.size} LUTs + grain asset across ${fixtures.size} recipes")
  }

  @Test
  fun testAllRecipesRenderWithoutCrash() {
    val fixtures = loadRecipeFixtures()
    assertEquals(73, fixtures.size)

    fixtures.forEachIndexed { idx, fixture ->
      val result = renderer.applyRecipe(testImageUri, fixture.params)
      val outFile = uriToFile(result.uri)
      try {
        assertTrue("Output missing for ${fixture.id}", outFile.exists())
        assertEquals("Width mismatch for ${fixture.id}", 640, result.width)
        assertEquals("Height mismatch for ${fixture.id}", 480, result.height)

        val stats = analyzeBitmap(outFile)
        assertEquals(640, stats.width)
        assertEquals(480, stats.height)
        assertTrue("Flat/blank output for ${fixture.id}: stdDev=${stats.stdDev}", stats.stdDev > 5.0)
        assertTrue(
          "Low dynamic range output for ${fixture.id}: min=${stats.minLuma}, max=${stats.maxLuma}",
          stats.maxLuma > stats.minLuma + 20.0
        )

        Log.i(
          TAG,
          "[${idx + 1}/${fixtures.size}] PASS ${fixture.id} lut=${fixture.params.lutId} ${result.elapsedMs}ms"
        )
      } finally {
        outFile.delete()
      }
    }

    // Also verify async entrypoint via applyRecipeAsync
    val first = fixtures.first()
    val latch = CountDownLatch(1)
    var asyncResult: FilmRecipeRenderResult? = null
    var asyncError: Throwable? = null
    renderer.applyRecipeAsync(
      imageUri = testImageUri,
      params = first.params,
      onSuccess = {
        asyncResult = it
        latch.countDown()
      },
      onError = {
        asyncError = it
        latch.countDown()
      }
    )
    assertTrue("applyRecipeAsync timed out", latch.await(10, TimeUnit.SECONDS))
    if (asyncError != null) {
      fail("applyRecipeAsync failed: ${asyncError?.message}")
    }
    assertNotNull(asyncResult)
    val asyncFile = uriToFile(asyncResult!!.uri)
    try {
      assertTrue(asyncFile.exists())
      assertEquals(640, asyncResult!!.width)
      assertEquals(480, asyncResult!!.height)
    } finally {
      asyncFile.delete()
    }
  }

  @Test
  fun testExposureBiasAndVignettePipeline() {
    val base = FilmRecipeRenderParams.DEFAULT.copy(maxOutputEdge = 640)

    val neutralStats = renderAndAnalyze(base.copy(exposureBias = 0f, vignette = 0f))
    val brightStats = renderAndAnalyze(base.copy(exposureBias = 1.5f, vignette = 0f))
    val darkStats = renderAndAnalyze(base.copy(exposureBias = -1.5f, vignette = 0f))
    val vignettedStats = renderAndAnalyze(base.copy(exposureBias = 0f, vignette = 0.85f))

    Log.i(
      TAG,
      "EV/Vignette centerAvg: neutral=${neutralStats.centerAvgLuma}, bright=${brightStats.centerAvgLuma}, dark=${darkStats.centerAvgLuma}"
    )
    Log.i(
      TAG,
      "EV/Vignette corner/center: neutral=${neutralStats.cornerAvgLuma / neutralStats.centerAvgLuma}, vignetted=${vignettedStats.cornerAvgLuma / vignettedStats.centerAvgLuma}"
    )

    assertTrue(
      "Expected EV +1.5 to brighten center (${brightStats.centerAvgLuma} vs ${neutralStats.centerAvgLuma})",
      brightStats.centerAvgLuma > neutralStats.centerAvgLuma + 15.0
    )
    assertTrue(
      "Expected EV -1.5 to darken center (${darkStats.centerAvgLuma} vs ${neutralStats.centerAvgLuma})",
      darkStats.centerAvgLuma < neutralStats.centerAvgLuma - 15.0
    )

    val neutralRatio = neutralStats.cornerAvgLuma / neutralStats.centerAvgLuma
    val vignettedRatio = vignettedStats.cornerAvgLuma / vignettedStats.centerAvgLuma
    assertTrue(
      "Expected vignette=0.85 to darken corners ($vignettedRatio vs $neutralRatio)",
      vignettedRatio < neutralRatio - 0.10
    )

    val extremeCombos = listOf(
      base.copy(
        lutId = "halation_800",
        exposureBias = -2.0f,
        vignette = 1.0f,
        clarity = -4.0f,
        sharpness = -4.0f,
        grainEnabled = true,
        grainSize = 1.45f,
        grainStrength = 0.85f,
        dynamicRange = 1.0f,
        colorChrome = 1.0f,
        colorChromeBlue = 1.0f
      ),
      base.copy(
        lutId = "bleach_bypass",
        exposureBias = 2.0f,
        vignette = 1.0f,
        clarity = 4.0f,
        sharpness = 4.0f,
        noiseReduction = 4.0f,
        grainEnabled = true,
        grainSize = 0.65f,
        grainStrength = 0.85f,
        highlight = 4.0f,
        shadow = 4.0f,
        color = 4.0f
      ),
      base.copy(intensity = 0.0f, exposureBias = 1.5f, vignette = 1.0f),
      base.copy(intensity = 0.5f, exposureBias = -1.0f, vignette = 0.5f)
    )

    for (combo in extremeCombos) {
      val stats = renderAndAnalyze(combo)
      assertEquals(640, stats.width)
      assertEquals(480, stats.height)
      assertTrue("Extreme combo produced flat output: ${combo.lutId}", stats.stdDev > 3.0)
    }
  }

  @Test
  fun testAllWhiteBalanceModesAndParamDefaults() {
    val wbModes = listOf(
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
    )
    val shifts = listOf(-9f, 0f, 9f)
    for (mode in wbModes) {
      for (rShift in shifts) {
        for (bShift in shifts) {
          val (r, g, b) = FilmWhiteBalance.computeGains(mode, rShift, bShift)
          assertFalse("NaN/Inf R gain for $mode", r.isNaN() || r.isInfinite())
          assertFalse("NaN/Inf G gain for $mode", g.isNaN() || g.isInfinite())
          assertFalse("NaN/Inf B gain for $mode", b.isNaN() || b.isInfinite())
          assertTrue("R gain <= 0 for $mode", r > 0f)
          assertTrue("G gain <= 0 for $mode", g > 0f)
          assertTrue("B gain <= 0 for $mode", b > 0f)
        }
      }
    }

    val parsedNull = FilmAssetStore.parseRecipeParams(null)
    assertEquals(FilmRecipeRenderParams.DEFAULT, parsedNull)
  }

  @Test
  fun testStressRepeatedHighResRenders() {
    val fixtures = loadRecipeFixtures()
    val distinctLutFixtures = fixtures.distinctBy { it.params.lutId }.take(15)
    assertEquals(15, distinctLutFixtures.size)

    distinctLutFixtures.forEachIndexed { idx, fixture ->
      val highResParams = fixture.params.copy(maxOutputEdge = 1600)
      val result = renderer.applyRecipe(highResImageUri, highResParams)
      val outFile = uriToFile(result.uri)
      try {
        assertTrue("Missing high-res output for ${fixture.id}", outFile.exists())
        assertEquals(1600, result.width)
        assertEquals(1200, result.height)
        Log.i(TAG, "[Stress ${idx + 1}/15] PASS ${fixture.id} 1600x1200 ${result.elapsedMs}ms")
      } finally {
        outFile.delete()
      }
    }
  }

  private fun compileShader(type: Int, src: String): Int {
    val shader = GLES30.glCreateShader(type)
    GLES30.glShaderSource(shader, src)
    GLES30.glCompileShader(shader)
    val status = IntArray(1)
    GLES30.glGetShaderiv(shader, GLES30.GL_COMPILE_STATUS, status, 0)
    val log = GLES30.glGetShaderInfoLog(shader)
    assertEquals("Shader compile failed: $log", GLES30.GL_TRUE, status[0])
    return shader
  }

  private fun loadRecipeFixtures(): List<RecipeFixture> {
    val jsonStr = testContext.assets.open("film_recipe_fixtures.json").bufferedReader().use { it.readText() }
    val arr = JSONArray(jsonStr)
    val list = ArrayList<RecipeFixture>(arr.length())
    for (i in 0 until arr.length()) {
      val obj = arr.getJSONObject(i)
      val p = obj.getJSONObject("params")
      list.add(
        RecipeFixture(
          id = obj.getString("id"),
          title = obj.getString("title"),
          filmSimulation = obj.optString("filmSimulation", ""),
          params = parseParamsFromJson(p)
        )
      )
    }
    return list
  }

  private fun parseParamsFromJson(p: JSONObject): FilmRecipeRenderParams {
    val grainEnabled = p.optBoolean("grainEnabled", false)
    return FilmRecipeRenderParams(
      lutId = p.getString("lutId"),
      wbMode = p.getString("wbMode"),
      redShift = p.getDouble("redShift").toFloat(),
      blueShift = p.getDouble("blueShift").toFloat(),
      dynamicRange = p.getDouble("dynamicRange").toFloat(),
      highlight = p.getDouble("highlight").toFloat(),
      shadow = p.getDouble("shadow").toFloat(),
      color = p.getDouble("color").toFloat(),
      colorChrome = p.getDouble("colorChrome").toFloat(),
      colorChromeBlue = p.getDouble("colorChromeBlue").toFloat(),
      clarity = p.getDouble("clarity").toFloat(),
      sharpness = p.getDouble("sharpness").toFloat(),
      noiseReduction = p.getDouble("noiseReduction").toFloat(),
      grainEnabled = grainEnabled,
      grainSize = p.getDouble("grainSize").toFloat(),
      grainStrength = if (grainEnabled) p.getDouble("grainStrength").toFloat() else 0f,
      exposureBias = p.getDouble("exposureBias").toFloat(),
      vignette = p.getDouble("vignette").toFloat(),
      intensity = p.getDouble("intensity").toFloat(),
      maxOutputEdge = p.getInt("maxOutputEdge"),
      seed = p.getDouble("seed").toFloat()
    )
  }

  private fun renderAndAnalyze(params: FilmRecipeRenderParams): BitmapStats {
    val result = renderer.applyRecipe(testImageUri, params)
    val outFile = uriToFile(result.uri)
    return try {
      analyzeBitmap(outFile)
    } finally {
      outFile.delete()
    }
  }

  private fun uriToFile(uriStr: String): File {
    val path = Uri.parse(uriStr).path ?: uriStr.removePrefix("file://")
    return File(path)
  }

  private fun createSyntheticTestImage(dir: File, name: String, width: Int, height: Int): File {
    val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    val pixels = IntArray(width * height)
    for (y in 0 until height) {
      val fy = y.toFloat() / (height - 1).toFloat()
      for (x in 0 until width) {
        val fx = x.toFloat() / (width - 1).toFloat()
        // Base smooth gradient with mid-bright corners so vignette darkening is clearly measurable
        val r = (140 + 70 * fx + 25 * (1f - fy)).toInt().coerceIn(0, 255)
        val g = (145 + 60 * (1f - fx) + 30 * fy).toInt().coerceIn(0, 255)
        val b = (155 + 65 * fy + 25 * (1f - fx)).toInt().coerceIn(0, 255)
        pixels[y * width + x] = Color.rgb(r, g, b)
      }
    }
    bitmap.setPixels(pixels, 0, width, 0, 0, width, height)

    val canvas = Canvas(bitmap)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    val w = width.toFloat()
    val h = height.toFloat()

    // Center neutral patch (~135 luma) for clean EV +/- comparison
    paint.color = Color.rgb(135, 135, 135)
    canvas.drawRect(w * 0.36f, h * 0.36f, w * 0.64f, h * 0.64f, paint)

    // Warm skin-tone block (exercises OKLab skin mask)
    paint.color = Color.rgb(218, 165, 132)
    canvas.drawRect(w * 0.18f, h * 0.36f, w * 0.34f, h * 0.60f, paint)

    // Blue sky block (exercises Color Chrome FX Blue)
    paint.color = Color.rgb(64, 138, 224)
    canvas.drawRect(w * 0.66f, h * 0.36f, w * 0.82f, h * 0.60f, paint)

    // Dark shadow band (mid-inner bottom)
    paint.color = Color.rgb(20, 22, 26)
    canvas.drawRect(w * 0.20f, h * 0.68f, w * 0.50f, h * 0.82f, paint)

    // Bright highlight band (mid-inner top)
    paint.color = Color.rgb(242, 240, 236)
    canvas.drawRect(w * 0.20f, h * 0.18f, w * 0.50f, h * 0.30f, paint)

    // High-frequency checkerboard (exercises sharpness, NR, clarity)
    val cell = (width / 40).coerceAtLeast(4)
    val startX = (width * 0.52f).toInt()
    val endX = (width * 0.80f).toInt()
    val startY = (height * 0.68f).toInt()
    val endY = (height * 0.82f).toInt()
    for (cy in startY until endY step cell) {
      for (cx in startX until endX step cell) {
        val even = (((cx - startX) / cell) + ((cy - startY) / cell)) % 2 == 0
        paint.color = if (even) Color.rgb(225, 225, 225) else Color.rgb(45, 45, 45)
        canvas.drawRect(cx.toFloat(), cy.toFloat(), (cx + cell).toFloat(), (cy + cell).toFloat(), paint)
      }
    }

    val file = File(dir, name)
    FileOutputStream(file).use { fos ->
      assertTrue(bitmap.compress(Bitmap.CompressFormat.JPEG, 95, fos))
    }
    bitmap.recycle()
    return file
  }

  private fun analyzeBitmap(file: File): BitmapStats {
    val bmp = BitmapFactory.decodeFile(file.absolutePath)
      ?: throw AssertionError("Failed to decode output image: ${file.absolutePath}")
    try {
      val w = bmp.width
      val h = bmp.height
      val pixels = IntArray(w * h)
      bmp.getPixels(pixels, 0, w, 0, 0, w, h)

      var minLuma = 255.0
      var maxLuma = 0.0
      var sum = 0.0
      var sumSq = 0.0

      val cxMin = (w * 0.40).toInt()
      val cxMax = (w * 0.60).toInt()
      val cyMin = (h * 0.40).toInt()
      val cyMax = (h * 0.60).toInt()
      var centerSum = 0.0
      var centerCount = 0

      val cornerW = (w * 0.10).toInt().coerceAtLeast(1)
      val cornerH = (h * 0.10).toInt().coerceAtLeast(1)
      var cornerSum = 0.0
      var cornerCount = 0

      for (y in 0 until h) {
        for (x in 0 until w) {
          val p = pixels[y * w + x]
          val r = (p shr 16) and 0xFF
          val g = (p shr 8) and 0xFF
          val b = p and 0xFF
          val luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
          if (luma < minLuma) minLuma = luma
          if (luma > maxLuma) maxLuma = luma
          sum += luma
          sumSq += luma * luma

          if (x in cxMin until cxMax && y in cyMin until cyMax) {
            centerSum += luma
            centerCount++
          }
          val inCorner = (x < cornerW || x >= w - cornerW) && (y < cornerH || y >= h - cornerH)
          if (inCorner) {
            cornerSum += luma
            cornerCount++
          }
        }
      }

      val n = (w * h).toDouble()
      val mean = sum / n
      val variance = (sumSq / n - mean * mean).coerceAtLeast(0.0)
      return BitmapStats(
        width = w,
        height = h,
        minLuma = minLuma,
        maxLuma = maxLuma,
        centerAvgLuma = centerSum / centerCount.coerceAtLeast(1),
        cornerAvgLuma = cornerSum / cornerCount.coerceAtLeast(1),
        stdDev = sqrt(variance)
      )
    } finally {
      bmp.recycle()
    }
  }
}
