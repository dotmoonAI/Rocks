package com.dotmoon.rocks

import android.Manifest.permission.POST_NOTIFICATIONS
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Person
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.drawable.Icon
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.fragment.app.FragmentActivity
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.concurrent.thread

/** One routine, as design/due.js writes it down. The clock here says the same as the one there. */
class Routine(o: JSONObject) {
  val id: String = o.optString("id"); val rock: String = o.optString("rock"); val what: String = o.optString("what")
  val days = o.optInt("days"); private val t = o.optInt("t"); private val at = o.optLong("at"); private val from = o.optLong("from"); val on = o.optBoolean("on")
  private fun spot(d: LocalDate, z: ZoneId) = d.atTime(t / 60, t % 60).atZone(z).toInstant().toEpochMilli()
  private fun mine(d: LocalDate) = days shr (d.dayOfWeek.value % 7) and 1 == 1
  /** The first time after now, or 0. */
  fun next(now: Long, z: ZoneId = ZoneId.systemDefault()): Long { if (days == 0) return if (at > now) at else 0; val d = Instant.ofEpochMilli(now).atZone(z).toLocalDate(); return (0L..7L).map { d.plusDays(it) }.filter { mine(it) }.map { spot(it, z) }.firstOrNull { it > now } ?: 0 }
  /** The last time it should have happened, or 0. */
  fun last(now: Long, z: ZoneId = ZoneId.systemDefault()): Long { if (days == 0) return if (at <= now) at else 0; val d = Instant.ofEpochMilli(now).atZone(z).toLocalDate(); return (0L..7L).map { d.minusDays(it) }.filter { mine(it) }.map { spot(it, z) }.firstOrNull { it <= now }?.takeIf { it > from } ?: 0 }
  /** After this it is not worth it any more. A check-in may wait a day, for a phone that was off. */
  val late get() = if (days == 0) 24 * 3600_000L else 6 * 3600_000L
}

/**
 * Routines. The phone rings here when a Rock has something to do. When the app is still there, its page does it, the way it always does.
 * When it is not, the engine does it without a screen: it sends the letter the page left ready, shows what he says, and keeps it until the page is back.
 */
object Due {
  /** The page, as long as it lives. */
  var page: WebView? = null
  private const val WORK = 7; private const val SAY = "say"
  private fun file(c: Context, n: String) = File(File(c.noBackupFilesDir, "due").apply { mkdirs() }, n)
  private fun read(c: Context, n: String) = runCatching { JSONObject(file(c, n).readText()) }.getOrDefault(JSONObject())
  private fun write(c: Context, n: String, o: JSONObject) { val f = file(c, "$n.new"); f.writeText(o.toString()); f.renameTo(file(c, n)) }
  private fun JSONObject.list(k: String): List<JSONObject> = optJSONArray(k)?.let { l -> List(l.length()) { l.getJSONObject(it) } } ?: listOf()
  private fun all(c: Context) = read(c, "told").list("all").map { Routine(it) }
  /** What is written down here: ran (when each last rang), owed (rang, but nobody did it yet), came (done, but the page has not seen it). */
  private fun <T> book(c: Context, f: (JSONObject) -> T): T = synchronized(this) { val b = read(c, "book"); val was = b.toString(); f(b).also { if (b.toString() != was) write(c, "book", b) } }

  fun tell(c: Context, what: String) { synchronized(this) { write(c, "told", JSONObject(what)) }; if (all(c).isEmpty()) book(c) { it.remove("owed"); it.remove("came"); it.remove("ran") }; arm(c) }

  /** Rings at the next one. */
  fun arm(c: Context) {
    val m = c.getSystemService(AlarmManager::class.java); val bell = PendingIntent.getBroadcast(c, 0, Intent(c, Bell::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    val now = System.currentTimeMillis(); val at = all(c).filter { it.on }.map { it.next(now) }.filter { it > 0 }.minOrNull() ?: return m.cancel(bell)
    if (Build.VERSION.SDK_INT < 31 || m.canScheduleExactAlarms()) m.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, bell) else m.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, bell)
  }

  /** Writes down whatever should have happened by now. True when somebody has work. */
  fun ring(c: Context): Boolean {
    val now = System.currentTimeMillis(); val l = all(c).filter { it.on }
    return book(c) { b ->
      val ran = b.optJSONObject("ran") ?: JSONObject().also { b.put("ran", it) }; val owed = b.list("owed").toMutableList()
      for (r in l) { val at = r.last(now); if (at == 0L || at <= ran.optLong(r.id)) continue; ran.put(r.id, at); if (now - at < r.late) owed += JSONObject().put("id", r.id).put("rock", r.rock).put("at", at) }
      b.put("owed", JSONArray(owed)); owed.isNotEmpty()
    }
  }
  fun owes(c: Context) = book(c) { it.list("owed").isNotEmpty() }
  /** Whoever takes it, does it. So nothing happens twice. */
  fun take(c: Context): JSONArray = book(c) { b -> (b.optJSONArray("owed") ?: JSONArray()).also { b.put("owed", JSONArray()) } }
  fun back(c: Context, o: JSONObject) { book(c) { b -> b.put("owed", JSONArray(b.list("owed") + o)) }; work(c) }
  fun came(c: Context): JSONArray = book(c) { it.optJSONArray("came") ?: JSONArray() }
  fun got(c: Context) = book(c) { it.remove("came"); Unit }

  /** Android runs this right away, also when the phone sleeps, and waits when there is no internet. */
  fun work(c: Context) {
    val j = JobInfo.Builder(WORK, ComponentName(c, Errand::class.java)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).apply { if (Build.VERSION.SDK_INT >= 31) setExpedited(true) }.build()
    runCatching { c.getSystemService(JobScheduler::class.java).schedule(j) }.onFailure { Log.w("Rocks", "no routine", it) }
  }

  /** Everything that is owed, one after the other, without the app. True when some of it has to be tried again. */
  fun go(c: Context): Boolean {
    var again = false; val l = take(c); val told = read(c, "told"); val all = told.list("all")
    for (i in 0 until l.length()) {
      val o = l.getJSONObject(i); val r = all.map { Routine(it) }.find { it.id == o.optString("id") && it.on } ?: continue; val him = told.optJSONObject("rocks")?.optJSONObject(r.rock) ?: continue
      if (System.currentTimeMillis() - o.optLong("at") > r.late) continue
      val letter = him.optString("letter").replace("{{what}}", JSONObject.quote(r.what).drop(1).dropLast(1)); val now = ZonedDateTime.now().format(DateTimeFormatter.ofPattern("EEEE, MMMM d, yyyy 'at' h:mm a", Locale.ENGLISH))
      val did = runCatching { JSONObject(Native.run(c.dataDir.absolutePath, letter, now, (told.optJSONObject("place") ?: JSONObject()).toString())) }.getOrElse { Log.w("Rocks", "routine", it); JSONObject().put("oops", "") }; val oops = did.optString("oops"); val tries = o.optInt("tries")
      if (oops == "signed out") continue
      if (oops == "offline" || (did.has("oops") && !did.optBoolean("full") && tries < 2)) { again = true; book(c) { b -> b.put("owed", JSONArray(b.list("owed") + o.put("tries", if (oops == "offline") tries else tries + 1))) }; continue }
      book(c) { b -> b.put("came", JSONArray((b.list("came") + did.put("id", r.id).put("rock", r.rock).put("at", o.optLong("at"))).takeLast(40))) }
      if (did.has("oops")) continue
      knock(c, r.rock, him.optString("name"), him.optString("face"), said(did)); Crew.news(c, r.rock); Wid.all(c)
    }
    return again
  }

  /** Only what he says, without the hidden marks. */
  fun said(did: JSONObject): String {
    val t = if (did.has("raw")) did.optString("raw").replace(Regex("<think>[\\s\\S]*?</think>"), "") else did.list("acts").mapNotNull { a -> a.optString("reply").ifEmpty { a.optString("choose") }.ifEmpty { null } }.joinToString("\n")
    return t.replace(Regex("\\[\\[[^\\]]*\\]\\]"), "").replace(Regex(" {2,}"), " ").trim()
  }

  /** He writes to you. A tap opens his chat. */
  fun knock(c: Context, chat: String, name: String, face: String, say: String) {
    if (say.isEmpty()) return; val m = c.getSystemService(NotificationManager::class.java)
    m.createNotificationChannel(NotificationChannel(SAY, c.getString(R.string.due_writes), NotificationManager.IMPORTANCE_HIGH))
    val him = Person.Builder().setName(name).setKey(chat).apply { Crew.coat(c, face)?.let { setIcon(Icon.createWithBitmap(it)) } }.build()
    m.notify(SAY, chat.hashCode(), Notification.Builder(c, SAY).setSmallIcon(R.drawable.rock_small).setStyle(Notification.MessagingStyle(him).addMessage(say, System.currentTimeMillis(), him)).setContentIntent(Wid.open(c, chat)).setCategory(Notification.CATEGORY_MESSAGE).setAutoCancel(true).build())
  }
  /** You are here, so you see it yourself. */
  fun hush(c: Context) { val m = c.getSystemService(NotificationManager::class.java); m.activeNotifications.filter { it.tag == SAY }.forEach { m.cancel(it.tag, it.id) } }
}

/** The engine without a window. See due in app/src/lib.rs. */
object Native {
  init { System.loadLibrary("rocks_lib") }
  @JvmStatic external fun run(folder: String, letter: String, now: String, place: String): String
}

/** The alarm. Also after the phone starts, a new version, or a new time zone: then every alarm is gone or wrong. */
class Bell : BroadcastReceiver() {
  override fun onReceive(c: Context, i: Intent) {
    val some = Due.ring(c); Due.arm(c); if (!some) return
    val page = Due.page ?: return Due.work(c); val p = goAsync(); val hand = Handler(Looper.getMainLooper())
    page.evaluateJavascript("!!(window.Due&&Due())", null)
    hand.postDelayed({ if (Due.owes(c)) Due.work(c); p.finish() }, 3000)      // the page did not take it
  }
}

class Errand : JobService() {
  override fun onStartJob(p: JobParameters): Boolean { thread { val again = Due.go(applicationContext); jobFinished(p, again) }; return true }
  override fun onStopJob(p: JobParameters) = true
}

/** What the page may do with them. */
class DueDoor(private val home: FragmentActivity) {
  private val c get() = home.applicationContext
  private val asker = home.registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok -> say(ok) }
  @JavascriptInterface fun tell(what: String) = Due.tell(c, what)
  @JavascriptInterface fun take(): String = Due.take(c).toString()
  @JavascriptInterface fun back(what: String) = Due.back(c, JSONObject(what))
  @JavascriptInterface fun came(): String = Due.came(c).toString()
  @JavascriptInterface fun got() = Due.got(c)
  @JavascriptInterface fun knock(what: String) { val o = JSONObject(what); Due.knock(c, o.optString("chat"), o.optString("name"), o.optString("face"), o.optString("say")) }
  /** Whether he may write to you when the app is closed. The phone asks the first time. */
  @JavascriptInterface fun may() = home.runOnUiThread { val on = home.getSystemService(NotificationManager::class.java).areNotificationsEnabled(); if (on || Build.VERSION.SDK_INT < 33) say(on) else asker.launch(POST_NOTIFICATIONS) }
  private fun say(ok: Boolean) { Due.page?.evaluateJavascript("window.DueSays&&DueSays($ok)", null) }
}
