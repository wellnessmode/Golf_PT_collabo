package kr.nationalgym.pt

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.HandlerThread
import android.os.Process
import android.os.SystemClock
import android.util.Log
import androidx.wear.remote.interactions.RemoteActivityHelper
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.tasks.Task
import com.google.android.gms.tasks.Tasks
import com.google.android.gms.wearable.CapabilityClient
import com.google.android.gms.wearable.MessageClient
import com.google.android.gms.wearable.PutDataRequest
import com.google.android.gms.wearable.Wearable
import kr.nationalgym.pt.link.Beat
import kr.nationalgym.pt.link.Link
import kr.nationalgym.pt.link.Word
import org.json.JSONException
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.util.concurrent.Executor
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException

/**
 * 워치로 보내는 쪽(:rec 프로세스). 보내는 말은 native/README.md 의 '워치로 보내는 것'.
 * 워치도, 워치 앱도, 구글 플레이 서비스도 없는 폰이 많다. 그런 폰에서는 조용히 아무 일도 하지 않는다.
 * 녹음 실에서는 무엇을 말할지만 정하고, 보내는 일은 모두 따로 한다. 여기서 무엇이 잘못돼도 녹음은 그대로 간다.
 */
class Wrist(private val c: Context) : (Snap, Boolean) -> Unit {
    private val h = Handler(HandlerThread("wrist", Process.THREAD_PRIORITY_BACKGROUND).apply { start() }.looper)
    private val run = Executor { r -> post { r.run() } }                                 // Play 서비스의 답도 여기서 받는다
    private val saying = Saying()
    private val beat = Beat(System.currentTimeMillis())                                  // 차례가 앞의 녹음기보다 뒤에 오도록 시각에서 시작한다
    private val told = File(c.noBackupFilesDir, "wrist")                                 // 워치에 '녹음 중'이라고 말해 둔 표
    private var on = false                                                               // 지금 녹음 중이라고 말하고 있는가(wrist 실)
    private var eared = false                                                            // 워치가 하는 말을 듣고 있는가
    private var quiet = 0L                                                               // 길이 없는 폰이다. 이때까지는 다시 해 보지 않는다

    /** 녹음 실에서 1초마다, 그리고 바뀔 때 불린다 */
    override fun invoke(s: Snap, changed: Boolean) = beat.tick(saying.of(s, System.currentTimeMillis()), SystemClock.elapsedRealtime()) { w, d -> post { send(w, d == Beat.Due.CHANGED) } }

    /** 녹음기가 막 켜졌는데 녹음 중이 아니다. 앞의 녹음기가 말없이 꺼졌으면 워치가 '녹음 중'이나 '확인 안 됨'에 머물러 있으므로 꺼졌다고 알린다 */
    fun woke(s: Snap) { if (!s.on && told.exists()) post { send(beat.gone(System.currentTimeMillis()), true) } }

    /** 여기서 넘어지면 녹음기 프로세스가 통째로 꺼진다. 무엇이 던져지든 적기만 한다 */
    private fun post(f: () -> Unit) { h.post { try { f() } catch (e: Throwable) { Log.w(TAG, "wrist", e) } } }

    private fun send(w: Word, changed: Boolean) {
        val was = on; on = w.s != "off"
        Variant.note { "wrist ${if (changed) "!" else "."} ${String(w.bytes())}" }
        if (changed) quiet = 0                                                           // 켜지고 꺼질 때는 늘 해 본다. 그 사이에 워치를 이었을 수 있다
        if (SystemClock.elapsedRealtime() < quiet) return
        if (!able(c)) { quiet = SystemClock.elapsedRealtime() + LATER; return }
        if (on) told.createNewFile()
        if (on && !eared) Wearable.getMessageClient(c).addListener(ear).addOnCompleteListener(run) { eared = it.isSuccessful }
        if (changed) {
            // 마지막 상태를 놓아 둔다. 나중에 연 워치 앱도, 그때 멀리 있던 워치도 이것을 본다
            val t = Wearable.getDataClient(c).putDataItem(PutDataRequest.create(Link.NOW).setData(w.bytes()).setUrgent())
            t.addOnCompleteListener(run) { if (!it.isSuccessful) failed("놓아 두기", it) else if (w.s == "off") told.delete() }
        }
        Wearable.getCapabilityClient(c).getCapability(Link.WATCH, CapabilityClient.FILTER_REACHABLE).addOnCompleteListener(run) { t ->
            if (!t.isSuccessful) { failed("찾기", t); return@addOnCompleteListener }
            if (t.result.nodes.isEmpty()) Variant.note { "wrist 닿는 워치 없음" }
            for (n in t.result.nodes) {
                say(n.id, Link.NOW, w.bytes())
                if (on && !was && n.isNearby) open(n.id)
            }
        }
        if (!on && eared) { eared = false; Wearable.getMessageClient(c).removeListener(ear) }
    }

    private fun say(node: String, path: String, b: ByteArray) = Wearable.getMessageClient(c).sendMessage(node, path, b)
        .addOnCompleteListener(run) { if (!it.isSuccessful) Variant.note { "wrist 보내지 못함 ${it.exception}" } }

    private fun failed(what: String, t: Task<*>) { quiet = SystemClock.elapsedRealtime() + LATER; Variant.note { "wrist $what ${t.exception}" } }

    /** 워치의 화면을 연다. 되는지는 워치와 그 폰 앱이 정한다. 안 되어도 워치 앱이 알림과 표시를 스스로 띄운다 */
    private fun open(node: String) {
        val f = RemoteActivityHelper(c, run).startRemoteActivity(Intent(Intent.ACTION_VIEW, Uri.parse(c.packageName + Link.OPEN)).addCategory(Intent.CATEGORY_BROWSABLE), node)
        f.addListener({ val r = try { f.get(); "됨" } catch (e: Exception) { "안 됨: ${e.cause ?: e}" }; Log.i(TAG, "wrist open $r") }, run)
    }

    /** 워치가 하는 말: 지금 상태를 알려 달라(ASK), 받았다(SEEN) */
    private val ear = MessageClient.OnMessageReceivedListener { m ->
        val node = m.sourceNodeId; val path = m.path
        post {
            if (path != Link.ASK && path != Link.SEEN) return@post
            seen(c).let { if (!it.exists()) it.createNewFile(); it.setLastModified(System.currentTimeMillis()) }
            if (path == Link.ASK) beat.again(System.currentTimeMillis())?.let { say(node, Link.NOW, it.bytes()) }
        }
    }

    companion object {
        private const val TAG = "ngpt"
        private const val LATER = 300_000L
        private const val KEPT = "wrist-last"
        private fun seen(c: Context) = File(c.noBackupFilesDir, "wrist-seen")            // 고친 때가 곧 워치가 마지막으로 답한 때다

        private fun able(c: Context) = GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(c) == ConnectionResult.SUCCESS

        private val pool = Executors.newSingleThreadExecutor()
        private var askedAt = 0L
        private var last = ""                                                            // 마지막으로 알던 답(JSON 글). "null" 은 워치와 말하는 길이 없는 폰, "" 는 아직 모름
        /** 아는 답이 달라지면 불린다 */
        @Volatile var news: (() -> Unit)? = null

        /** 워치가 있는지 뒤에서 알아본다. 앱이 켜질 때, 그리고 웹 화면이 info 를 물을 때마다(3초에 한 번까지) */
        @Synchronized fun look(c: Context) {
            val m = SystemClock.elapsedRealtime()
            if (askedAt != 0L && m - askedAt < 3_000) return
            askedAt = m
            pool.execute {
                val t = find(c.applicationContext) ?: return@execute
                val new = synchronized(this) { (known(c) != t).also { if (it) { last = t; try { File(c.noBackupFilesDir, KEPT).writeText(t) } catch (e: IOException) { } } } }
                Variant.note { "watch $t" }
                if (new) news?.invoke()
            }
        }
        @Synchronized private fun known(c: Context): String { if (last == "") try { last = File(c.noBackupFilesDir, KEPT).readText() } catch (e: IOException) { }; return last }

        /**
         * info 에 watch 를 넣는다: 워치가 이어져 있는가(pair), 워치 앱이 깔려 있는가(app), 워치 앱이 마지막으로 답한 때(seen). 워치와 말하는 길이 없는 폰이면 null.
         * 새 답은 기다리지 않는다. 워치가 없는 폰에서는 1초가 넘게 걸리는데, 웹 화면은 녹음을 켜기 바로 전에도 info 를 기다리고 그 사이에 폰을 잠그면 켜지 못한다.
         * 마지막으로 알던 답(앱을 껐다 켜도 남는다)을 말하고 뒤에서 새로 묻는다. 아직 한 번도 알아보지 못했으면 watch 를 넣지 않는다.
         */
        fun fill(c: Context, o: JSONObject): JSONObject {
            val t = known(c); look(c)
            return when (t) { "" -> o; "null" -> o.put("watch", JSONObject.NULL); else -> try { o.put("watch", JSONObject(t).put("seen", seen(c).lastModified())) } catch (e: JSONException) { o } }
        }

        /** 이번에 알아내지 못했으면(시간 넘김) null */
        private fun find(c: Context): String? {
            fun <T> wait(t: Task<T>): T = Tasks.await(t, 5, TimeUnit.SECONDS)
            return try {
                if (!able(c)) return "null"
                val near = Wearable.getNodeClient(c).connectedNodes
                val have = Wearable.getCapabilityClient(c).getCapability(Link.WATCH, CapabilityClient.FILTER_ALL)
                val app = wait(have).nodes.isNotEmpty()
                JSONObject().put("pair", app || wait(near).isNotEmpty()).put("app", app).toString()
            } catch (e: Throwable) { Variant.note { "watch? ${e.cause ?: e}" }; if (e is TimeoutException) null else "null" }
        }
    }
}
