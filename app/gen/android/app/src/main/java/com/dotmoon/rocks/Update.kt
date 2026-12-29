package com.dotmoon.rocks

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInfo
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.os.Build
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.content.ContextCompat
import androidx.core.content.IntentCompat
import androidx.core.content.pm.PackageInfoCompat
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * New versions. On wifi it fetches the newest one and keeps it on the phone, so putting it on later needs no internet.
 * Nothing is installed until you tap Update, and Android only takes a file signed with DotMoon's key.
 */
class Update(private val home: MainActivity, private val page: WebView) {
  private val where = if (BuildConfig.DEBUG) "http://10.0.2.2:8123" else "https://github.com/dotmoonAI/Rocks"   // the test phone asks the pretend server
  private val shelf = File(home.noBackupFilesDir, "update").apply { mkdirs() }
  private val mine: PackageInfo = home.packageManager.getPackageInfo(home.packageName, PackageManager.GET_SIGNING_CERTIFICATES)
  private var busy = false
  private var asked = 0

  init {
    ContextCompat.registerReceiver(home, object : BroadcastReceiver() { override fun onReceive(c: Context, i: Intent) = heard(i) }, IntentFilter(HEARD), ContextCompat.RECEIVER_NOT_EXPORTED)
  }

  @JavascriptInterface fun version(): String = short(mine.versionName)

  /** The version that lies on the phone, ready to go. Empty when there is none. */
  @JavascriptInterface fun ready(): String = kept()?.let { short(it.second.versionName) } ?: ""

  /** Is there a new one? Fetches it too, on wifi, or on any internet when you asked for it. */
  @JavascriptInterface fun look(id: Int, any: Boolean) {
    synchronized(this) { if (busy) return say(id, false, "busy"); busy = true }
    thread {
      try {
        val newest = newest(); val have = kept()?.second?.versionName ?: mine.versionName
        if (!newer(newest, have)) say(id, true, JSONObject().put("ready", ready()))
        else if (!any && (home.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager).isActiveNetworkMetered) say(id, true, JSONObject().put("ready", ready()).put("waits", newest))
        else { fetch(newest); if (kept() == null) error("not ours"); say(id, true, JSONObject().put("ready", ready())) }
      } catch (e: Exception) { say(id, false, "lost") } finally { busy = false }
    }
  }

  /** You tapped Update. The app closes while Android swaps it, and everything you have stays. */
  @JavascriptInterface fun install(id: Int) { thread {
    val file = kept()?.first ?: return@thread say(id, false, "gone")
    asked = id
    try {
      val desk = home.packageManager.packageInstaller
      desk.mySessions.forEach { try { desk.abandonSession(it.sessionId) } catch (e: Exception) { } }
      val wish = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
        setAppPackageName(home.packageName); setSize(file.length())
        if (Build.VERSION.SDK_INT >= 31) setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)   // your tap was the yes, so Android 12 and up does not ask again
      }
      desk.openSession(desk.createSession(wish)).use { s ->
        s.openWrite("rocks", 0, file.length()).use { out -> file.inputStream().use { it.copyTo(out) }; s.fsync(out) }
        val back = Intent(HEARD).setPackage(home.packageName)
        s.commit(PendingIntent.getBroadcast(home, 0, back, PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)).intentSender)
      }
    } catch (e: Exception) { say(id, false, "broke") }
  } }

  private fun heard(i: Intent) {
    when (i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
      PackageInstaller.STATUS_PENDING_USER_ACTION -> IntentCompat.getParcelableExtra(i, Intent.EXTRA_INTENT, Intent::class.java)?.let { home.startActivity(it) }
      PackageInstaller.STATUS_SUCCESS -> say(asked, true, JSONObject())
      PackageInstaller.STATUS_FAILURE_ABORTED -> say(asked, false, "no")
      PackageInstaller.STATUS_FAILURE_STORAGE -> say(asked, false, "full")
      else -> say(asked, false, "broke")
    }
  }

  /** The page of the newest release sends you on to its name, like /tag/v1.2. */
  private fun newest(): String {
    val c = open("$where/releases/latest"); c.instanceFollowRedirects = false
    try { return Regex("/tag/v?(\\d+(?:\\.\\d+)*)$").find(c.getHeaderField("Location") ?: "")?.groupValues?.get(1) ?: error("no name") } finally { c.disconnect() }
  }

  /** Goes on where it stopped when the internet went away in the middle. */
  private fun fetch(version: String) {
    val part = File(shelf, "$version.part"); shelf.listFiles()?.forEach { if (it.name.endsWith(".part") && it != part) it.delete() }
    val had = part.length(); val c = open("$where/releases/download/v$version/Rocks.apk"); if (had > 0) c.setRequestProperty("Range", "bytes=$had-")
    try {
      if (c.responseCode == 416) { part.delete(); error("again") }
      if (c.responseCode !in 200..206) error("no file")
      val whole = c.contentLengthLong + if (c.responseCode == 206) had else 0
      c.inputStream.use { from -> FileOutputStream(part, c.responseCode == 206).use { to -> val b = ByteArray(65536); while (true) { val n = from.read(b); if (n < 0) break; if (part.length() + n > MOST) error("too big"); to.write(b, 0, n) } } }
      if (c.contentLengthLong > 0 && part.length() != whole) error("half")
    } finally { c.disconnect() }
    if (ours(part) == null) { part.delete(); error("not ours") }
    shelf.listFiles()?.forEach { if (it != part) it.delete() }
    if (!part.renameTo(File(shelf, "$version.apk"))) error("no room")
  }

  private fun open(url: String) = (URL(url).openConnection() as HttpURLConnection).apply { connectTimeout = 15_000; readTimeout = 30_000; setRequestProperty("User-Agent", "Rocks") }

  /** The newest file on the shelf that is ours and newer than this app. Old ones go away. */
  private fun kept(): Pair<File, PackageInfo>? = shelf.listFiles { f -> f.name.endsWith(".apk") }?.mapNotNull { f -> val i = ours(f); if (i == null) { f.delete(); null } else f to i }?.maxByOrNull { PackageInfoCompat.getLongVersionCode(it.second) }

  private fun ours(f: File): PackageInfo? {
    val i = home.packageManager.getPackageArchiveInfo(f.path, PackageManager.GET_SIGNING_CERTIFICATES) ?: return null
    val key = i.signingInfo?.apkContentsSigners; val my = mine.signingInfo?.apkContentsSigners
    return if (i.packageName == home.packageName && PackageInfoCompat.getLongVersionCode(i) > PackageInfoCompat.getLongVersionCode(mine) && (key.isNullOrEmpty() || my != null && key.toSet() == my.toSet())) i else null   // some old phones do not say who signed a file. Android checks it again itself
  }

  private fun newer(a: String?, b: String?): Boolean {
    val (x, y) = listOf(a, b).map { v -> (v ?: "").split('.').map { it.toIntOrNull() ?: 0 } }
    for (i in 0 until maxOf(x.size, y.size)) { val d = x.getOrElse(i) { 0 } - y.getOrElse(i) { 0 }; if (d != 0) return d > 0 }
    return false
  }

  /** 1.2.0 is just 1.2. */
  private fun short(v: String?) = (v ?: "").removeSuffix(".0")

  private fun say(id: Int, ok: Boolean, what: Any) { page.post { page.evaluateJavascript("window.UpdateSays&&UpdateSays($id,$ok,${if (what is JSONObject) what else JSONObject.quote(what.toString())})", null) } }

  private companion object { const val HEARD = "com.dotmoon.rocks.UPDATE"; val MOST = if (BuildConfig.DEBUG) 2_000_000_000L else 200_000_000L }
}
