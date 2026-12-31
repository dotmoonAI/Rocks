package com.dotmoon.rocks

import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  private var page: WebView? = null
  private var vault: Vault? = null
  private val place = Place(this)
  private val due = DueDoor(this)
  /** The Rock you tapped on the home screen. The page asks for him when it is ready. */
  @Volatile var tapped = ""
  /** Back is ours. Android may drop what the page puts in its history, and then back would close the app. */
  override val handleBackNavigation = false
  private var edges = "window.EDGES=[0,0,false]"

  override fun onCreate(savedInstanceState: Bundle?) {
    val clear = SystemBarStyle.dark(Color.TRANSPARENT)
    enableEdgeToEdge(clear, clear)
    super.onCreate(savedInstanceState)
    if (savedInstanceState == null) knocked(intent)
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        val web = page ?: return leave()
        web.evaluateJavascript("!!(window.Back&&Back())") { went -> if (went != "true") leave() }
      }
    })
    // The page draws behind the bars, so it has to know where they are. The keyboard pushes everything up.
    ViewCompat.setOnApplyWindowInsetsListener(findViewById(android.R.id.content)) { view, insets ->
      val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
      val keys = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
      val dp = resources.displayMetrics.density
      view.setPadding(bars.left, 0, bars.right, keys)
      edges = "window.EDGES=[${bars.top / dp},${bars.bottom / dp},${keys > 0}];window.Edges&&Edges(...EDGES)"
      tell()
      WindowInsetsCompat.CONSUMED
    }
  }

  override fun onWebViewCreate(webView: WebView) {
    page = webView
    webView.setBackgroundColor(Color.parseColor("#17171a"))
    webView.overScrollMode = WebView.OVER_SCROLL_NEVER
    webView.settings.textZoom = 100
    webView.settings.mediaPlaybackRequiresUserGesture = false
    vault = Vault(this, webView).also { webView.addJavascriptInterface(it, "VaultDoor") }
    webView.addJavascriptInterface(Browser(this, webView), "WebDoor")
    webView.addJavascriptInterface(Share(), "ShareDoor")
    webView.addJavascriptInterface(place.also { it.page = webView }, "PlaceDoor")
    webView.addJavascriptInterface(Update(this, webView), "UpdateDoor")
    webView.addJavascriptInterface(WidgetDoor(this), "WidgetDoor")
    webView.addJavascriptInterface(due, "DueDoor")
    Due.page = webView
    Awake.beat = { webView.evaluateJavascript("window.Beat&&Beat()", null) }
    knock(webView)
  }

  private fun knocked(i: Intent?) { if (i?.action == Wid.OPEN) tapped = i.data?.schemeSpecificPart ?: "" }
  override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); knocked(intent); if (tapped.isNotEmpty()) page?.evaluateJavascript("window.Visit&&Visit()", null) }
  /** Whoever is busy goes on without you. */
  override fun onPause() { Awake.left(this, true); super.onPause() }
  override fun onResume() { super.onResume(); Awake.left(this, false); Due.hush(this) }

  /** The phone's own share sheet, for inviting somebody. */
  inner class Share {
    @JavascriptInterface
    fun send(text: String) = runOnUiThread {
      startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null))
    }
  }

  /** Nowhere to go back to: out of sight, but still awake. */
  private fun leave() { moveTaskToBack(true) }

  /** Out of sight, locked. */
  override fun onStop() { vault?.lock(); super.onStop() }
  override fun onDestroy() { Awake.beat = null; Due.page = null; super.onDestroy() }

  /** On a slow phone the page is still loading when the bars are measured, so ask until it has heard. */
  private fun knock(webView: WebView) {
    webView.evaluateJavascript("$edges;!!window.Edges") { heard -> if (heard != "true") webView.postDelayed({ knock(webView) }, 100) }
  }

  private fun tell() { page?.evaluateJavascript(edges, null) }
}
