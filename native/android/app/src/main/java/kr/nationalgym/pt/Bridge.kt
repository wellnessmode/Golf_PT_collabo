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
    private val keep = Keep(File(a.filesDir, "keep")) { a.filesDir.usableSpace }
    private val parts = Parts(File(a.cacheDir, "save"), File(a.cacheDir, "share")) { a.cacheDir.usableSpace }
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

    fun close() { closed = true; page = null; files.shutdown(); packs.shutdown() }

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
        fun run(f: () -> String?) {
            try { f()?.let { ok(it) } } catch (e: Fail) { no(e.code, e.message ?: "") } catch (e: GoneException) { no("gone", "이미 지운 자리") } catch (e: NoSuchRec) { no("gone", "없는 녹음") }
            catch (e: Exception) { no("err", e.javaClass.simpleName + ": " + e.message) } catch (e: OutOfMemoryError) { no("err", "메모리가 모자람") }
        }
    }

    private fun take(t: String, p: JavaScriptReplyProxy) {
        val o = try { JSONObject(t) } catch (e: JSONException) { return } catch (e: OutOfMemoryError) {
            ID.find(t.take(40))?.let { Ask(p, it.groupValues[1]).no("err", "한 번에 받기에 너무 큼") }; return     // 폰의 메모리보다 큰 말. 앱이 꺼지지 않게 답만 한다
        }
        val m = o.optString("m")
        val id = when (val v = o.opt("id")) { is Number -> v.toString(); is String -> JSONObject.quote(v); else -> return }
        val q = Ask(p, id)
        val x = o.optJSONObject("a") ?: JSONObject()
        if (m == "save") { files.execute { save(q, x) }; return }
        a.runOnUiThread { if (!closed) go(m, x, q) }
    }

    private fun go(m: String, x: JSONObject, q: Ask) {
        when (m) {
            "hello" -> {}
            "info" -> q.run { Wrist.fill(a, info()).toString() }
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
        if (!a.shown) { q.no("back", "앱이 화면에 없음"); rec.run { try { rec.call("missed", x) } catch (e: Fail) { } }; return@allow }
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

    private fun info(): JSONObject = JSONObject()
        .put("ver", BuildConfig.VERSION_NAME).put("build", BuildConfig.VERSION_CODE).put("os", "android").put("osVer", Build.VERSION.RELEASE).put("model", Build.MODEL)
        .put("mic", if (a.has(Manifest.permission.RECORD_AUDIO)) "ok" else if (a.askable(Manifest.permission.RECORD_AUDIO)) "ask" else "no")
        .put("notif", notif())
        // 설정 › 배터리에서 '제한됨'으로 둔 앱은 화면에서 사라지면 녹음 서비스가 꺼진다
        .put("bat", if (a.getSystemService(ActivityManager::class.java).isBackgroundRestricted) "limited" else "ok")
        .put("free", a.filesDir.usableSpace.takeIf { it > 0 })                     // 폰에 남은 저장 공간(바이트). 재지 못하면(0) 넣지 않는다
        .put("batFree", a.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(a.packageName))
        .put("sdk", Build.VERSION.SDK_INT).put("web", WebViewCompat.getCurrentWebViewPackage(a)?.versionName ?: "")

    private fun page(what: String): Intent = when (what) {
        "notif" -> Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, a.packageName)
        else -> Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", a.packageName, null))      // 이 화면 안에 '배터리'가 있다(bat)
    }

    /**
     * 파일로 저장하거나 다른 앱으로 보낸다. 큰 파일은 토막으로 나뉘어 차례로 온다: 토막마다 지금까지 모은 크기를 답하고, end 가 붙은 것이 오면 창을 연다.
     * end 라는 이름이 아예 없으면 한 번에 다 온 것이다.
     */
    private fun save(q: Ask, x: JSONObject) = q.run {
        val size = parts.put(if (x.has("end")) x.getLong("off") else 0, Base64.decode(x.getString("b64"), Base64.DEFAULT))
        if (x.has("end") && !x.getBoolean("end")) "{\"size\":$size}"
        else { val f = parts.done(x.optString("name")); a.runOnUiThread { give(q, f, x.optString("type").substringBefore(';').ifEmpty { "application/octet-stream" }) }; null }
    }

    /** 다 모은 파일을 어떻게 할지 묻는다 */
    private fun give(q: Ask, f: File, type: String) {
        if (closed) return
        AlertDialog.Builder(a).setTitle(f.name).setItems(arrayOf("폰에 저장", "보내기")) { _, i ->
            if (i == 0) a.place(Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, f.name), f) { to ->
                if (to == null) q.no("cancel", "그만둠")
                else Thread { q.run { Outside.write(a, f, to); "{\"how\":\"file\"}" } }.start()          // 자리를 고르는 사이에 웹 화면이 새로 열렸어도 저장은 끝낸다
            } else {
                val u = FileProvider.getUriForFile(a, "${a.packageName}.files", f)
                a.share(Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION).apply { clipData = ClipData.newRawUri(f.name, u) }) { if (it) q.ok("{\"how\":\"share\"}") else q.no("cancel", "그만둠") }
            }
        }.setOnCancelListener { q.no("cancel", "그만둠") }.show()
    }

    companion object {
        const val READ_MAX = 480_000
        const val PACK_MAX = 16_000 * 600
        private val ID = Regex("^\\{\"id\":(\\d+),")

        /**
         * 다리를 넣은 다음에 하는 일.
         *   - 문서가 열리자마자 한마디 보낸다. 앱은 이 말을 받아야 이 문서에 먼저 말을 걸 수 있다(끊김 소식).
         *   - 웹 화면이 save 를 쓰지 않고 파일 링크(blob:)를 눌러 내려받으려 하면 대신 save 로 나누어 넘긴다. 웹뷰는 그런 내려받기를 못 한다.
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
      var off = 0;
      (function next() {
        var f = new FileReader(), to = Math.min(off + 786432, b.size);
        f.onload = function () {
          g.NGNative.call('save', { name: a.download, type: b.type, off: off, b64: String(f.result).replace(/^[^,]*,?/, ''), end: to >= b.size }).then(function () { off = to; if (to < b.size) next(); }).catch(function () { });
        };
        f.readAsDataURL(b.slice(off, to));
      })();
    }).catch(function () { });
  });
})(window);
"""
    }
}
