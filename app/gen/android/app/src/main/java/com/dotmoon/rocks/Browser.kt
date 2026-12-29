package com.dotmoon.rocks

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Outline
import android.view.MotionEvent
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
      "hold" -> { site?.held = d.getBoolean("on"); say(id, true, null) }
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
    if (!d.getBoolean("on")) { if (s.visibility == View.VISIBLE) { s.animate().cancel(); s.visibility = View.INVISIBLE }; return }
    val dp = home.resources.displayMetrics.density; fun px(k: String) = (d.getDouble(k) * dp).toInt()
    s.round = d.getDouble("r").toFloat() * dp
    s.layoutParams = FrameLayout.LayoutParams(px("w"), px("h")).apply { leftMargin = px("x"); topMargin = px("y") }
    s.invalidateOutline()
    if (s.visibility != View.VISIBLE) { s.alpha = 0f; s.visibility = View.VISIBLE; s.animate().alpha(1f).setDuration(180).start() }
  }

  @SuppressLint("SetJavaScriptEnabled")
  private fun make(): Site = Site(home).also { s ->
    site = s
    s.setBackgroundColor(Color.WHITE); s.visibility = View.INVISIBLE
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
    home.findViewById<ViewGroup>(android.R.id.content).addView(s, FrameLayout.LayoutParams(1, 1))
  }

  private fun close() { site?.let { (it.parent as? ViewGroup)?.removeView(it); it.destroy() }; site = null }

  private fun say(id: Int, ok: Boolean, what: Any?) { page.evaluateJavascript("window.WebSays&&WebSays($id,$ok,${if (what is String) JSONObject.quote(what) else what ?: "null"})", null) }
  private fun tell(what: String, value: String) { page.evaluateJavascript("window.WebTells&&WebTells(${JSONObject.quote(what)},${JSONObject.quote(value.take(4000))})", null) }

  /** The view of a website, with round corners. */
  private class Site(c: Context) : WebView(c) {
    var held = false
    var round = 0f
    init { clipToOutline = true; outlineProvider = object : ViewOutlineProvider() { override fun getOutline(v: View, o: Outline) = o.setRoundRect(0, 0, v.width, v.height, round) } }
    override fun dispatchTouchEvent(e: MotionEvent) = held || super.dispatchTouchEvent(e)
  }
}
