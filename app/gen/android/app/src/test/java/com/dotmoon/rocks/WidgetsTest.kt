package com.dotmoon.rocks

import android.app.Application
import android.appwidget.AppWidgetHostView
import android.graphics.Bitmap
import android.graphics.Canvas
import android.util.Base64
import android.view.View
import android.view.View.MeasureSpec.EXACTLY
import android.view.View.MeasureSpec.makeMeasureSpec
import android.view.ViewGroup
import android.widget.ListView
import android.widget.TextView
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Draws every widget the way the home screen does, without a phone. First: node tools/app.mjs widgets (it makes who is in them).
 * Then: ./gradlew :app:testUniversalDebugUnitTest. Pictures land in tools/out/widgets. With PREVIEWS=1 it also makes the ones Android shows in its widget list.
 */
@RunWith(RobolectricTestRunner::class) @GraphicsMode(GraphicsMode.Mode.NATIVE) @Config(sdk = [35], application = Application::class, qualifiers = "w360dp-h802dp-xhdpi")
class WidgetsTest {
  private val root = generateSequence(File("").absoluteFile) { it.parentFile }.first { File(it, "tools/app.mjs").exists() }
  private val dir = File(root, "tools/out/widgets"); private val c get() = RuntimeEnvironment.getApplication(); private val dp get() = c.resources.displayMetrics.density
  private val crew = JSONObject(File(dir, "crew.json").readText())

  private fun tell(vararg acts: Pair<String, String>, only: Int = 99) {
    val all = crew.getJSONArray("all"); val now = System.currentTimeMillis(); val names = JSONArray()
    val list = List(minOf(only, all.length())) { JSONObject(all.getJSONObject(it).toString()) }.mapIndexed { i, o -> acts.getOrNull(i)?.let { (a, d) -> o.put("act", a).put("doing", d); if (a in listOf("work", "look", "need")) o.put("since", now - 47000L * (i + 1)) }; o }
    list.forEach { names.put(it) }; val busy = list.count { it.optLong("since") > 0 }; val need = list.count { it.optString("act") == "need" }
    Crew.tell(c, JSONObject().put("n", if (need > 0) need else busy).put("word", if (need > 0) "needs you" else if (busy > 0) "working" else "All asleep").put("all", names).toString())
  }
  private fun draw(k: Wid, w: Int, h: Int): View {
    val v = k.draw(c, 1, w, h).also { k.words(c, it, w, h) }.apply(c, AppWidgetHostView(c)); val W = (w * dp).toInt(); val H = (h * dp).toInt()
    repeat(2) { v.measure(makeMeasureSpec(W, EXACTLY), makeMeasureSpec(H, EXACTLY)); v.layout(0, 0, W, H); org.robolectric.shadows.ShadowLooper.idleMainLooper() }; return v
  }
  private fun save(v: View, f: File) { val b = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888); v.draw(Canvas(b)); f.outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) } }
  /** Every word and face lies inside the widget. */
  private fun whole(v: View, name: String, x: Int = 0, y: Int = 0, top: View = v) {
    if (v.visibility != View.VISIBLE) return
    if (v is TextView && v.text.isNotEmpty()) assertTrue("$name: '${v.text}' is cut", x >= 0 && y >= 0 && x + v.width <= top.width && y + v.height <= top.height && v.height >= v.lineHeight * .8)
    if (v is ViewGroup && v !is ListView) for (i in 0 until v.childCount) v.getChildAt(i).let { whole(it, name, x + it.left, y + it.top, top) }
  }

  @Test fun all() {
    File(dir, "ab").mkdirs(); crew.getJSONArray("all").let { l -> for (i in 0 until l.length()) l.getJSONObject(i).optString("gear").let { if (it.isNotEmpty()) Crew.wear(c, it, Base64.encodeToString(File(dir, "$it.png").readBytes(), Base64.DEFAULT)) } }
    val kinds = mapOf("ring" to (RingWidget() to listOf(165 to 176, 110 to 120, 340 to 376)), "carousel" to (CarouselWidget() to listOf(340 to 176, 180 to 120, 340 to 376)), "list" to (ListWidget() to listOf(340 to 276, 180 to 176, 340 to 120)), "one" to (OneWidget() to listOf(165 to 176, 73 to 80, 340 to 376)), "row" to (RowWidget() to listOf(340 to 80, 180 to 56, 340 to 120)))
    val states = mapOf<String, () -> Unit>("work" to { tell("work" to "Thinking", "look" to "Reading yr.no", "work" to "Thinking", "new" to "New message") }, "need" to { tell("need" to "Needs you", "look" to "Going to yr.no") }, "rest" to { tell() }, "alone" to { tell("look" to "Looking for something with a very long name indeed", only = 1) })
    for ((s, set) in states) { set(); for ((k, what) in kinds) what.second.forEachIndexed { i, (w, h) -> val v = draw(what.first, w, h); save(v, File(dir, "$k-$i-$s.png")); whole(v, "$k ${w}x$h $s") } }
    if (System.getenv("PREVIEWS") != null) { states["work"]!!(); val to = File(root, "app/gen/android/app/src/main/res/drawable-nodpi").apply { mkdirs() }; for ((k, what) in kinds) what.second[0].let { (w, h) -> save(draw(what.first, w, h), File(to, "preview_$k.png")) } }
  }
}
