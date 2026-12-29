package com.dotmoon.rocks

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Outline
import android.graphics.Paint
import android.graphics.Rect
import android.os.SystemClock
import android.util.Base64
import android.view.InputDevice
import android.view.MotionEvent
import android.view.PixelCopy
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.JsPromptResult
import android.webkit.JsResult
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import kotlin.math.abs

/**
 * Rocky Browser: the websites live in their own web view, on top of the page.
 * A website gets nothing from us: no door into the app, no files, no camera, no location. Only the page of the app can talk to this class.
 */
class Browser(private val home: Activity, private val page: WebView) {
  private var site: Site? = null

  @JavascriptInterface
  fun ask(id: Int, what: String, data: String) { home.runOnUiThread {
    try { act(id, what, JSONObject(data)) } catch (e: Exception) { say(id, false, "broken") }
  } }

  private fun act(id: Int, what: String, d: JSONObject) {
    when (what) {
      "place" -> { place(d); say(id, true, null) }
      "go" -> { val to = d.getString("url"); if (!web(to)) return say(id, false, "address"); (site ?: make()).loadUrl(to); say(id, true, null) }
      "back" -> { val s = site; val can = s?.canGoBack() == true; if (can) s?.goBack(); say(id, true, can) }
      "again" -> { site?.reload(); say(id, true, null) }
      "stop" -> { site?.stopLoading(); say(id, true, null) }
      // While a Rock works, your finger does not get in his way. Take over gives it back to you.
      "hold" -> { val on = d.getBoolean("on"); site?.let { it.held = on; it.isFocusable = !on; it.isFocusableInTouchMode = !on }; say(id, true, null) }
      // His finger: a real touch at a spot of the view, 0 to 1000 each way. With `to` he drags there.
      "touch" -> { val s = site ?: return say(id, false, "closed"); val to = d.optJSONArray("to"); s.finger(d.getDouble("x"), d.getDouble("y"), to?.getDouble(0), to?.getDouble(1)) { say(id, true, null) } }
      "see" -> see(id, d)
      // The answer of a page is only ever text.
      "run" -> { val s = site ?: return say(id, false, "closed"); s.evaluateJavascript(d.getString("js")) { back -> say(id, true, back ?: "null") } }
      "shut" -> { close(); say(id, true, null) }
      "forget" -> { close(); CookieManager.getInstance().removeAllCookies(null); WebStorage.getInstance().deleteAllData(); say(id, true, null) }
      else -> say(id, false, "what")
    }
  }

  private fun web(url: String) = url.startsWith("https://") || url.startsWith("http://")

  private fun place(d: JSONObject) {
    val s = site ?: return
    // Out of sight. While a Rock works it goes behind the app and stays awake, otherwise the website would fall asleep under his hands.
    if (!d.getBoolean("on")) { s.shown = false; s.animate().cancel(); s.alpha = 1f; s.translationZ = -1f; s.visibility = if (d.optBoolean("keep")) View.VISIBLE else View.INVISIBLE; return }
    val dp = home.resources.displayMetrics.density; fun px(k: String) = (d.getDouble(k) * dp).toInt()
    s.round = d.getDouble("r").toFloat() * dp
    s.layoutParams = FrameLayout.LayoutParams(px("w"), px("h")).apply { leftMargin = px("x"); topMargin = px("y") }
    s.invalidateOutline()
    if (!s.shown) { s.shown = true; s.translationZ = 0f; s.alpha = 0f; s.visibility = View.VISIBLE; s.animate().alpha(1f).setDuration(180).start() }
  }

  @SuppressLint("SetJavaScriptEnabled")
  private fun make(): Site = Site(home).also { s ->
    site = s
    s.setBackgroundColor(Color.WHITE); s.visibility = View.INVISIBLE; s.translationZ = -1f
    s.settings.apply {
      javaScriptEnabled = true; domStorageEnabled = true; useWideViewPort = true; loadWithOverviewMode = true
      builtInZoomControls = true; displayZoomControls = false
      allowFileAccess = false; allowContentAccess = false; mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
      setSupportMultipleWindows(false); setGeolocationEnabled(false); mediaPlaybackRequiresUserGesture = true
    }
    s.webViewClient = object : WebViewClient() {
      // Links that want to open another app stay where they are.
      override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = !web(request.url.toString())
      override fun onPageStarted(view: WebView, url: String, icon: Bitmap?) { tell("start", url) }
      override fun onPageFinished(view: WebView, url: String) { tell("done", url) }
      override fun doUpdateVisitedHistory(view: WebView, url: String, again: Boolean) { tell("url", url) }
      override fun onRenderProcessGone(view: WebView, why: RenderProcessGoneDetail): Boolean { if (view === site) close(); tell("gone", ""); return true }
    }
    s.webChromeClient = object : WebChromeClient() {
      override fun onReceivedTitle(view: WebView, title: String?) { tell("title", title ?: "") }
      override fun onProgressChanged(view: WebView, now: Int) { tell("part", now.toString()) }
      // A window that asks "are you sure" is for you. When a Rock has the browser, the answer is no.
      override fun onJsAlert(view: WebView, url: String, text: String, r: JsResult): Boolean { if (!s.held) return false; r.confirm(); return true }
      override fun onJsConfirm(view: WebView, url: String, text: String, r: JsResult): Boolean { if (!s.held) return false; r.cancel(); return true }
      override fun onJsPrompt(view: WebView, url: String, text: String, given: String?, r: JsPromptResult): Boolean { if (!s.held) return false; r.cancel(); return true }
      override fun onJsBeforeUnload(view: WebView, url: String, text: String, r: JsResult): Boolean { r.confirm(); return true }
    }
    s.setDownloadListener { url, _, _, _, _ -> tell("file", url) }
    // As big as it will be on the screen, also when nobody has looked at it yet. A website in a tiny view shows him nothing.
    val room = home.findViewById<ViewGroup>(android.R.id.content); val dp = home.resources.displayMetrics.density; val w = room.width - (16 * dp).toInt()
    room.addView(s, FrameLayout.LayoutParams(maxOf(w, 300), maxOf((room.height * .78f).toInt(), 500)).apply { leftMargin = (8 * dp).toInt() })
  }

  /**
   * What the website looks like right now, for the Rock who works on it. `veil` are the fields that belong to the person: they are painted over here, before anything leaves this class.
   * Nothing comes back when it looks the same as last time, unless `always`.
   */
  private fun see(id: Int, d: JSONObject) {
    val s = site ?: return say(id, true, null); if (s.width < 2 || s.height < 2) return say(id, true, null)
    val w = minOf(s.width, 672); val h = s.height * w / s.width; val pic = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888); val veil = d.optJSONArray("veil"); val always = d.optBoolean("always")
    fun done() = Thread {
      val c = Canvas(pic); val ink = Paint().apply { color = Color.DKGRAY }
      for (i in 0 until (veil?.length() ?: 0)) veil!!.getJSONArray(i).let { c.drawRect(it.getInt(0) * w / 1000f, it.getInt(1) * h / 1000f, it.getInt(2) * w / 1000f, it.getInt(3) * h / 1000f, ink) }
      val tiny = IntArray(24 * 40).also { Bitmap.createScaledBitmap(pic, 24, 40, true).getPixels(it, 0, 24, 0, 0, 24, 40) }
      val same = s.last?.let { old -> tiny.indices.count { abs(Color.green(old[it]) - Color.green(tiny[it])) > 9 } < 3 } == true
      val out = if (same && !always) null else ByteArrayOutputStream().also { pic.compress(Bitmap.CompressFormat.JPEG, 60, it) }.let { Base64.encodeToString(it.toByteArray(), Base64.NO_WRAP) }
      s.last = tiny; pic.recycle(); home.runOnUiThread { say(id, true, out) }
    }.start()
    // Behind the app there is no screen to copy, so there it draws itself.
    fun draw() { val c = Canvas(pic); val k = w.toFloat() / s.width; c.scale(k, k); c.translate(-s.scrollX.toFloat(), -s.scrollY.toFloat()); s.draw(c); done() }
    if (!s.shown || s.alpha < 1f) return draw()
    val at = IntArray(2).also { s.getLocationInWindow(it) }
    try { PixelCopy.request(home.window, Rect(at[0], at[1], at[0] + s.width, at[1] + s.height), pic, { ok -> if (ok == PixelCopy.SUCCESS) done() else draw() }, s.handler) } catch (_: IllegalArgumentException) { draw() }
  }

  private fun close() { site?.let { (it.parent as? ViewGroup)?.removeView(it); it.destroy() }; site = null }

  private fun say(id: Int, ok: Boolean, what: Any?) { page.evaluateJavascript("window.WebSays&&WebSays($id,$ok,${if (what is String) JSONObject.quote(what) else what ?: "null"})", null) }
  private fun tell(what: String, value: String) { page.evaluateJavascript("window.WebTells&&WebTells(${JSONObject.quote(what)},${JSONObject.quote(value.take(4000))})", null) }

  /** The view of a website, with round corners. */
  private class Site(c: Context) : WebView(c) {
    var held = false
    var shown = false
    var round = 0f
    var last: IntArray? = null
    init { clipToOutline = true; outlineProvider = object : ViewOutlineProvider() { override fun getOutline(v: View, o: Outline) = o.setRoundRect(0, 0, v.width, v.height, round) } }
    override fun dispatchTouchEvent(e: MotionEvent) = held || super.dispatchTouchEvent(e)
    /** Past the lock that keeps your finger out while he works. */
    private fun poke(e: MotionEvent) { super.dispatchTouchEvent(e); e.recycle() }
    fun finger(x: Double, y: Double, toX: Double?, toY: Double?, done: () -> Unit) {
      val began = SystemClock.uptimeMillis(); val steps = if (toX != null && toY != null) 14 else 0
      fun at(what: Int, k: Float) { val px = (x + ((toX ?: x) - x) * k) / 1000 * width; val py = (y + ((toY ?: y) - y) * k) / 1000 * height
        val who = arrayOf(MotionEvent.PointerProperties().apply { id = 0; toolType = MotionEvent.TOOL_TYPE_FINGER }); val where = arrayOf(MotionEvent.PointerCoords().apply { this.x = px.toFloat(); this.y = py.toFloat(); pressure = 1f; size = .1f })
        poke(MotionEvent.obtain(began, SystemClock.uptimeMillis(), what, 1, who, where, 0, 0, 1f, 1f, 0, 0, InputDevice.SOURCE_TOUCHSCREEN, 0)) }
      at(MotionEvent.ACTION_DOWN, 0f)
      for (i in 1..steps) postDelayed({ at(MotionEvent.ACTION_MOVE, i / steps.toFloat()) }, 60L + i * 22L)
      postDelayed({ at(MotionEvent.ACTION_UP, 1f); done() }, 70L + steps * 22L + if (steps > 0) 60L else 0L)
    }
  }
}
