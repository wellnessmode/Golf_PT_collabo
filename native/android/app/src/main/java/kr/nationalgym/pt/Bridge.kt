package kr.nationalgym.pt

import android.Manifest
import android.app.ActivityManager
import android.app.AlertDialog
import android.app.NotificationManager
import android.content.ClipData
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.util.Base64
import android.webkit.WebView
import androidx.core.content.FileProvider
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewCompat
import org.json.JSONException
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.util.concurrent.Executors

/**
 * 웹 화면과 앱을 잇는 다리(약속은 native/README.md). 정해 둔 두 곳의 맨 위 문서에만 넣는다.
 * 소리를 읽고 줄이는 일은 화면 실을 막지 않게 따로 한다. 상태(state)를 묻는 길과도 나누어, 줄이는 동안에도 막대가 멈추지 않는다.
 */
class Bridge(private val a: MainActivity, private val web: WebView, private val rec: RecClient, private val places: List<Place>) {
    private var page: JavaScriptReplyProxy? = null
    private val files = Executors.newSingleThreadExecutor()
    private val packs = Executors.newSingleThreadExecutor()
    private val asks = Executors.newSingleThreadExecutor()
    private val keep = Keep(File(a.filesDir, "keep")) { a.filesDir.usableSpace }
    private var closed = false

    fun attach() {
        val origins = places.map { it.origin }.toSet()
        WebViewCompat.addWebMessageListener(web, "NGNativeHost", origins) { view, msg, _, top, reply ->
            val at = view.url
            if (!top || at != null && at.startsWith("http") && !Places.inside(at, places)) return@addWebMessageListener
            page = reply
            val t = msg.data ?: return@addWebMessageListener
            if (t.length > 100_000) files.execute { take(t, reply) } else take(t, reply)
        }
        val js = a.assets.open("bridge.js").use { it.readBytes().toString(Charsets.UTF_8) }.replace("__OS__", "android") + "\n" + AFTER
        WebViewCompat.addDocumentStartJavaScript(web, js, origins)
    }

    fun close() { closed = true; page = null; files.shutdown(); packs.shutdown(); asks.shutdown() }

    /** 앱이 먼저 알리는 것. d 는 JSON 글 */
    fun tell(ev: String, d: String) = post(page, "{\"ev\":${JSONObject.quote(ev)},\"d\":$d}")

    private fun post(p: JavaScriptReplyProxy?, t: String) {
        if (p == null) return
        a.runOnUiThread { if (!closed) try { p.postMessage(t) } catch (e: RuntimeException) { } }
    }

    private inner class Ask(val p: JavaScriptReplyProxy, val id: String) {
        fun ok(r: String) = post(p, "{\"id\":$id,\"r\":$r}")
        fun ok(r: JSONObject = JSONObject()) = ok(r.toString())
        fun no(code: String, msg: String = "") = post(p, "{\"id\":$id,\"err\":${JSONObject.quote(code)},\"msg\":${JSONObject.quote(msg)}}")
        fun run(f: () -> String) {
            try { ok(f()) } catch (e: Fail) { no(e.code, e.message ?: "") } catch (e: GoneException) { no("gone", "이미 지운 자리") } catch (e: NoSuchRec) { no("gone", "없는 녹음") } catch (e: Exception) { no("err", e.javaClass.simpleName + ": " + e.message) }
        }
    }

    private fun take(t: String, p: JavaScriptReplyProxy) {
        val o = try { JSONObject(t) } catch (e: JSONException) { return }
        val m = o.optString("m")
        val id = when (val v = o.opt("id")) { is Number -> v.toString(); is String -> JSONObject.quote(v); else -> return }
        val q = Ask(p, id)
        val x = o.optJSONObject("a") ?: JSONObject()
        if (m == "save") { save(q, x); return }                                    // 큰 파일일 수 있어 읽어 낸 실에서 그대로 한다
        a.runOnUiThread { if (!closed) go(m, x, q) }
    }

    private fun go(m: String, x: JSONObject, q: Ask) {
        when (m) {
            "hello" -> {}
            "info" -> asks.execute { val w = Wrist.info(a); a.runOnUiThread { q.run { info(w).toString() } } }      // 워치를 묻는 일은 늦을 수 있어 화면 실 밖에서 한다
            "ask" -> when (x.optString("what")) {
                "mic" -> a.allow(Manifest.permission.RECORD_AUDIO) { q.ok(JSONObject().put("state", if (it) "ok" else "no")) }
                "notif" -> if (Build.VERSION.SDK_INT < 33) q.ok(JSONObject().put("state", if (notif() == "ok") "ok" else "no"))
                    else a.allow(Manifest.permission.POST_NOTIFICATIONS) { if (it) again(); q.ok(JSONObject().put("state", if (it && notif() == "ok") "ok" else "no")) }
                else -> q.no("err", "what")
            }
            "settings" -> q.run { a.startActivity(page(x.optString("what"))); "{}" }
            "start" -> start(x, q)
            "state", "plan", "stop", "list", "free", "drop", "mics" -> rec.run { q.run { rec.call(m, x) } }
            "read" -> files.execute { q.run {
                val off = x.getLong("off"); val b = Store.read(Recorder.dir(a), x.getString("rid"), off, x.getInt("len").coerceIn(0, READ_MAX))
                "{\"off\":$off,\"len\":${b.size / 2},\"b64\":\"${Base64.encodeToString(b, Base64.NO_WRAP)}\"}"
            } }
            "pack" -> packs.execute { q.run {
                val off = x.getLong("off"); val (n, b) = Packer.pack(Recorder.dir(a), x.getString("rid"), off, x.getInt("len").coerceIn(0, PACK_MAX), a.cacheDir)
                "{\"off\":$off,\"len\":$n,\"type\":\"${Packer.TYPE}\",\"b64\":\"${Base64.encodeToString(b, Base64.NO_WRAP)}\"}"
            } }
            // 자료의 사본. 녹음기를 거치지 않고, 읽기와 같은 줄에서 차례대로 쓴다
            "keep" -> files.execute { q.run { "{\"size\":${keep.put(x.getString("name"), x.getLong("off"), Base64.decode(x.optString("b64"), Base64.DEFAULT), x.optBoolean("end"))}}" } }
            "kept" -> files.execute { q.run {
                val off = x.getLong("off"); val p = keep.get(x.getString("name"), off, x.getInt("len"))
                "{\"at\":${p.at},\"size\":${p.size},\"off\":$off,\"len\":${p.b.size},\"b64\":\"${Base64.encodeToString(p.b, Base64.NO_WRAP)}\"}"
            } }
            "awake" -> { a.awake(x.optBoolean("on")); q.ok() }
            "open" -> { val u = x.optString("url"); if (Outside.open(a, u)) q.ok() else q.no("err", "열 수 없는 주소") }
            "share" -> {
                val text = listOf(x.optString("text"), x.optString("url")).filter { it != "" }.joinToString("\n")
                val i = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
                x.optString("title").let { if (it != "") i.putExtra(Intent.EXTRA_SUBJECT, it) }
                a.share(i) { if (it) q.ok() else q.no("cancel", "그만둠") }
            }
            else -> q.no("err", "없는 이름: $m")
        }
    }

    /** 허용이 없으면 먼저 묻고 켠다. 첫 녹음 때 알림 허용도 묻는데, 거절해도 녹음은 그대로 간다 */
    private fun start(x: JSONObject, q: Ask) = a.allow(Manifest.permission.RECORD_AUDIO) { ok ->
        if (!ok) { q.no("perm", "마이크를 허용하지 않음"); return@allow }
        if (!a.shown) { q.no("back", "앱이 화면에 없음"); return@allow }
        rec.run {
            q.run { rec.call("start", x) }
            a.runOnUiThread { if (!closed && Build.VERSION.SDK_INT >= 33 && a.never(Manifest.permission.POST_NOTIFICATIONS)) a.allow(Manifest.permission.POST_NOTIFICATIONS) { if (it) again() } }
        }
    }

    private fun again() = rec.run { try { rec.call("renote", JSONObject()) } catch (e: Fail) { } }

    private fun notif(): String {
        val nm = a.getSystemService(NotificationManager::class.java)
        val on = nm.areNotificationsEnabled() && (nm.getNotificationChannel(Notes.ALERT)?.importance ?: NotificationManager.IMPORTANCE_HIGH) != NotificationManager.IMPORTANCE_NONE
        return if (on) "ok" else if (Build.VERSION.SDK_INT >= 33 && a.askable(Manifest.permission.POST_NOTIFICATIONS)) "ask" else "no"
    }

    private fun info(watch: JSONObject?): JSONObject = JSONObject()
        .put("ver", BuildConfig.VERSION_NAME).put("build", BuildConfig.VERSION_CODE).put("os", "android").put("osVer", Build.VERSION.RELEASE).put("model", Build.MODEL)
        .put("mic", if (a.has(Manifest.permission.RECORD_AUDIO)) "ok" else if (a.askable(Manifest.permission.RECORD_AUDIO)) "ask" else "no")
        .put("notif", notif())
        // 설정 › 배터리에서 '제한됨'으로 둔 앱은 화면에서 사라지면 녹음 서비스가 꺼진다
        .put("bat", if (a.getSystemService(ActivityManager::class.java).isBackgroundRestricted) "limited" else "ok")
        .put("free", a.filesDir.usableSpace.takeIf { it > 0 })                     // 폰에 남은 저장 공간(바이트). 재지 못하면(0) 넣지 않는다
        .put("batFree", a.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(a.packageName))
        .put("watch", watch ?: JSONObject.NULL)
        .put("sdk", Build.VERSION.SDK_INT).put("web", WebViewCompat.getCurrentWebViewPackage(a)?.versionName ?: "")

    private fun page(what: String): Intent = when (what) {
        "notif" -> Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, a.packageName)
        else -> Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", a.packageName, null))      // 이 화면 안에 '배터리'가 있다(bat)
    }

    /** 파일로 저장하거나 다른 앱으로 보낸다 */
    private fun save(q: Ask, x: JSONObject) {
        val name = x.optString("name").map { if (it < ' ' || it in "/\\:*?\"<>|") '_' else it }.joinToString("").trim('.', ' ').take(100).ifEmpty { "파일" }
        val type = x.optString("type").substringBefore(';').ifEmpty { "application/octet-stream" }
        val f: File
        try {
            f = File(File(a.cacheDir, "share").apply { mkdirs() }, name)
            f.writeBytes(Base64.decode(x.getString("b64"), Base64.DEFAULT))
        } catch (e: Exception) { q.no("err", "파일을 만들지 못함: ${e.javaClass.simpleName}"); return }
        a.runOnUiThread {
            if (closed) return@runOnUiThread
            AlertDialog.Builder(a).setTitle(name).setItems(arrayOf("폰에 저장", "보내기")) { _, i ->
                if (i == 0) a.launch(Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, name)) { ok, d ->
                    val to = d?.data
                    if (!ok || to == null) q.no("cancel", "그만둠")
                    else Thread { q.run { (a.contentResolver.openOutputStream(to, "wt") ?: throw IOException("열지 못함")).use { o -> f.inputStream().use { it.copyTo(o) } }; f.delete(); "{\"how\":\"file\"}" } }.start()          // 자리를 고르는 사이에 웹 화면이 새로 열렸어도 저장은 끝낸다
                } else {
                    val u = FileProvider.getUriForFile(a, "${a.packageName}.files", f)
                    a.share(Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION).apply { clipData = ClipData.newRawUri(name, u) }) { if (it) q.ok("{\"how\":\"share\"}") else q.no("cancel", "그만둠") }
                }
            }.setOnCancelListener { q.no("cancel", "그만둠") }.show()
        }
    }

    companion object {
        const val READ_MAX = 480_000
        const val PACK_MAX = 16_000 * 600

        /**
         * 다리를 넣은 다음에 하는 일.
         *   - 문서가 열리자마자 한마디 보낸다. 앱은 이 말을 받아야 이 문서에 먼저 말을 걸 수 있다(끊김 소식).
         *   - 웹 화면이 save 를 쓰지 않고 파일 링크(blob:)를 눌러 내려받으려 하면 대신 save 로 넘긴다. 웹뷰는 그런 내려받기를 못 한다.
         */
        private val AFTER = """
(function (g) {
  if (g.top !== g || !g.NGNative) return;
  try { g.NGNativeHost.postMessage('{"id":0,"m":"hello"}'); } catch (e) { }
  g.document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[download]') : null;
    if (!a || e.defaultPrevented || !/^(blob|data):/.test(a.href)) return;
    e.preventDefault();
    fetch(a.href).then(function (r) { return r.blob(); }).then(function (b) {
      var f = new FileReader();
      f.onload = function () { var s = String(f.result); g.NGNative.call('save', { name: a.download, type: b.type, b64: s.slice(s.indexOf(',') + 1) }).catch(function () { }); };
      f.readAsDataURL(b);
    }).catch(function () { });
  });
})(window);
"""
    }
}
