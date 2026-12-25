package co.q7labs.shotcoachai

import android.graphics.Rect
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class ViewfinderGeometryTest {
  private val region = Rect(0, 0, 4000, 3000)
  private val viewAspect = 390f / 844f
  private val cropX = viewAspect / 0.75f

  @Test
  fun backCameraRotatesClockwiseAndUndoesTheCrop() {
    // Sensor center (0.25, 0.65): its x runs down the upright screen, its y runs right to left.
    val rect = ViewfinderGeometry.fromSensor(
      Rect(800, 1800, 1200, 2100), region, 4f / 3f, 90, false, viewAspect
    )
    assertEquals((0.35f - 0.5f) / cropX + 0.5f, rect.centerX(), 0.001f)
    assertEquals(0.25f, rect.centerY(), 0.001f)
    assertEquals(0.1f / cropX, rect.width(), 0.001f)
    assertEquals(0.1f, rect.height(), 0.001f)
  }

  @Test
  fun frontCameraRotates270ThenMirrors() {
    val rect = ViewfinderGeometry.fromSensor(
      Rect(800, 1800, 1200, 2100), region, 4f / 3f, 270, true, viewAspect
    )
    assertEquals((0.35f - 0.5f) / cropX + 0.5f, rect.centerX(), 0.001f)
    assertEquals(0.75f, rect.centerY(), 0.001f)
  }
}
