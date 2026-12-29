package com.dotmoon.rocks

import android.Manifest.permission.ACCESS_COARSE_LOCATION
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager.PERMISSION_GRANTED
import android.location.Geocoder
import android.location.Location
import android.location.LocationManager
import android.os.Handler
import android.os.Looper
import android.os.CancellationSignal
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import androidx.fragment.app.FragmentActivity
import org.json.JSONObject
import java.util.Locale
import kotlin.concurrent.thread
import kotlin.math.round

/**
 * Roughly where you are, for the weather and your city. Only the rough place is ever asked for,
 * and it is rounded to about ten kilometers before it leaves this file.
 */
class Place(private val home: FragmentActivity) {
  var page: WebView? = null
  private var asking = 0
  private val asker = home.registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok -> if (ok) find(asking) else say(asking, false, "no") }
  private val allowed get() = ContextCompat.checkSelfPermission(home, ACCESS_COARSE_LOCATION) == PERMISSION_GRANTED

  /** may: whether the phone may ask you now. If not, it only looks when you said yes before. */
  @JavascriptInterface
  fun ask(id: Int, may: Boolean) = home.runOnUiThread {
    if (allowed) find(id) else if (may) { asking = id; asker.launch(ACCESS_COARSE_LOCATION) } else say(id, false, "no")
  }

  @SuppressLint("MissingPermission")
  private fun find(id: Int) {
    val where = home.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    val ways = listOf("fused", LocationManager.NETWORK_PROVIDER, LocationManager.GPS_PROVIDER).filter { try { where.isProviderEnabled(it) } catch (e: Exception) { false } }
    val known = (ways + LocationManager.PASSIVE_PROVIDER).mapNotNull { try { where.getLastKnownLocation(it) } catch (e: Exception) { null } }.maxByOrNull { it.time }
    if (known != null && System.currentTimeMillis() - known.time < 30 * 60_000) return name(id, known)
    if (ways.isEmpty()) return if (known != null) name(id, known) else say(id, false, "off")
    var done = false; val stop = CancellationSignal(); val finish = { l: Location? -> if (!done) { done = true; val best = l ?: known; if (best != null) name(id, best) else say(id, false, "lost") } }
    Handler(Looper.getMainLooper()).postDelayed({ if (!done) { finish(null); stop.cancel() } }, 20_000)
    var left = ways.size
    for (w in ways) try { LocationManagerCompat.getCurrentLocation(where, w, stop, ContextCompat.getMainExecutor(home)) { l -> left--; if (l != null || left == 0) finish(l) } } catch (e: Exception) { left--; if (left == 0) finish(null) }
  }

  @Suppress("DEPRECATION")
  private fun name(id: Int, l: Location) { thread {
    val lat = round(l.latitude * 10) / 10; val lon = round(l.longitude * 10) / 10
    val a = try { if (Geocoder.isPresent()) Geocoder(home, Locale.ENGLISH).getFromLocation(lat, lon, 1)?.firstOrNull() else null } catch (e: Exception) { null }
    val city = listOfNotNull(a?.locality ?: a?.subAdminArea, a?.adminArea?.takeIf { it != a.locality }, a?.countryName).joinToString(", ")
    say(id, true, JSONObject().put("lat", lat).put("lon", lon).put("city", city))
  } }

  private fun say(id: Int, ok: Boolean, what: Any) = home.runOnUiThread { page?.evaluateJavascript("window.PlaceSays&&PlaceSays($id,$ok,${if (what is String) JSONObject.quote(what) else what})", null) }
}
