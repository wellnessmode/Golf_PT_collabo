package kr.nationalgym.pt.wear

import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.Application
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import androidx.wear.phone.interactions.notifications.BridgingConfig
import androidx.wear.phone.interactions.notifications.BridgingManager
import com.google.android.gms.wearable.DataEvent
import com.google.android.gms.wearable.DataEventBuffer
import com.google.android.gms.wearable.MessageEvent
import com.google.android.gms.wearable.Wearable
import com.google.android.gms.wearable.WearableListenerService
import kr.nationalgym.pt.link.Buzz
import kr.nationalgym.pt.link.Face
import kr.nationalgym.pt.link.Link
import kr.nationalgym.pt.link.Look
import kr.nationalgym.pt.link.Watch
import kr.nationalgym.pt.link.Word

class WearApp : Application() {
    lateinit var hub: Hub; private set
    override fun onCreate() { super.onCreate(); hub = Hub(this) }
}
val Context.hub get() = (applicationContext as WearApp).hub

/** 보이는 화면이 Hub 에 해 주는 것 */
interface Screen {
    /** 화면이 켜져 있고 앱이 보이는가(어두운 화면도 보이는 것이다) */
    val seen: Boolean
    fun redraw()
    fun close()
}

/**
 * 워치 앱의 머리. 폰의 말을 받아 상태(link 의 Watch)에 넣고, 달라진 것을 표시 · 알림 · 떨림 · 화면에 나눠 준다.
 * 배터리: 서비스를 띄워 두지 않고, 센서도 스스로 워치를 깨워 두는 일도 없다. 폰의 말이 닿을 때만 잠깐 일하고,
 * 스스로 깨는 것은 소식이 45초 끊겼을 때의 알람 하나뿐이다. 1초마다 그리는 것은 화면이 밝게 보이는 동안만이다.
 */
class Hub(private val c: Context) {
    private val watch = Watch({ SystemClock.elapsedRealtime() }, { System.currentTimeMillis() })
    private val signs = Signs(c)
    private val main = Handler(Looper.getMainLooper())
    private val boot = Settings.Global.getInt(c.contentResolver, Settings.Global.BOOT_COUNT, 0)
    private val prefs = c.getSharedPreferences("watch", Context.MODE_PRIVATE)
    private var saved = prefs.getString("m", "") ?: ""
    private var phone = ""                                   // 마지막으로 말한 폰의 이름표
    private var told = 0L                                    // 폰에 '받았다'고 한 때
    private var armed = 0L                                   // 알람을 걸어 둔 때
    private var asked = 0L                                   // 폰에 물어본 때
    private var was = Face.NONE; private var toldFace = Face.NONE
    /** 열려 있는 화면(보이든 가려졌든) */
    @Volatile var screen: Screen? = null

    init {
        watch.remember(saved, boot)
        // 끊김은 워치 앱이 스스로 알리므로, 폰의 끊김 알림(그 표가 붙은 것)만 워치로 넘어오지 않게 한다. 나머지는 그대로 넘어온다
        quietly("bridge") { BridgingManager.fromContext(c).setConfig(BridgingConfig.Builder(c, true).addExcludedTag(Link.BRIDGE).build()) }
        // 폰이 놓아 둔 마지막 상태. 워치가 폰과 떨어져 있어도 읽힌다
        quietly("items") {
            Wearable.getDataClient(c).dataItems.addOnCompleteListener { t ->
                if (!t.isSuccessful) { Log.i(TAG, "items ${t.exception}"); return@addOnCompleteListener }
                val x = t.result.filter { it.uri.path == Link.NOW }.mapNotNull { Word.parse(it.data) }.maxByOrNull { it.n }; t.result.release()
                if (x != null && watch.kept(x, false)) after()
            }
        }
    }

    /** 폰의 말이 닿았다 */
    fun heard(b: ByteArray?, node: String) {
        val x = Word.parse(b) ?: return
        if (node != "") phone = node
        if (watch.heard(x)) after()
        answer()
    }
    /** 폰이 놓아 둔 것이 바뀌었다 */
    fun kept(b: ByteArray?) { val x = Word.parse(b) ?: return; if (watch.kept(x, true)) after() }

    /** 지금 보일 것. 화면이 밝은 동안 1초마다, 어두운 화면에서는 1분마다 부른다. 소식이 40초째 없으면 폰에 물어본다 */
    fun look(dim: Boolean): Look {
        after(false)
        if (!dim && watch.on() && SystemClock.elapsedRealtime() - maxOf(watch.news(), asked) > 40_000) ask()
        return watch.look(dim)
    }
    fun wait() = watch.wait()
    /** 사람이 화면을 열었다 */
    fun open() { watch.open(); signs.seen(); after(false); ask() }

    /** 알림을 이제 막 허용했다. 앞서 띄우지 못한 표시를 다시 띄운다 */
    fun allowed() { signs.again(); after() }
    /** 폰에 지금 상태를 물어본다. 폰의 앱이 녹음 중이면 바로 답한다 */
    fun ask() {
        asked = SystemClock.elapsedRealtime()
        quietly("ask") { Wearable.getNodeClient(c).connectedNodes.addOnCompleteListener { t -> if (t.isSuccessful) for (n in t.result) say(n.id, Link.ASK) } }
    }
    /** 받았다고 알린다. 바뀔 때, 그리고 길어야 1분에 한 번. 폰의 설정 화면이 '워치가 마지막으로 답한 때'로 보인다 */
    private fun answer() {
        val m = SystemClock.elapsedRealtime()
        if (phone == "" || told > 0 && m - told < 60_000 && was == toldFace) return
        told = m; toldFace = was; say(phone, Link.SEEN)
    }
    private fun say(node: String, path: String) = quietly(path) { Wearable.getMessageClient(c).sendMessage(node, path, ByteArray(0)) }

    /** 알람이 울렸다: due 가 되도록 소식이 없으면 끊긴 것이다. 폰에 한 번 물어보고 3초 기다린 뒤에 정한다. 아직 때가 아니면 after 가 남은 만큼 다시 건다 */
    fun late(due: Long, done: () -> Unit) {
        armed = 0
        if (!watch.late(due, 3_000)) { after(); done(); return }
        ask(); main.postDelayed({ try { after() } finally { done() } }, 3_000)
    }

    /** 상태를 보고, 달라진 것을 모두에게 알린다 */
    @Synchronized private fun after(redraw: Boolean = true) {
        val f = watch.tick(); val near = screen?.seen == true
        var up = watch.began()
        // 앱을 나가 있을 때 끊기면 화면을 연다. 통화 때문이면 열지 않는다(워치에 떠 있는 통화 화면을 가린다)
        while (true) { val b = watch.buzz() ?: break; signs.buzz(b, near); if (b == Buzz.CUT && !watch.calling()) up = true }
        val old = was; was = f
        signs.show(f, watch)
        if (f != old) Log.i(TAG, "face $old → $f${if (near) " (보임)" else ""}")
        if (up && !near) show()
        if (f == Face.NONE && old != Face.NONE) main.post { screen?.close() }
        val at = watch.next()
        if (at != armed) { armed = at; alarm(at) }
        val m = watch.memory(boot)
        if (m != saved) { saved = m; prefs.edit().putString("m", m).apply() }
        if (redraw) main.post { screen?.redraw() }
    }

    /** 녹음이 시작되거나 끊기면 화면을 스스로 연다. 시스템이 허락하지 않으면 아무 일도 없고, 시계 화면의 표시(Signs)가 한 번에 여는 길이 된다 */
    @SuppressLint("WearRecents")
    private fun show() { Log.i(TAG, "open"); quietly("open") { c.startActivity(Intent(c, WatchActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra(WatchActivity.SELF, true)) } }

    private fun alarm(at: Long) = quietly("alarm") {
        val p = PendingIntent.getBroadcast(c, 0, Intent(c, Late::class.java).putExtra(Late.DUE, at), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        c.getSystemService(AlarmManager::class.java).let { if (at == 0L) it.cancel(p) else it.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, Watch.ring(SystemClock.elapsedRealtime(), at), p) }
    }

    companion object {
        const val TAG = "ngpt"
        inline fun quietly(what: String, f: () -> Unit) { try { f() } catch (e: Exception) { Log.w(TAG, what, e) } }
    }
}

/** 폰의 말을 듣는 곳. 말이 닿으면 시스템이 앱을 켜서 부른다 */
class Ear : WearableListenerService() {
    override fun onMessageReceived(e: MessageEvent) { if (e.path == Link.NOW) hub.heard(e.data, e.sourceNodeId) }
    override fun onDataChanged(b: DataEventBuffer) { for (e in b) if (e.type == DataEvent.TYPE_CHANGED && e.dataItem.uri.path == Link.NOW) hub.kept(e.dataItem.data) }
}

/** 소식이 끊겼을 때의 알람 */
class Late : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) { val p = goAsync(); c.hub.late(i.getLongExtra(DUE, 0)) { p.finish() } }
    companion object { const val DUE = "due" }
}
