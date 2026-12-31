package com.dotmoon.rocks

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.util.Base64
import android.view.View
import android.webkit.JavascriptInterface
import android.widget.RemoteViews
import org.json.JSONObject
import java.io.File
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/**
 * The home screen widgets. The page tells what everybody is doing, this remembers it and draws it.
 * They never show what was said in a chat, only who is busy and with what.
 */
class One(o: JSONObject) {
  val id: String = o.optString("id"); val chat: String = o.optString("chat", id); val name: String = o.optString("name")
  val body = o.optInt("body", -1); val eyes = o.optInt("eyes", 0xff1d1d1d.toInt()); val gear: String = o.optString("gear")
  /** work, look (in Rocky Browser), need (he waits for you), new, rest */
  val act: String = o.optString("act", "rest"); val doing: String = o.optString("doing"); val at: String = o.optString("when"); val since = o.optLong("since")
  val busy get() = act == "work" || act == "look" || act == "need"
}

object Crew {
  var all = listOf<One>(); private set
  var word = ""; private set
  /** How many the word is about: who needs you, or else who works. */
  var count = 0; private set
  /** Whether the page itself said so since the app started. If not, nobody can be working any more. */
  private var told = false; private var read = false
  private val coats = HashMap<String, Bitmap>()
  private fun folder(c: Context) = File(c.noBackupFilesDir, "widgets").apply { mkdirs() }

  @Synchronized fun tell(c: Context, what: String) { told = true; read = true; File(folder(c), "crew.json").writeText(what); take(JSONObject(what)) }
  @Synchronized fun recall(c: Context) {
    if (read) return; read = true
    val o = runCatching { JSONObject(File(folder(c), "crew.json").readText()) }.getOrNull() ?: JSONObject("""{"all":[{"id":"","name":"Pebble"}]}""")
    if (!told) o.optJSONArray("all")?.let { l -> for (i in 0 until l.length()) l.getJSONObject(i).let { q -> if (q.optString("act") !in listOf("new", "rest", "")) { q.put("act", "rest"); q.put("doing", "") } }; o.put("word", ""); o.put("n", 0) }
    take(o)
  }
  /** He was put to sleep in the middle of it: say so, instead of a clock that runs forever. */
  @Synchronized fun lost() { told = false; read = false }
  /** He wrote to you while the app was closed. */
  @Synchronized fun news(c: Context, chat: String) { recall(c); val f = File(folder(c), "crew.json"); val o = runCatching { JSONObject(f.readText()) }.getOrNull() ?: return; o.optJSONArray("all")?.let { l -> for (i in 0 until l.length()) l.getJSONObject(i).let { q -> if (q.optString("chat") == chat && q.optString("act") !in listOf("work", "look", "need")) q.put("act", "new").put("doing", "") } }; f.writeText(o.toString()); take(o) }
  private fun take(o: JSONObject) { val l = o.optJSONArray("all"); all = List(l?.length() ?: 0) { One(l!!.getJSONObject(it)) }; word = o.optString("word"); count = o.optInt("n") }

  fun knows(c: Context, key: String) = key.matches(Regex("\\w+")) && File(folder(c), "$key.png").exists()
  fun wear(c: Context, key: String, png: String) { if (key.matches(Regex("\\w+"))) File(folder(c), "$key.png").writeBytes(Base64.decode(png, Base64.DEFAULT)) }
  @Synchronized fun coat(c: Context, key: String): Bitmap? = if (key.isEmpty()) null else coats[key] ?: BitmapFactory.decodeFile(File(folder(c), "$key.png").path)?.also { if (coats.size > 60) coats.clear(); coats[key] = it }
}

/** What the page may do with them. */
class WidgetDoor(private val home: MainActivity) {
  private val c: Context = home.applicationContext
  @JavascriptInterface fun tell(what: String) { Crew.tell(c, what); Wid.all(c); Awake.check(c) }
  @JavascriptInterface fun knows(key: String) = Crew.knows(c, key)
  @JavascriptInterface fun wear(key: String, png: String) = Crew.wear(c, key, png)
  /** The Rock you tapped on the home screen, once. */
  @JavascriptInterface fun tapped(): String = home.tapped.also { home.tapped = "" }
  /** Android asks where to put it. */
  @JavascriptInterface fun place(kind: String): Boolean {
    val kindOf = Wid.KINDS[kind] ?: return false; val m = AppWidgetManager.getInstance(c)
    return m.isRequestPinAppWidgetSupported && m.requestPinAppWidget(ComponentName(c, kindOf), null, null)
  }
}

abstract class Wid : AppWidgetProvider() {
  /** Everything, and what may change on its own (the words) without his eyes starting over. */
  abstract fun draw(c: Context, id: Int, w: Int, h: Int): RemoteViews
  open fun words(c: Context, v: RemoteViews, w: Int, h: Int) {}
  open fun seen(): List<One> = Crew.all

  override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) { Crew.recall(c); ids.forEach { put(c, m, it, true) } }
  override fun onAppWidgetOptionsChanged(c: Context, m: AppWidgetManager, id: Int, o: Bundle) { Crew.recall(c); put(c, m, id, true) }
  override fun onDeleted(c: Context, ids: IntArray) { ids.forEach { drawn.remove(it) } }

  fun put(c: Context, m: AppWidgetManager, id: Int, fresh: Boolean) {
    val o = m.getAppWidgetOptions(id); var w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH); var h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT)
    if (w <= 0 || h <= 0) m.getAppWidgetInfo(id)?.let { val dp = c.resources.displayMetrics.density; w = (it.minWidth / dp).toInt(); h = (it.minHeight / dp).toInt() }
    val looks = "$w,$h," + Crew.word.isEmpty() + seen().joinToString { "${it.id}/${it.chat}/${it.name}/${it.body}/${it.gear}/${it.act}/${it.since}/${it.at}" }
    runCatching {
      if (!fresh && drawn[id] == looks) m.partiallyUpdateAppWidget(id, RemoteViews(c.packageName, layout).also { words(c, it, w, h) })
      else { m.updateAppWidget(id, draw(c, id, w, h).also { words(c, it, w, h) }); drawn[id] = looks }
    }.onFailure { android.util.Log.w("Rocks", "widget", it) }
  }
  abstract val layout: Int

  companion object {
    val KINDS = mapOf("ring" to RingWidget::class.java, "carousel" to CarouselWidget::class.java, "list" to ListWidget::class.java, "one" to OneWidget::class.java, "row" to RowWidget::class.java)
    private val drawn = java.util.concurrent.ConcurrentHashMap<Int, String>()
    @Synchronized fun all(c: Context) { val m = AppWidgetManager.getInstance(c) ?: return; KINDS.values.forEach { k -> val ids = m.getAppWidgetIds(ComponentName(c, k)); if (ids.isNotEmpty()) k.getDeclaredConstructor().newInstance().let { w -> ids.forEach { w.put(c, m, it, false) } } } }

    fun px(c: Context, dp: Float) = (dp * c.resources.displayMetrics.density).toInt()
    /** His face, whatever he is doing. */
    fun face(c: Context, r: One, plain: Boolean = false): RemoteViews {
      val light = r.eyes != 0xff1d1d1d.toInt(); val moves = r.busy && !(light && Build.VERSION.SDK_INT < 31)      // older phones can't colour what moves
      val v = RemoteViews(c.packageName, if (r.busy && !moves) R.layout.rock_awake else when (r.act) { "work" -> R.layout.rock_work; "look" -> R.layout.rock_look; "need" -> R.layout.rock_need; "new" -> if (plain) R.layout.rock_awake else R.layout.rock_new; else -> R.layout.rock_rest })
      v.setInt(R.id.ball, "setColorFilter", r.body)
      if (light) if (moves) { if (Build.VERSION.SDK_INT >= 31) v.setColorStateList(R.id.eyes, "setIndeterminateTintList", ColorStateList.valueOf(r.eyes)) } else v.setInt(R.id.eyes, "setColorFilter", r.eyes)
      Crew.coat(c, r.gear)?.let { v.setImageViewBitmap(R.id.gear, it) }
      return v
    }
    private fun to(c: Context, chat: String) = Intent(c, MainActivity::class.java).setAction(OPEN).setData(Uri.parse("rock:$chat")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    fun open(c: Context, chat: String): PendingIntent = PendingIntent.getActivity(c, 0, to(c, chat), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    /** For rows in a list: they all share this one, and each fills in who he is. */
    fun openAny(c: Context): PendingIntent = PendingIntent.getActivity(c, 1, Intent(c, MainActivity::class.java).setAction(OPEN), PendingIntent.FLAG_UPDATE_CURRENT or if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
    fun fill(chat: String): Intent = Intent().setData(Uri.parse("rock:$chat"))
    /** How long he has been at it. The phone counts by itself. */
    fun clock(v: RemoteViews, id: Int, r: One, show: Boolean = true) {
      val on = show && r.busy && r.since > 0; v.setViewVisibility(id, if (on) View.VISIBLE else View.GONE)
      v.setChronometer(id, SystemClock.elapsedRealtime() - (System.currentTimeMillis() - r.since).coerceAtLeast(0), null, on)
    }
    fun line(v: RemoteViews, id: Int, t: String, show: Boolean = true) { v.setTextViewText(id, t); v.setViewVisibility(id, if (show && t.isNotEmpty()) View.VISIBLE else View.GONE) }
    /** What needs you stands out. */
    fun tone(r: One) = (if (r.act == "need") 0xffffb02e else 0xff9b9ba6).toInt()
    const val OPEN = "com.dotmoon.rocks.OPEN"; const val TURN = "com.dotmoon.rocks.TURN"
  }
}

/** Everyone sits on a ring, and how many work is in the middle. */
class RingWidget : Wid() {
  override val layout = R.layout.widget_ring
  override fun draw(c: Context, id: Int, w: Int, h: Int): RemoteViews {
    val v = RemoteViews(c.packageName, layout); val busy = Crew.all.count { it.busy }; val side = min(w, h).toFloat()
    val room = Crew.all.take(if (side < 130) 6 else if (side < 200) 8 else 12); val n = room.size.coerceAtLeast(1)
    // as big as fits: next to each other on the ring, and never over the number in the middle
    var ball = side * (if (n < 5) .25f else .21f); var r: Float
    while (true) { r = side / 2 - ball * .74f - 5; if (n < 3 || 2 * r * sin(PI / n) >= ball * 1.32 || ball < 14) break; ball -= 1 }
    val pad = { x: Float, y: Float, half: Float -> intArrayOf(px(c, w / 2f + x - half), px(c, h / 2f + y - half), px(c, w / 2f - x - half), px(c, h / 2f - y - half)) }
    pad(0f, 0f, r * 100 / 97).let { v.setViewPadding(R.id.hoop, it[0], it[1], it[2], it[3]) }
    v.setViewVisibility(R.id.run, if (busy > 0) View.VISIBLE else View.GONE)
    v.setTextViewTextSize(R.id.count, android.util.TypedValue.COMPLEX_UNIT_DIP, if (busy > 0) (side * .19f).coerceIn(20f, 60f) else (side * .12f).coerceIn(14f, 38f)); v.setTextViewTextSize(R.id.say, android.util.TypedValue.COMPLEX_UNIT_DIP, (side * .07f).coerceIn(9f, 17f))
    v.removeAllViews(R.id.seats)
    room.forEachIndexed { i, q ->
      val a = 2 * PI * i / n - PI / 2; val seat = RemoteViews(c.packageName, R.layout.widget_seat)
      pad((r * cos(a)).toFloat(), (r * sin(a)).toFloat(), ball * .8f).let { seat.setViewPadding(R.id.seat, it[0], it[1], it[2], it[3]) }
      seat.addView(R.id.seat, face(c, q).apply { setOnClickPendingIntent(R.id.rock, open(c, q.chat)); setContentDescription(R.id.rock, listOf(q.name, q.doing).filter { it.isNotEmpty() }.joinToString(", ")) }); v.addView(R.id.seats, seat)
    }
    v.setOnClickPendingIntent(android.R.id.background, open(c, ""))
    return v
  }
  override fun words(c: Context, v: RemoteViews, w: Int, h: Int) { line(v, R.id.count, if (Crew.count > 0) "${Crew.count}" else "Shh."); line(v, R.id.say, Crew.word.ifEmpty { c.getString(R.string.widget_nobody) }) }
}

/** One at a time, his neighbours beside him. Only the ones who work, or everyone when nobody does. */
class CarouselWidget : Wid() {
  override val layout = R.layout.widget_carousel
  override fun seen() = Crew.all.filter { it.busy }.ifEmpty { Crew.all }.take(8)
  override fun draw(c: Context, id: Int, w: Int, h: Int): RemoteViews {
    val v = RemoteViews(c.packageName, layout); val l = seen(); val n = l.size
    v.removeAllViews(R.id.pages); v.setInt(R.id.pages, "setFlipInterval", if (n > 1) 4500 else 86_400_000)      // alone he just stays
    l.forEachIndexed { i, q ->
      val p = RemoteViews(c.packageName, PAGE[i]); p.addView(SEAT[i], face(c, q)); p.setOnClickPendingIntent(MID[i], open(c, q.chat)); p.setTextViewText(NAME[i], q.name); clock(p, TIME[i], q)
      p.setTextViewTextSize(NAME[i], android.util.TypedValue.COMPLEX_UNIT_DIP, if (h > 230) 20f else 17f)
      for ((slot, to) in listOf(BEFORE[i] to (i + n - 1) % n, AFTER[i] to (i + 1) % n)) if (n > 2 && w >= 230 || n == 2 && w >= 230 && (to > i) == (slot == AFTER[i])) { p.addView(slot, face(c, l[to], true)); p.setOnClickPendingIntent(slot, turn(c, id, to)); p.setContentDescription(slot, l[to].name) } else if (w < 230) p.setViewVisibility(slot, View.GONE)
      v.addView(R.id.pages, p)
    }
    v.setDisplayedChild(R.id.pages, 0); return v
  }
  override fun words(c: Context, v: RemoteViews, w: Int, h: Int) = seen().forEachIndexed { i, q -> line(v, DOING[i], q.doing); v.setTextColor(DOING[i], tone(q)) }
  private fun turn(c: Context, id: Int, to: Int) = PendingIntent.getBroadcast(c, id * 8 + to, Intent(c, CarouselWidget::class.java).setAction(TURN).putExtra("id", id).putExtra("to", to), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
  override fun onReceive(c: Context, i: Intent) {
    if (i.action != TURN) return super.onReceive(c, i)
    AppWidgetManager.getInstance(c).partiallyUpdateAppWidget(i.getIntExtra("id", 0), RemoteViews(c.packageName, layout).apply { setDisplayedChild(R.id.pages, i.getIntExtra("to", 0)) })
  }
  companion object {
    val PAGE = intArrayOf(R.layout.page_0, R.layout.page_1, R.layout.page_2, R.layout.page_3, R.layout.page_4, R.layout.page_5, R.layout.page_6, R.layout.page_7)
    val MID = intArrayOf(R.id.page_0, R.id.page_1, R.id.page_2, R.id.page_3, R.id.page_4, R.id.page_5, R.id.page_6, R.id.page_7)
    val SEAT = intArrayOf(R.id.seat_0, R.id.seat_1, R.id.seat_2, R.id.seat_3, R.id.seat_4, R.id.seat_5, R.id.seat_6, R.id.seat_7)
    val NAME = intArrayOf(R.id.name_0, R.id.name_1, R.id.name_2, R.id.name_3, R.id.name_4, R.id.name_5, R.id.name_6, R.id.name_7)
    val TIME = intArrayOf(R.id.time_0, R.id.time_1, R.id.time_2, R.id.time_3, R.id.time_4, R.id.time_5, R.id.time_6, R.id.time_7)
    val DOING = intArrayOf(R.id.doing_0, R.id.doing_1, R.id.doing_2, R.id.doing_3, R.id.doing_4, R.id.doing_5, R.id.doing_6, R.id.doing_7)
    val BEFORE = intArrayOf(R.id.before_0, R.id.before_1, R.id.before_2, R.id.before_3, R.id.before_4, R.id.before_5, R.id.before_6, R.id.before_7)
    val AFTER = intArrayOf(R.id.after_0, R.id.after_1, R.id.after_2, R.id.after_3, R.id.after_4, R.id.after_5, R.id.after_6, R.id.after_7)
  }
}

/** Everyone, one under the other. Scrolls on Android 12 and up, before that it shows as many as fit. */
class ListWidget : Wid() {
  override val layout = R.layout.widget_list
  override fun draw(c: Context, id: Int, w: Int, h: Int): RemoteViews {
    val v = RemoteViews(c.packageName, layout); val scrolls = Build.VERSION.SDK_INT >= 31
    v.setViewVisibility(R.id.list, if (scrolls) View.VISIBLE else View.GONE); v.removeAllViews(R.id.rows)
    v.setViewPadding(R.id.list, 0, px(c, if (h < 150) 8f else 0f), 0, 0)
    if (scrolls) v.setPendingIntentTemplate(R.id.list, openAny(c)) else Crew.all.take(((h - 48) / 60).coerceAtLeast(1)).forEach { v.addView(R.id.rows, row(c, it, w).apply { setOnClickPendingIntent(R.id.tap, open(c, it.chat)) }) }
    v.setOnClickPendingIntent(android.R.id.background, open(c, "")); return v
  }
  private fun row(c: Context, q: One, w: Int) = RemoteViews(c.packageName, R.layout.row).apply {
    removeAllViews(R.id.face); addView(R.id.face, face(c, q)); setTextViewText(R.id.name, q.name); setTextColor(R.id.name, if (q.act == "rest") 0xffd2d2d8.toInt() else -1); line(this, R.id.doing, q.doing); setTextColor(R.id.doing, tone(q)); clock(this, R.id.time, q, w >= 230); line(this, R.id.`when`, q.at, !q.busy && w >= 230)
  }
  override fun words(c: Context, v: RemoteViews, w: Int, h: Int) {
    line(v, R.id.say, if (Crew.count > 0) "${Crew.count} ${Crew.word}" else Crew.word.ifEmpty { c.getString(R.string.widget_nobody) }, h >= 150)
    // it always ends on a whole row
    val room = h - if (h < 150) 16 else 50; val tall = room.toFloat() / (room / 50).coerceAtLeast(1)
    if (Build.VERSION.SDK_INT >= 31) v.setRemoteAdapter(R.id.list, RemoteViews.RemoteCollectionItems.Builder().setHasStableIds(true).setViewTypeCount(1).apply { Crew.all.take(40).forEach { q -> addItem(q.id.hashCode().toLong(), row(c, q, w).apply { setViewLayoutHeight(R.id.tap, tall, android.util.TypedValue.COMPLEX_UNIT_DIP); setOnClickFillInIntent(R.id.tap, fill(q.chat)) }) } }.build())
  }
}

/** Only him: whoever needs you, or has been at it the longest. */
class OneWidget : Wid() {
  override val layout = R.layout.widget_one
  override fun seen() = Crew.all.take(1)
  override fun draw(c: Context, id: Int, w: Int, h: Int): RemoteViews {
    val v = RemoteViews(c.packageName, layout); v.removeAllViews(R.id.seats); val low = if (h < 100) 6f else 14f
    v.setViewPadding(android.R.id.background, px(c, 8f), px(c, 6f), px(c, 8f), px(c, low))
    seen().firstOrNull()?.let { q -> v.addView(R.id.seats, face(c, q)); line(v, R.id.name, q.name, h >= 130 && w >= 100); clock(v, R.id.time, q, h >= 70); v.setOnClickPendingIntent(android.R.id.background, open(c, q.chat)); v.setContentDescription(R.id.seats, q.name) }
    return v
  }
  override fun words(c: Context, v: RemoteViews, w: Int, h: Int) { seen().firstOrNull()?.let { line(v, R.id.doing, it.doing, h >= 130 && w >= 100); v.setTextColor(R.id.doing, tone(it)) } }
}

/** A row of faces. Awake means working, and then his time is under him. */
class RowWidget : Wid() {
  override val layout = R.layout.widget_row
  override fun draw(c: Context, id: Int, w: Int, h: Int): RemoteViews {
    val v = RemoteViews(c.packageName, layout); v.removeAllViews(R.id.seats); val times = h >= 64 && Crew.all.any { it.busy }; val more = ((h - 92) / 2f).coerceAtLeast(0f); v.setViewPadding(R.id.seats, px(c, 8f), px(c, 4f + more), px(c, 8f), px(c, more + if (times) 11f else 0f))
    Crew.all.take((w / 54).coerceIn(2, 10)).forEach { q ->
      val s = RemoteViews(c.packageName, R.layout.seat); s.addView(R.id.face, face(c, q)); clock(s, R.id.time, q, times); if (times && !q.busy) s.setViewVisibility(R.id.time, View.INVISIBLE); s.setTextColor(R.id.time, -1); s.setOnClickPendingIntent(R.id.tap, open(c, q.chat)); s.setContentDescription(R.id.face, listOf(q.name, q.doing).filter { it.isNotEmpty() }.joinToString(", ")); v.addView(R.id.seats, s)
    }
    return v
  }
}
