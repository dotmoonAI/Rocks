package com.dotmoon.rocks

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Log
import androidx.core.content.ContextCompat

/**
 * Lets a Rock finish what he is doing when you leave the app. Without it Android puts the app to sleep in the middle of it.
 * It starts when you leave while somebody works, and ends when the last one is done.
 */
class Awake : Service() {
  override fun onBind(i: Intent?): IBinder? = null
  override fun onStartCommand(i: Intent?, flags: Int, n: Int): Int {
    // Android closed the app and brought only this back. Whoever was working is not any more.
    if (i == null) { Crew.lost(); Crew.recall(this); Wid.all(this); stopSelf(); return START_NOT_STICKY }
    val busy = Crew.all.filter { it.busy }; val m = getSystemService(NotificationManager::class.java)
    m.createNotificationChannel(NotificationChannel("work", getString(R.string.widget_working), NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) })
    val say = Notification.Builder(this, "work").setSmallIcon(R.drawable.rock_small).setContentTitle(getString(R.string.widget_at_work, busy.joinToString { it.name }.ifEmpty { "Rocks" })).setContentIntent(Wid.open(this, busy.firstOrNull()?.chat ?: "")).setOngoing(true).build()
    try { if (Build.VERSION.SDK_INT >= 29) startForeground(1, say, FOREGROUND_SERVICE_TYPE_DATA_SYNC) else startForeground(1, say); on = this; if (!away) stopSelf() else { hand.removeCallbacks(knock); hand.post(knock) } } catch (e: Exception) { Log.w("Rocks", "cannot stay awake", e); stopSelf() }
    return START_STICKY
  }
  /** Android lets this run six hours a day. */
  override fun onTimeout(n: Int, type: Int) { stopSelf() }
  override fun onDestroy() { hand.removeCallbacks(knock); if (on === this) on = null; super.onDestroy() }

  companion object {
    private var on: Awake? = null; private var away = false; private val hand = Handler(Looper.getMainLooper())
    /** Tells the page that time passes. Its own clock runs slower when nobody looks. */
    var beat: (() -> Unit)? = null
    private val knock = object : Runnable { override fun run() { if (on == null) return; beat?.invoke(); hand.postDelayed(this, 500) } }
    private val end = Runnable { if (Crew.all.none { it.busy }) on?.stopSelf() }
    private fun start(c: Context) { runCatching { ContextCompat.startForegroundService(c, Intent(c, Awake::class.java)) }.onFailure { Log.w("Rocks", "cannot stay awake", it) } }
    /** You leave the app, or come back. */
    fun left(c: Context, gone: Boolean) {
      away = gone
      if (!gone) { hand.removeCallbacks(end); on?.stopSelf(); return }
      if (Crew.all.any { it.busy }) start(c)
    }
    /** One often hands over to the next, so give it a moment before it ends. */
    fun check(c: Context) { hand.post { hand.removeCallbacks(end); if (!away) return@post; val busy = Crew.all.any { it.busy }; if (busy && on == null) start(c) else if (!busy && on != null) hand.postDelayed(end, 5000) } }
  }
}
