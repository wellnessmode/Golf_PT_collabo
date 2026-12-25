package kr.nationalgym.pt

import android.content.Context
import android.os.Binder
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.Parcel
import android.os.RemoteException
import org.json.JSONObject
import java.util.concurrent.Executors

/** 화면 쪽 프로세스에서 녹음기(:rec)를 부르고 소식을 듣는다 */
class RecClient(private val c: Context, private val heard: (ev: String, d: String) -> Unit) {
    private val main = Handler(Looper.getMainLooper())
    private val uri = "${c.packageName}.rec"
    private var port: IBinder? = null
    @Volatile private var front = false
    @Volatile private var closed = false

    private val ear = object : Binder() {
        override fun onTransact(code: Int, data: Parcel, reply: Parcel?, flags: Int): Boolean {
            if (code != IBinder.FIRST_CALL_TRANSACTION) return super.onTransact(code, data, reply, flags)
            val ev = data.readString() ?: return true
            val d = data.readString() ?: return true
            main.post { if (!closed) heard(ev, d) }
            return true
        }
    }

    /** 녹음기가 꺼져 있으면 이 부름이 되살린다. 돌려주는 것은 JSON 글이다. 실패하면 Fail. 화면 실에서 부르지 않는다 */
    fun call(m: String, a: JSONObject): String {
        // 녹음기가 막 꺼진 때에는 시스템이 그것을 아직 몰라 죽은 길을 다시 줄 때가 있다(안드로이드 12L·16에서 그랬다). 조금씩 쉬며 3초까지 다시 부른다.
        for (turn in 0..5) {
            if (turn > 0) Thread.sleep(200L * turn)
            val p = c.contentResolver.acquireUnstableContentProviderClient(uri) ?: continue    // 저쪽이 꺼져도 이쪽이 같이 꺼지지 않게 '불안정'으로 잡는다
            try {
                val r = p.call(m, a.toString(), Bundle().apply { putBinder("ear", ear) }) ?: continue
                r.getBinder("port")?.let { watch(it) }
                r.getString("err")?.let { throw Fail(it, r.getString("msg") ?: "") }
                return r.getString("r") ?: "null"
            } catch (e: RemoteException) {
                // 부르는 사이에 녹음기가 꺼졌다. start 는 두 번 하지 않는다(웹 앱이 상태를 보고 다시 부른다).
                if (m == "start") break
            } finally { p.close() }
        }
        throw Fail("err", "녹음기가 답하지 않음")
    }

    fun run(f: () -> Unit) { if (!closed) io.execute(f) }

    /** 지금 상태를 물어 state 소식으로 알린다 */
    fun renew() = run { try { val s = call("state", JSONObject()); main.post { if (!closed) heard("state", s) } } catch (e: Fail) { } }

    fun front(on: Boolean) {
        front = on
        run { try { call("front", JSONObject().put("on", on)) } catch (e: Fail) { } }
    }

    @Synchronized private fun watch(b: IBinder) {
        if (b == port) return
        port = b
        try {
            b.linkToDeath({
                synchronized(this) { if (port == b) port = null }
                // 녹음기 프로세스가 꺼졌다. 다시 불러 지금 상태를 묻고(저장된 데까지 남아 있다) 웹 앱에 알린다.
                run { try { call("front", JSONObject().put("on", front)) } catch (e: Fail) { } }
                renew()
            }, 0)
        } catch (e: RemoteException) { port = null }
    }

    fun close() { closed = true }

    companion object { private val io = Executors.newSingleThreadExecutor() }      // 화면이 새로 만들어져도 '사라짐'과 '나타남'이 뒤바뀌어 닿지 않게 하나로 줄을 세운다
}
