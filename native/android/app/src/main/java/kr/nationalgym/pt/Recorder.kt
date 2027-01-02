package kr.nationalgym.pt

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.media.AudioRecordingConfiguration
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.Looper
import android.os.Parcel
import android.os.PowerManager
import android.os.Process
import android.os.RemoteException
import android.os.SystemClock
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.CountDownLatch
import java.util.concurrent.ExecutionException
import java.util.concurrent.FutureTask
import java.util.concurrent.TimeUnit

/** 녹음기(:rec 프로세스). Engine 을 마이크 · 앞면 서비스 · 알림에 이어 준다 */
object Recorder {
    private const val TAG = "ngpt"
    private lateinit var app: Context
    private lateinit var h: Handler
    private lateinit var store: Store
    private lateinit var engine: Engine
    private lateinit var am: AudioManager
    private lateinit var notes: Notes
    private lateinit var alerts: Alerts
    private lateinit var lock: PowerManager.WakeLock
    private val ready = CountDownLatch(1)
    private val startLock = Any()

    @Volatile private var service: RecService? = null
    @Volatile private var gate: CountDownLatch? = null
    @Volatile private var upError = ""
    @Volatile private var visible = false                    // 앱이 화면에 보이는가
    private var ear: IBinder? = null                         // 화면 쪽 프로세스에서 소식을 듣는 귀
    private var armedAt = 0L
    private var alertAt = 0L
    private var tellAt = 0L

    /** 녹음하는 동안 1초마다, 그리고 상태가 바뀔 때 녹음 실에서 불린다. 워치로 보내는 쪽이 여기에 붙는다(changed 가 true 면 바뀐 것). 오래 붙들지 않는다 */
    val watchers = CopyOnWriteArrayList<(s: Snap, changed: Boolean) -> Unit>()

    private object Phone : Clock {
        override fun wall() = System.currentTimeMillis()
        override fun mono() = SystemClock.elapsedRealtime()
    }

    fun dir(c: Context) = File(c.noBackupFilesDir, "rec")

    fun init(c: Context) {
        app = c.applicationContext
        am = app.getSystemService(AudioManager::class.java)
        notes = Notes(app)
        alerts = Alerts({ k, n, s -> notes.alert(k, n, s) }, { k -> notes.clear(k) })
        lock = app.getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ngpt:rec").apply { setReferenceCounted(false) }
        val t = HandlerThread("rec", Process.THREAD_PRIORITY_URGENT_AUDIO).apply { start() }
        h = Handler(t.looper)
        h.post {
            store = Store(dir(app))
            store.purge(System.currentTimeMillis())
            engine = Engine(store, Phone, { mic -> Variant.source(mic) ?: MicSource.open(app, am, h, mic) }, { app.noBackupFilesDir.usableSpace }) { changed(it) }
            engine.recall()
            plan()
            val wrist = Wrist(app); watchers.add(wrist); wrist.woke(engine.snap)
            ready.countDown()
        }
        // 마이크를 다시 잡을 만한 일이 생기면 기다리지 않고 바로 해 본다
        if (Build.VERSION.SDK_INT >= 31) am.addOnModeChangedListener({ h.post(it) }) { kick(false) }
        am.registerAudioRecordingCallback(object : AudioManager.AudioRecordingCallback() {
            override fun onRecordingConfigChanged(configs: MutableList<AudioRecordingConfiguration>?) = kick(false)
        }, h)
        am.registerAudioDeviceCallback(object : AudioDeviceCallback() {
            override fun onAudioDevicesAdded(added: Array<out AudioDeviceInfo>?) = kick(false)
        }, h)
    }

    private fun kick(takeBack: Boolean) { if (ready.count == 0L) engine.kick(takeBack) }

    /** 녹음 실에서 하고 답을 기다린다 */
    private fun <T> on(f: () -> T): T {
        ready.await(10, TimeUnit.SECONDS)
        if (Looper.myLooper() == h.looper) return f()
        val t = FutureTask(f)
        h.post(t)
        try { return t.get(10, TimeUnit.SECONDS) } catch (e: ExecutionException) { throw e.cause ?: e }
    }

    private val loop = object : Runnable {
        override fun run() {
            val wait = engine.step()
            val s = engine.snap
            if (!s.on) return
            val m = SystemClock.elapsedRealtime()
            if (m - alertAt >= 500) { alertAt = m; alerts.tick(s, m, visible) }
            // 앱을 보고 있는데도 폰이 마이크를 막아 두고 있다. 안드로이드 14는 '제한됨'이던 앱이 화면에 돌아오는 그 순간에 뒤늦게 막고, 다시 풀어 주지 않는다.
            // 앱을 연 뒤, 그리고 새로 막힐 때마다 한 번만 새로 열어 본다(빠른 설정에서 마이크 사용을 꺼 두었으면, 새로 열 때마다 폰이 켜겠느냐고 묻는 창을 띄운다)
            if (visible && s.cut == "perm" && s.cutAt != reopened && m - shownAt >= 1_500 && s.now - s.cutAt >= 1_000) { reopened = s.cutAt; engine.kick(true) }
            if (m - tellAt >= 1_000) { tellAt = m; tell(s, false) }
            if (m - armedAt >= 30_000) { armedAt = m; Watchdog.arm(app) }
            h.postDelayed(this, wait)
        }
    }

    private fun tell(s: Snap, changed: Boolean) { for (w in watchers) try { w(s, changed) } catch (e: RuntimeException) { Log.w(TAG, "watcher", e) } }

    /** 켜짐 · 꺼짐 · 끊김 · 이어짐 · 마이크 바뀜(녹음 실) */
    private fun changed(s: Snap) {
        Log.i(TAG, "state on=${s.on} rid=${s.rid} cut='${s.cut}' end='${s.end}' total=${s.total} marks=${s.marks.size} mic='${s.label}' gap=${s.gap}")
        send("state", json(s))
        tell(s, true)
        alerts.tick(s, SystemClock.elapsedRealtime(), visible)
        if (s.on) {
            told = false
            notes.ongoing(service, s)
            if (!lock.isHeld || lockTill != s.until) { lockTill = s.until; lock.acquire((s.until - s.now).coerceAtLeast(0) + 60_000) }
        } else {
            if (!visible) told = true                          // 저절로 꺼졌다는 알림은 방금 alerts 가 냈다
            h.removeCallbacks(loop)
            Watchdog.disarm(app)
            service?.let { service = null; it.done() }         // 곧바로 다시 켜면 새 서비스를 세우도록 먼저 비운다
            if (lock.isHeld) lock.release()
            plan()
        }
    }
    private var lockTill = 0L
    private var asked = ""
    private var reopened = 0L                                // 앱을 보고 있는 동안 막힌 마이크를 새로 열어 본 끊김(cutAt)
    private var shownAt = 0L                                 // 앱이 화면에 나타난 때

    // ---- 다리에서 부르는 것(바인더 실) ----

    fun start(rid: String, startAt: Long, endAt: Long, until: Long, mic: String, again: Boolean): Snap = synchronized(startLock) {
        if (!Store.RID.matches(rid)) throw Fail("err", "rid")
        if (app.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) throw Fail("perm", "마이크를 허용하지 않음")
        if (!visible) { missed(rid); throw Fail("back", "앱이 화면에 없음") }
        ready.await(10, TimeUnit.SECONDS)
        if (engine.snap.on && engine.snap.rid != rid) on { engine.stop("user") }      // 다른 수업이 켜져 있으면 끄고(소리는 남는다) 새로 켠다
        if (!engine.snap.on || mic != asked || again) { asked = mic; Mics.choice.forget() }      // 새로 켜거나 마이크를 새로 골랐으면, 앞서 켜지지 않던 마이크도 다시 써 본다
        if (service == null) {
            // 앞면 서비스를 먼저 세운다. 이것이 있어야 화면을 끄거나 다른 앱으로 가도 마이크를 쓸 수 있다.
            val g = CountDownLatch(1); gate = g; upError = ""
            try { app.startForegroundService(Intent(app, RecService::class.java).setAction(RecService.START)) } catch (e: RuntimeException) { missed(rid); throw Fail("back", "서비스를 켜지 못함: ${e.javaClass.simpleName}") }
            g.await(8, TimeUnit.SECONDS)
            if (service == null) { missed(rid); throw Fail("back", "서비스를 켜지 못함: $upError") }
        }
        try {
            on { h.removeCallbacks(loop); engine.start(rid, startAt, endAt, until, mic, again); h.post(loop); h.post { plan() } }
        } catch (e: SourceError) {
            if (!engine.snap.on) service?.let { service = null; it.done() }
            throw Fail(e.why, e.message ?: "")
        }
        // 첫 소리가 오거나 막혀 있는 것이 드러날 때까지만 잠깐 기다린다
        val till = SystemClock.elapsedRealtime() + 1_200
        while (SystemClock.elapsedRealtime() < till && !engine.heard && engine.snap.on) Thread.sleep(30)
        Thread.sleep(120)
        engine.snap
    }

    fun plan(rid: String, startAt: Long, endAt: Long, until: Long): Snap { on { if (engine.snap.rid == rid) engine.plan(startAt, endAt, until) }; return engine.snap }
    fun state(): Snap { ready.await(10, TimeUnit.SECONDS); val s = engine.snap; return if (s.on) s else on { engine.look() } }
    fun stop(rid: String): Snap { on { if (engine.snap.rid == rid) { told = true; if (engine.snap.on) engine.stop("user") } }; return engine.snap }      // 사람이 끝냈으면 그 녹음의 일로는 더 알리지 않는다
    fun list(): JSONArray {
        ready.await(10, TimeUnit.SECONDS)
        val a = JSONArray()
        for (r in store.list()) a.put(JSONObject().put("rid", r.rid).put("total", r.total).put("kept", r.kept).put("marks", marks(r.marks)).put("on", r.on).put("t0", r.t0).put("t1", r.t1).put("end", r.end ?: "")
            .put("startAt", r.startAt).put("endAt", r.endAt))
        return a
    }
    fun free(rid: String, off: Long): Long { ready.await(10, TimeUnit.SECONDS); try { return store.free(rid, off) } catch (e: NoSuchRec) { throw Fail("gone", "없는 녹음") } }
    fun drop(rid: String): Boolean = on {
        if (engine.snap.on && engine.snap.rid == rid) throw Fail("err", "녹음 중에는 지울 수 없음")
        val ok = store.drop(rid); engine.forget(rid); plan(); ok
    }
    fun mics(): JSONArray {
        val s = engine.snap; val cur = if (s.on && s.mic != "") s.mic else Mics.pick(am, "").id
        val a = JSONArray()
        for (m in Variant.mics() + Mics.list(am)) a.put(JSONObject().put("id", m.id).put("label", m.label).put("ext", m.ext).put("cur", m.id == cur))
        return a
    }

    /** 앱이 화면에 나타남 · 사라짐 */
    fun front(on: Boolean) {
        visible = on
        ready.await(10, TimeUnit.SECONDS)
        h.post {
            if (on) {
                engine.kick(true); reopened = 0; shownAt = SystemClock.elapsedRealtime()
                // 배터리 사용이 '제한됨'인 동안 앱이 화면에서 사라지면 폰이 이 서비스를 앞면에서 내리고 마이크를 거둔다. '제한됨'을 풀어도 저절로 올라오지는 않아서,
                // 앱을 열 때마다 다시 올린다. 그러지 않으면 다음에 화면을 끌 때 또 끊긴다. 이미 올라가 있으면 아무 일도 없다.
                service?.let { if (engine.snap.on) try { notes.front(it, engine.snap) } catch (e: RuntimeException) { Log.w(TAG, "front", e) } }
                store.purge(System.currentTimeMillis())
            }
            alerts.tick(engine.snap, SystemClock.elapsedRealtime(), visible)
            if (on) { missed = false; notes.clearAll() }
            // 화면을 보고 있을 때 녹음기가 꺼졌고, 이어서 녹음하지 않은 채 화면을 껐다. 수업이 끝나기 전이면 알린다(지난 수업의 일을 다음 날 알리지 않게)
            else if (engine.snap.endAt == 0L || engine.snap.endAt > System.currentTimeMillis()) fell()
        }
    }

    /** 앱이 화면에 없어 켜지 못했다(수업 시작을 누르자마자 폰을 잠갔을 때). 웹 화면은 앱이 다시 보이면 스스로 켠다. 그때까지 녹음되지 않는다는 것을 사람에게 알린다 */
    fun missed(rid: String) {
        ready.await(10, TimeUnit.SECONDS)
        h.post { val s = engine.snap; if (!visible && !missed && !(s.on && s.rid == rid)) { missed = true; notes.alert(Alerts.MISS, 1, s) } }
    }
    private var missed = false

    /** 3일이 지난 녹음을 지우고, 남은 것이 있으면 그것을 지울 때를 다시 맡긴다 */
    fun tidy(done: () -> Unit) { h.post { Log.i(TAG, "tidy ${store.purge(System.currentTimeMillis())}"); done(); plan() } }
    /** 가장 오래된 녹음을 지울 때를 폰에 맡긴다(녹음 실). 켜져 있는 녹음도 넣는다: 수업 중에 배터리가 다 되어 폰이 꺼지고 그 뒤로 앱을 열지 않아도 3일이 지나면 지워지게 */
    private fun plan() = Tidy.plan(app, listOfNotNull(store.due(), if (engine.snap.on) System.currentTimeMillis() + Store.KEEP_MS else null).minOrNull())

    /** 알림을 허용받은 뒤에 녹음 표시를 다시 낸다 */
    fun renote() { ready.await(10, TimeUnit.SECONDS); h.post { if (engine.snap.on) notes.ongoing(service, engine.snap) } }

    // ---- 화면 쪽 프로세스에 알리기 ----

    @Synchronized fun listen(b: IBinder?) {
        if (b == null || b == ear) return
        ear = b
        try {
            b.linkToDeath({ synchronized(this) { if (ear == b) { ear = null; visible = false } }; service?.keepWeb(false) }, 0)      // 화면 쪽이 꺼졌다. 녹음은 그대로 간다
        } catch (e: RemoteException) { ear = null }
        if (ear != null && engineOn()) service?.keepWeb(true)
    }

    private fun engineOn() = ready.count == 0L && engine.snap.on

    private fun send(ev: String, d: JSONObject) {
        val b = synchronized(this) { ear } ?: return
        val p = Parcel.obtain()
        try { p.writeString(ev); p.writeString(d.toString()); b.transact(IBinder.FIRST_CALL_TRANSACTION, p, null, IBinder.FLAG_ONEWAY) } catch (e: RemoteException) { } finally { p.recycle() }
    }

    // ---- 서비스에서 부르는 것(:rec 의 기본 실) ----

    /** 서비스가 섰다. 알림을 걸고 앞면으로 올린다 */
    fun up(s: RecService): Boolean {
        val ok = try { notes.front(s); true } catch (e: RuntimeException) { upError = e.javaClass.simpleName + " " + e.message; Log.w(TAG, "front", e); false }
        service = if (ok) s else null
        if (ok) s.keepWeb(synchronized(this) { ear } != null)
        gate?.countDown()
        return ok
    }

    fun down(s: RecService) {
        if (service !== s) return
        service = null
        // 시스템이나 사용자가 서비스를 꺼 버렸다(폰 설정의 '강제 종료' 따위는 프로세스째 꺼진다)
        if (ready.count == 0L) h.post { if (engine.snap.on) engine.stop("err") }
    }

    /** 녹음이 켜져 있던 채로 프로세스가 꺼졌다가 시스템이 다시 살렸다. 화면에 없는 채로는 마이크를 다시 켤 수 없어서 사람에게 알린다 */
    fun revived() {
        ready.await(10, TimeUnit.SECONDS)
        h.post { fell() }
    }
    /** 녹음이 저절로 꺼져 있으면 한 번 알린다. 앱이 보이는 동안에는 웹 화면이 말하므로 미뤄 두었다가 화면에서 사라질 때 다시 본다 */
    private fun fell() {
        val s = engine.snap
        if (s.on || s.end != "err" || s.rid == "" || told || visible) return
        told = true; Log.w(TAG, "revived rid=${s.rid} total=${s.total}"); notes.clearAll(); notes.alert(Alerts.CUT, 1, s)
    }
    private var told = false                                 // 꺼진 것을 이미 알렸거나, 사람이 그 녹음을 끝냈다

    fun running() = engineOn()

    fun marks(l: List<Mark>): JSONArray { val a = JSONArray(); for (m in l) a.put(JSONObject().put("o", m.o).put("t", m.t).put("k", m.k)); return a }

    fun json(s: Snap): JSONObject = JSONObject()
        .put("on", s.on).put("rid", s.rid).put("cut", s.cut).put("cutAt", s.cutAt).put("end", s.end).put("total", s.total).put("kept", s.kept)
        .put("marks", marks(s.marks)).put("label", s.label).put("ext", s.ext).put("lv", round(s.lv)).put("pk", round(s.pk)).put("rms", round(s.rms)).put("real", s.real).put("now", s.now)
        .put("mic", s.mic).put("until", s.until).put("endAt", s.endAt)

    private fun round(v: Double) = Math.round(v * 1e6) / 1e6
}
