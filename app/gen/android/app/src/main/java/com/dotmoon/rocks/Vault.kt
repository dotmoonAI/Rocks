package com.dotmoon.rocks

import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.os.PersistableBundle
import android.os.SystemClock
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_WEAK
import androidx.biometric.BiometricManager.Authenticators.DEVICE_CREDENTIAL
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.security.KeyStore
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Your logins. The file is locked with a key that lives in this phone's own safe and cannot leave it.
 * Nothing opens without your fingerprint or screen lock, and that is checked here, not in the page.
 * Nothing in here is ever sent anywhere: not to our server, and not to the AI.
 */
class Vault(private val home: FragmentActivity, private val page: WebView) {
  private val file = AtomicFile(File(home.filesDir, "vault"))
  private var openUntil = 0L
  private val open get() = SystemClock.elapsedRealtime() < openUntil

  @JavascriptInterface
  fun ask(id: Int, what: String, data: String) { home.runOnUiThread {
    try {
      if (what == "lock") { lock(); say(id, true, null) }
      else if (what == "unlock") unlock(id)
      else if (!open) say(id, false, "locked")
      else { openUntil = SystemClock.elapsedRealtime() + STAY; say(id, true, act(what, JSONObject(data))) }
    } catch (e: Exception) { say(id, false, "broken") }
  } }

  fun lock() { openUntil = 0; home.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE) }

  private fun unlock(id: Int) {
    val ways = BIOMETRIC_WEAK or DEVICE_CREDENTIAL
    if (BiometricManager.from(home).canAuthenticate(ways) != BiometricManager.BIOMETRIC_SUCCESS) return say(id, false, "no lock")
    BiometricPrompt(home, ContextCompat.getMainExecutor(home), object : BiometricPrompt.AuthenticationCallback() {
      override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
        openUntil = SystemClock.elapsedRealtime() + STAY
        home.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)   // no screenshots while it is open
        try { say(id, true, list()) } catch (e: Exception) { lock(); say(id, false, "broken") }
      }
      override fun onAuthenticationError(code: Int, why: CharSequence) { say(id, false, "never mind") }
    }).authenticate(BiometricPrompt.PromptInfo.Builder().setTitle("Open your vault").setAllowedAuthenticators(ways).build())
  }

  private fun act(what: String, d: JSONObject): Any? {
    val all = read(); val at = (0 until all.length()).firstOrNull { all.getJSONObject(it).getString("id") == d.optString("id") }
    when (what) {
      "add" -> { all.put(JSONObject().put("id", UUID.randomUUID().toString()).put("site", d.getString("site").take(200)).put("user", d.getString("user").take(200)).put("secret", d.getString("secret").take(1000))); write(all) }
      "drop" -> { all.remove(at!!); write(all) }
      "show" -> return all.getJSONObject(at!!).getString("secret")
      "copy" -> { copy(all.getJSONObject(at!!).getString("secret")); return null }
      else -> throw IllegalArgumentException(what)
    }
    return list()
  }

  /** What the page may know without asking for one: everything but the passwords. */
  private fun list() = JSONArray().also { out -> val all = read(); for (i in 0 until all.length()) all.getJSONObject(i).let { out.put(JSONObject().put("id", it.getString("id")).put("site", it.getString("site")).put("user", it.getString("user"))) } }

  private fun copy(secret: String) {
    val board = home.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
    board.setPrimaryClip(ClipData.newPlainText(LABEL, secret).apply { description.extras = PersistableBundle().apply { putBoolean(ClipDescription.EXTRA_IS_SENSITIVE, true) } })
    page.postDelayed({ if (board.primaryClipDescription?.label == LABEL) board.clearPrimaryClip() }, 60_000)
  }

  private fun key(): SecretKey {
    val safe = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    (safe.getKey(LABEL, null) as SecretKey?)?.let { return it }
    return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
      init(KeyGenParameterSpec.Builder(LABEL, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build())
    }.generateKey()
  }
  private fun read(): JSONArray {
    if (!file.baseFile.exists()) return JSONArray()
    val raw = file.readFully(); val how = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, raw, 0, 12)) }
    return JSONArray(String(how.doFinal(raw, 12, raw.size - 12)))
  }
  private fun write(all: JSONArray) {
    val how = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key()) }; val shut = how.iv + how.doFinal(all.toString().toByteArray())
    val out = file.startWrite(); try { out.write(shut); file.finishWrite(out) } catch (e: Exception) { file.failWrite(out); throw e }
  }

  private fun say(id: Int, ok: Boolean, what: Any?) { page.evaluateJavascript("window.VaultSays&&VaultSays($id,$ok,${if (what is String) JSONObject.quote(what) else what ?: "null"})", null) }

  private companion object { const val LABEL = "rocks-vault"; const val STAY = 120_000L }
}
