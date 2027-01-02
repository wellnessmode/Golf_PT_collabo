package kr.nationalgym.pt

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.app.PendingIntent
import android.content.ActivityNotFoundException
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.ConnectivityManager
import android.net.Network
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.Message
import android.os.SystemClock
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.JsPromptResult
import android.webkit.JsResult
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.SslErrorHandler
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import android.window.OnBackInvokedDispatcher
import androidx.core.content.ContextCompat
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewFeature
import java.io.File

/** 화면 하나, 웹뷰 하나. 웹 앱(pt/)을 그대로 띄운다. 녹음은 여기서 하지 않는다(Recorder) */
class MainActivity : Activity() {
    private lateinit var root: FrameLayout
    private lateinit var rec: RecClient
    private var web: WebView? = null
    private var bridge: Bridge? = null
    private var cover: View? = null                                  // 웹 화면 대신 보이는 안내(인터넷 없음 따위)
    private var url = Places.HOME                                    // 다시 열 때 갈 곳
    private var places: List<Place> = Places.LIVE
    private var failed = false                                       // 이번에 연 문서가 오류로 끝났는가(인터넷 없음 따위)
    private var wrong = false                                        // 문서는 열렸는데 우리 웹 앱이 아니다(서버의 오류 글)
    private var fresh = true                                         // 첫 문서가 아직 열리지 않았다(그 앞의 기록은 버린다)
    private val gone = ArrayDeque<Long>()                            // 웹뷰가 죽은 때들
    private val main = Handler(Looper.getMainLooper())

    private val news = { rec.renew() }                               // 워치에 대해 아는 것이 달라졌다. 웹 화면은 state 소식을 받고 info 를 다시 물으면 된다

    /** 화면에 보이는가(허용을 묻는 창이 위에 떠 있어도 보이는 것으로 친다) */
    var shown = false; private set

    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        if (Build.VERSION.SDK_INT < 35) @Suppress("DEPRECATION") { window.statusBarColor = Color.TRANSPARENT; window.navigationBarColor = Color.TRANSPARENT }
        window.isNavigationBarContrastEnforced = false
        root = FrameLayout(this).apply { setBackgroundColor(BG) }
        // 상태 표시줄 · 아래 막대 · 자판이 웹 화면을 가리지 않게 그만큼 안으로 들인다. 웹뷰에는 '가린 곳 없음'으로 알려 두 번 비우지 않게 한다.
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, i ->
            val types = WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime()
            val b = i.getInsets(types)
            v.setPadding(b.left, b.top, b.right, b.bottom)
            WindowInsetsCompat.Builder(i).setInsets(types, Insets.NONE).build()
        }
        setContentView(root)
        WindowCompat.getInsetsController(window, root).apply { isAppearanceLightStatusBars = false; isAppearanceLightNavigationBars = false }
        if (Build.VERSION.SDK_INT >= 33) onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT) { back() }

        rec = RecClient(this) { ev, d -> bridge?.tell(ev, d) }
        Wrist.news = news; Wrist.look(this)
        File(cacheDir, "share").listFiles()?.forEach { if (System.currentTimeMillis() - it.lastModified() > 86_400_000) it.delete() }
        saved?.getString("saveFile")?.let { val no = saved.getInt("saveNo"); saving = no to it; code = maxOf(code, no + 1) }
        url = saved?.getString("url") ?: Variant.startUrl(this, intent) ?: Variant.last(this) ?: Places.HOME       // 폰이 화면 쪽을 꺼 두었다가 다시 열 때는 보던 곳으로
        places = Variant.places(url)
        if (!Places.inside(url, places)) url = Places.HOME
        Variant.note { "screen open saved=${saved != null} at=$url" }
        build()
        getSystemService(ConnectivityManager::class.java).registerDefaultNetworkCallback(net, main)
    }

    override fun onNewIntent(i: Intent) {
        super.onNewIntent(i)
        val u = Variant.startUrl(this, i) ?: return                  // 시험판에서만 값이 있다
        url = u; places = Variant.places(u); build()
    }

    override fun onSaveInstanceState(o: Bundle) {
        super.onSaveInstanceState(o)
        Variant.note { "screen save told=$url web=${web?.url}" }
        o.putString("url", here())
        saving?.let { o.putInt("saveNo", it.first); o.putString("saveFile", it.second) }
    }

    /** 웹 화면이 지금 있는 곳 */
    private fun here(): String { web?.url?.let { if (Places.inside(it, places)) url = it }; return url }
    override fun onStart() { super.onStart(); shown = true; rec.front(true); bridge?.tell("front", "{\"on\":true}"); if (web == null) build() }          // 안내(웹뷰를 업데이트하세요 따위)를 보고 나갔다가 돌아왔으면 다시 해 본다
    override fun onStop() { super.onStop(); shown = false; rec.front(false); bridge?.tell("front", "{\"on\":false}") }

    override fun onDestroy() {
        getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(net)
        if (Wrist.news === news) Wrist.news = null
        rec.close(); tear()
        super.onDestroy()
    }

    // ---- 웹뷰 ----

    private fun tear() {
        bridge?.close(); bridge = null
        web?.let { root.removeView(it); it.destroy() }
        web = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun build() {
        tear(); uncover()
        val w = try { WebView(this) } catch (e: RuntimeException) { null }                       // 폰의 웹뷰가 꺼져 있거나 바꾸는 중
        if (w == null || !WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) || !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            w?.destroy()
            cover("Android System WebView 를 업데이트하세요", "이 앱의 화면을 여는 데 필요합니다. Play 스토어에서 업데이트한 뒤 다시 여세요.", "Play 스토어 열기") {
                Outside.open(this, "https://play.google.com/store/apps/details?id=com.google.android.webview")
            }
            return
        }
        web = w; fresh = true; failed = false
        w.setBackgroundColor(BG)
        w.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            setGeolocationEnabled(false)
            mediaPlaybackRequiresUserGesture = false                 // 끊김 알림 소리를 웹 화면이 스스로 낼 수 있게
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setSupportMultipleWindows(true)                          // target=_blank 를 onCreateWindow 로 받아 브라우저로 넘긴다
            textZoom = 100                                           // 브라우저에서 보던 글자 크기 그대로
            userAgentString = "$userAgentString NGPT/${BuildConfig.VERSION_NAME}"
        }
        if (Variant.inspect(this)) WebView.setWebContentsDebuggingEnabled(true)
        // 화면에 보이지 않아도 웹 화면의 프로세스를 앱만큼 중요하게 둔다. 돌아왔을 때 처음부터 다시 열리지 않게.
        // (보이지 않는 동안 웹 화면의 시계는 웹뷰가 따로 재운다. 녹음은 그것과 상관없이 이어진다)
        w.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
        w.webViewClient = client
        w.webChromeClient = chrome
        w.setDownloadListener { u, _, _, _, _ -> if (u.startsWith("http")) Outside.open(this, u) }
        bridge = Bridge(this, w, rec, places).also { it.attach() }
        root.addView(w, 0, FrameLayout.LayoutParams(-1, -1))
        ViewCompat.requestApplyInsets(root)
        w.loadUrl(url)
    }

    private val client = object : WebViewClient() {
        override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
            val u = r.url.toString()
            if (Places.inside(u, places)) return false
            if (!r.isForMainFrame && (u.startsWith("http") || u.startsWith("about:") || u.startsWith("blob:"))) return false
            if (r.isForMainFrame || r.hasGesture()) Outside.open(this@MainActivity, u)
            return true
        }

        override fun onPageStarted(v: WebView, u: String, icon: android.graphics.Bitmap?) {
            failed = false
            // 위에서 걸러지지 않은 길(양식 보내기 따위)로 밖에 나가려 하면 멈춘다
            if (u.startsWith("http") && !Places.inside(u, places)) { v.stopLoading(); Outside.open(this@MainActivity, u); if (v.canGoBack()) v.goBack() else v.loadUrl(url) }
        }

        override fun doUpdateVisitedHistory(v: WebView, u: String, again: Boolean) { if (Places.inside(u, places)) { url = u; Variant.went(this@MainActivity, u) } }

        override fun onPageFinished(v: WebView, u: String) { if (!failed && u != "about:blank") judge(v, true) }

        override fun onReceivedError(v: WebView, r: WebResourceRequest, e: WebResourceError) {
            if (!r.isForMainFrame) return
            Log.w("ngpt", "page error ${e.errorCode} ${e.description}")
            failed = true; offline()
        }

        override fun onReceivedHttpError(v: WebView, r: WebResourceRequest, x: WebResourceResponse) {
            if (!r.isForMainFrame || x.statusCode < 400) return
            Log.w("ngpt", "page http ${x.statusCode}")
            trouble(); main.postDelayed({ judge(v, false) }, 1_500)
        }

        override fun onReceivedSslError(v: WebView, h: SslErrorHandler, e: android.net.http.SslError) { h.cancel(); if (e.url == v.url || fresh) { failed = true; offline() } }

        /** 웹 화면을 그리는 프로세스가 죽었다(메모리 부족 따위). 새 웹뷰로 바꾼다. 녹음은 다른 프로세스에서 이어지고 있다 */
        override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean {
            Log.w("ngpt", "renderer gone crash=${d.didCrash()}")
            if (v !== web) { v.destroy(); return true }
            Variant.note { "screen gone told=$url web=${v.url}" }
            here(); tear()
            val t = SystemClock.elapsedRealtime()
            gone.addLast(t); while (gone.isNotEmpty() && t - gone.first() > 60_000) gone.removeFirst()
            if (gone.size > 3) trouble { gone.clear(); build() }
            else main.postDelayed({ if (!isDestroyed && web == null) build() }, if (shown) 0 else 2_000)
            return true
        }
    }

    /**
     * 우리 웹 앱이 정말로 열렸는지 그 표(window.NG)로 본다. 서버가 오류를 답해도 그 글이 보통 문서처럼 열리고 '다 열림'까지 온다.
     * 거꾸로 오류 답이 왔어도 서비스 워커가 둔 사본으로 잘 열리기도 한다. 다리(NGNative)는 오류 글에도 들어가 있어 표가 되지 못한다.
     * done: 문서가 다 열린 뒤인가. 그 앞이면 표가 아직 없을 수 있으므로 있을 때만 안내를 걷는다.
     */
    private fun judge(v: WebView, done: Boolean) = v.evaluateJavascript("!!window.NG") { r ->
        if (v !== web || failed) return@evaluateJavascript
        if (r == "true") { wrong = false; if (fresh) { fresh = false; v.clearHistory() }; uncover() } else if (done && !(wrong && cover != null)) trouble()
    }
    private fun trouble(again: () -> Unit = ::reload) { wrong = true; cover("화면을 열지 못했습니다", "잠시 뒤에 다시 시도하세요.", "다시 시도", again) }
    private fun offline() = cover("인터넷 연결을 확인하세요", "와이파이나 데이터를 켠 뒤 다시 시도하세요.", "다시 시도") { reload() }
    private fun reload() { failed = false; web?.loadUrl(url) ?: build() }
    private val net = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(n: Network) { if (stuck()) main.postDelayed({ if (stuck() && !isDestroyed) reload() }, 1_000) }
        private fun stuck() = cover != null && web != null && (failed || wrong)
    }

    private val chrome = object : WebChromeClient() {
        override fun onPermissionRequest(q: PermissionRequest) {
            val need = q.resources.mapNotNull { when (it) { PermissionRequest.RESOURCE_VIDEO_CAPTURE -> Manifest.permission.CAMERA; PermissionRequest.RESOURCE_AUDIO_CAPTURE -> Manifest.permission.RECORD_AUDIO; else -> null } }
            if (need.isEmpty() || need.size != q.resources.size || places.none { it.origin == q.origin.toString().trimEnd('/') }) { q.deny(); return }
            var i = 0
            fun next(): Unit = if (i >= need.size) q.grant(q.resources) else allow(need[i++]) { if (it) next() else q.deny() }
            next()
        }

        override fun onShowFileChooser(v: WebView, done: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
            val types = p.acceptTypes.flatMap { it.split(',') }.map { it.trim().lowercase() }.filter { it != "" }
            val i = Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE)
            // .csv 나 .json 은 폰마다 종류 이름이 달라 걸러 보이면 파일이 회색이 되기도 한다. 그림 · 영상만 거르고 나머지는 모두 보인다.
            if (types.isNotEmpty() && types.all { it.startsWith("image/") || it.startsWith("video/") }) {
                i.type = if (types.all { it.startsWith("image/") }) "image/*" else if (types.all { it.startsWith("video/") }) "video/*" else "*/*"
                if (i.type == "*/*") i.putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("image/*", "video/*"))
            } else i.type = "*/*"
            if (p.mode == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
            launch(i) { ok, d ->
                val many = d?.clipData?.let { c -> (0 until c.itemCount).mapNotNull { c.getItemAt(it).uri } } ?: listOfNotNull(d?.data)
                done.onReceiveValue(if (ok && many.isNotEmpty()) many.toTypedArray() else null)
            }
            return true
        }

        override fun onCreateWindow(v: WebView, dialog: Boolean, gesture: Boolean, r: Message): Boolean {
            // 새 창의 주소는 창을 만들어 줘야 알 수 있다. 보이지 않는 웹뷰로 주소만 받고 브라우저로 연다.
            val t = WebView(this@MainActivity)
            var used = false
            fun take(u: String) { if (used || u == "about:blank") return; used = true; Outside.open(this@MainActivity, u); main.post { t.destroy() } }
            t.webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(w: WebView, q: WebResourceRequest): Boolean { take(q.url.toString()); return true }
                override fun onPageStarted(w: WebView, u: String, icon: android.graphics.Bitmap?) { if (u != "about:blank") { w.stopLoading(); take(u) } }
            }
            (r.obj as WebView.WebViewTransport).webView = t
            r.sendToTarget()
            return true
        }

        override fun onJsAlert(v: WebView, u: String, m: String, r: JsResult) = dialog(m, r, false)
        override fun onJsConfirm(v: WebView, u: String, m: String, r: JsResult) = dialog(m, r, true)
        override fun onJsPrompt(v: WebView, u: String, m: String, def: String?, r: JsPromptResult): Boolean {
            val e = EditText(this@MainActivity).apply { setText(def ?: "") }
            AlertDialog.Builder(this@MainActivity).setMessage(m).setView(e).setPositiveButton("확인") { _, _ -> r.confirm(e.text.toString()) }.setNegativeButton("취소") { _, _ -> r.cancel() }.setOnCancelListener { r.cancel() }.show()
            return true
        }
        private fun dialog(m: String, r: JsResult, two: Boolean): Boolean {
            val b = AlertDialog.Builder(this@MainActivity).setMessage(m).setPositiveButton("확인") { _, _ -> r.confirm() }.setOnCancelListener { r.cancel() }
            if (two) b.setNegativeButton("취소") { _, _ -> r.cancel() }
            b.show()
            return true
        }
    }

    // ---- 안내 화면 ----

    private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    private fun cover(title: String, text: String, button: String, act: () -> Unit) {
        uncover()
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER; setBackgroundColor(BG); setPadding(dp(28), dp(28), dp(28), dp(28)); isClickable = true }
        box.addView(TextView(this).apply { this.text = title; textSize = 20f; setTextColor(0xFFF4F4F1.toInt()); gravity = Gravity.CENTER; typeface = android.graphics.Typeface.DEFAULT_BOLD })
        box.addView(TextView(this).apply { this.text = text; textSize = 15f; setTextColor(0xFFB4B4AE.toInt()); gravity = Gravity.CENTER; setPadding(0, dp(10), 0, dp(24)) })
        box.addView(Button(this).apply {
            this.text = button; textSize = 16f; isAllCaps = false; setTextColor(0xFF0A0A0B.toInt()); stateListAnimator = null
            background = android.graphics.drawable.GradientDrawable().apply { setColor(0xFFFF6B00.toInt()); cornerRadius = dp(12).toFloat() }
            setPadding(dp(28), dp(12), dp(28), dp(12)); setOnClickListener { act() }
        }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        root.addView(box, FrameLayout.LayoutParams(-1, -1))
        cover = box
        web?.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS      // 안내에 가려진 글(서버의 오류 글 따위)을 화면 읽기(TalkBack)가 읽지 않게
    }
    private fun uncover() { cover?.let { root.removeView(it) }; cover = null; web?.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_AUTO }

    // ---- 뒤로 ----

    @SuppressLint("GestureBackNavigation")
    @Deprecated("안드로이드 12까지만 불린다. 13부터는 위의 OnBackInvokedDispatcher 가 받는다")
    override fun onBackPressed() = back()
    private fun back() {
        val w = web
        if (cover == null && w != null && w.canGoBack()) w.goBack() else moveTaskToBack(true)      // 맨 앞이면 앱을 끄지 않고 뒤로 보낸다
    }

    // ---- 허용 묻기, 다른 앱 불러 결과 받기 ----

    private val results = HashMap<Int, (Boolean, Intent?) -> Unit>()
    private var code = 100
    fun launch(i: Intent, done: (Boolean, Intent?) -> Unit) {
        val c = code++
        results[c] = done
        try { startActivityForResult(i, c) } catch (e: ActivityNotFoundException) { results.remove(c); done(false, null) }
    }
    @Deprecated("androidx.activity 를 쓰지 않으려고 옛 길을 쓴다")
    override fun onActivityResult(c: Int, r: Int, d: Intent?) {
        results.remove(c)?.let { it(r == RESULT_OK, d); return }
        val (no, path) = saving ?: return
        if (no != c) return
        // 저장할 자리를 고르는 사이에 폰이 앱을 껐다. 웹 화면도 새것이라 답할 곳이 없으므로, 여기서 저장을 마치고 말로 알린다
        saving = null
        val to = d?.data?.takeIf { r == RESULT_OK } ?: return
        Thread {
            val ok = try { Outside.write(this, File(path), to); true } catch (e: Exception) { Log.w("ngpt", "save", e); false }
            Variant.note { "save late ok=$ok" }
            main.post { Toast.makeText(applicationContext, if (ok) "저장했습니다." else "저장하지 못했습니다. 다시 내보내세요.", if (ok) Toast.LENGTH_SHORT else Toast.LENGTH_LONG).show() }
        }.start()
    }

    /** 저장할 자리를 고르는 창이 떠 있는 동안: 그 창의 번호와 저장할 파일 */
    private var saving: Pair<Int, String>? = null
    fun place(i: Intent, f: File, done: (Uri?) -> Unit) { saving = code to f.path; launch(i) { ok, d -> saving = null; done(d?.data?.takeIf { ok }) } }

    private val prefs by lazy { getSharedPreferences("app", MODE_PRIVATE) }
    private val asks = ArrayDeque<Pair<String, (Boolean) -> Unit>>()
    private var askAt = 0L
    private var refused = false                                      // 묻기 전에 이미 한 번 거절한 적이 있는가
    fun has(p: String) = (checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED).also { if (it) shut(p, false) }
    /** 아직 한 번도 묻지 않았는가 */
    fun never(p: String) = !has(p) && !prefs.getBoolean("asked:$p", false)
    /** 물으면 창이 뜨는가. 두 번 거절했거나 폰 설정에서 꺼 두면 뜨지 않는데, 폰이 알려 주지 않아 물어본 결과로 안다('이번만 허용'이 끝난 것과 헷갈리지 않게) */
    fun askable(p: String) = !has(p) && !prefs.getBoolean("shut:$p", false)
    @SuppressLint("ApplySharedPref")                                 // 허용을 거두면 폰이 앱을 곧바로 끄므로 적힌 것을 보고 나서 답한다
    private fun shut(p: String, on: Boolean) { if (prefs.getBoolean("shut:$p", false) != on) prefs.edit().putBoolean("shut:$p", on).commit() }

    /** 허용을 묻는다. 창은 한 번에 하나만 뜨므로 줄을 세운다 */
    fun allow(p: String, done: (Boolean) -> Unit) {
        if (has(p)) { done(true); return }
        asks.addLast(p to done)
        if (asks.size == 1) request()
    }
    private fun request() {
        while (asks.isNotEmpty() && has(asks.first().first)) asks.removeFirst().second(true)
        val p = asks.firstOrNull()?.first ?: return
        prefs.edit().putBoolean("asked:$p", true).apply()
        askAt = SystemClock.elapsedRealtime(); refused = shouldShowRequestPermissionRationale(p)
        requestPermissions(arrayOf(p), 1)
    }
    override fun onRequestPermissionsResult(c: Int, p: Array<out String>, r: IntArray) {
        val q = asks.removeFirstOrNull() ?: return
        val ok = has(q.first)
        // 두 번째로 거절했거나, 창이 뜨지도 않고 거절되었다(사람이 창을 읽고 닫는 데는 이보다 오래 걸린다). 빈 답은 묻다가 취소된 것이다
        if (!ok && r.isNotEmpty()) shut(q.first, !shouldShowRequestPermissionRationale(q.first) && (refused || SystemClock.elapsedRealtime() - askAt < 1_500))
        q.second(ok)
        request()
    }

    fun awake(on: Boolean) { if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }

    /**
     * 공유 창. 앱을 골랐거나 복사했으면 true, 그냥 닫았으면 false.
     * 복사한 것은 안드로이드 15부터는 앱을 고른 것과 같은 길로 알려 주고, 12~14 는 창이 '잘 끝남'으로 닫힌다. 그 앞의 판은 알 길이 없다.
     */
    fun share(i: Intent, done: (Boolean) -> Unit) {
        val act = "$packageName.CHOSEN"
        var chosen = false
        val r = object : BroadcastReceiver() { override fun onReceive(c: Context, x: Intent) { chosen = true } }
        ContextCompat.registerReceiver(this, r, IntentFilter(act), ContextCompat.RECEIVER_NOT_EXPORTED)
        val pi = PendingIntent.getBroadcast(this, 7, Intent(act).setPackage(packageName), PendingIntent.FLAG_UPDATE_CURRENT or if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
        launch(Intent.createChooser(i, null, pi.intentSender)) { ok, _ -> main.postDelayed({ try { unregisterReceiver(r) } catch (e: IllegalArgumentException) { }; done(chosen || ok && Build.VERSION.SDK_INT in 31..34) }, 700) }
    }

    companion object { private const val BG = 0xFF0A0A0B.toInt() }
}
