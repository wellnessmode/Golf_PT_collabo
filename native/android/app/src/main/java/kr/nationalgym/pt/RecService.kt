package kr.nationalgym.pt

import android.app.AlarmManager
import android.app.PendingIntent
import android.app.Service
import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.net.Uri
import android.os.Binder
import android.os.Bundle
import android.os.IBinder
import android.os.SystemClock
import android.util.Log
import org.json.JSONObject

/** 앞면 서비스(마이크). 이것이 서 있는 동안 화면을 꺼도, 다른 앱을 써도, 앱을 밀어서 닫아도 마이크를 쓸 수 있다. 일은 Recorder 가 한다 */
class RecService : Service() {
    override fun onStartCommand(i: Intent?, flags: Int, id: Int): Int {
        if (i?.action != START) { Recorder.revived(); stopSelf(); return START_NOT_STICKY }
        if (!Recorder.up(this)) { stopSelf(); return START_NOT_STICKY }
        return START_STICKY
    }

    fun done() { keepWeb(false); stopForeground(STOP_FOREGROUND_REMOVE); stopSelf() }
    override fun onDestroy() { keepWeb(false); Recorder.down(this); super.onDestroy() }
    override fun onBind(i: Intent?): IBinder? = null

    /**
     * 화면 쪽 프로세스를 이 서비스만큼 중요하게 붙잡아 둔다. 그러지 않으면 수업 중에 시스템이 화면 쪽을 얼리거나 꺼서,
     * 앱을 다시 열었을 때 웹 화면이 처음부터 다시 열린다. (보이지 않는 웹 화면의 시계는 이것과 따로 웹뷰가 재운다. README)
     */
    private var held = false
    private val conn = object : ServiceConnection {
        override fun onServiceConnected(n: ComponentName?, b: IBinder?) {}
        override fun onServiceDisconnected(n: ComponentName?) = keepWeb(false)      // 화면 쪽이 죽었다. 빈 프로세스를 되살려 둘 까닭은 없다
    }
    @Synchronized fun keepWeb(on: Boolean) {
        if (on == held) return
        held = on
        try { if (on) bindService(Intent(this, WebKeep::class.java), conn, BIND_AUTO_CREATE or BIND_IMPORTANT) else unbindService(conn) } catch (e: RuntimeException) { held = false }
    }

    companion object { const val START = "start" }
}

/** 화면 쪽 프로세스에 있는 빈 서비스. RecService 가 붙잡을 손잡이다 */
class WebKeep : Service() {
    private val b = Binder()
    override fun onBind(i: Intent?): IBinder = b
}

/** 화면 쪽에서 녹음기를 부르는 길. 밖에는 열려 있지 않다(exported=false) */
class RecProvider : ContentProvider() {
    private val port = Binder()                              // 화면 쪽이 이것으로 녹음기 프로세스가 꺼진 것을 안다
    override fun onCreate() = true

    override fun call(method: String, arg: String?, extras: Bundle?): Bundle {
        Recorder.listen(extras?.getBinder("ear"))
        val out = Bundle()
        out.putBinder("port", port)
        try {
            val a = if (arg == null) JSONObject() else JSONObject(arg)
            val rid = a.optString("rid")
            val r: Any = when (method) {
                "start" -> Recorder.json(Recorder.start(rid, a.optLong("startAt"), a.optLong("endAt"), a.optLong("until"), a.optString("mic"), a.optBoolean("again")))
                "plan" -> Recorder.json(Recorder.plan(rid, a.optLong("startAt"), a.optLong("endAt"), a.optLong("until")))
                "state" -> Recorder.json(Recorder.state())
                "stop" -> Recorder.json(Recorder.stop(rid))
                "list" -> Recorder.list()
                "free" -> JSONObject().put("kept", Recorder.free(rid, a.getLong("off")))
                "drop" -> JSONObject().put("ok", Recorder.drop(rid))
                "mics" -> Recorder.mics()
                "front" -> { Recorder.front(a.getBoolean("on")); JSONObject() }
                "missed" -> { Recorder.missed(rid); JSONObject() }
                "renote" -> { Recorder.renote(); JSONObject() }
                else -> throw Fail("err", "없는 이름: $method")
            }
            out.putString("r", r.toString())
        } catch (e: Fail) {
            out.putString("err", e.code); out.putString("msg", e.message)
        } catch (e: Exception) {
            out.putString("err", "err"); out.putString("msg", e.javaClass.simpleName + ": " + e.message)
        }
        return out
    }

    override fun query(u: Uri, p: Array<String>?, s: String?, a: Array<String>?, o: String?) = null
    override fun getType(u: Uri): String? = null
    override fun insert(u: Uri, v: ContentValues?): Uri? = null
    override fun delete(u: Uri, s: String?, a: Array<String>?) = 0
    override fun update(u: Uri, v: ContentValues?, s: String?, a: Array<String>?) = 0
}

/**
 * 녹음기가 살아 있는지 보는 알람. 녹음 중에는 30초마다 50초 뒤로 미룬다. 미루지 못하면(프로세스가 통째로 꺼짐) 울려서 사람에게 알린다.
 * 폰은 이런 알람을 남은 시간의 4분의 3까지 늦춘다. 그래도 1분 30초 안에는 울린다.
 * 시스템이 서비스를 되살려 주지 않는 폰(배터리 관리가 센 폰)을 위한 것이다.
 */
class Watchdog : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) { if (!Recorder.running()) Recorder.revived() }

    companion object {
        private fun pi(c: Context) = PendingIntent.getBroadcast(c, 1, Intent(c, Watchdog::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        fun arm(c: Context) = c.getSystemService(AlarmManager::class.java).setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + 50_000, pi(c))
        fun disarm(c: Context) = c.getSystemService(AlarmManager::class.java).cancel(pi(c))
    }
}

/**
 * 3일이 지난 녹음을 지우는 일. 회원에게 3일이 지나면 지운다고 약속하므로, 앱을 열지 않아도 때가 되면 폰이 이것만 잠깐 부른다. 알림도 앞면 서비스도 없다.
 * 앱을 '강제 종료'했거나 폰이 깊이 재워 둔 동안에는 폰이 부르지 않는다. 그때는 앱을 다시 켤 때 지운다(Recorder.init).
 */
class Tidy : JobService() {
    override fun onStartJob(p: JobParameters): Boolean { Recorder.tidy { jobFinished(p, false) }; return true }
    override fun onStopJob(p: JobParameters) = false

    companion object {
        /** at(벽시계 ms)에 부르도록 맡긴다. 맡긴 일은 늘 하나다. 지울 것이 없으면(null) 거둔다 */
        fun plan(c: Context, at: Long?) {
            val js = c.getSystemService(JobScheduler::class.java)
            if (at == null) { js.cancel(1); return }
            try { js.schedule(JobInfo.Builder(1, ComponentName(c, Tidy::class.java)).setMinimumLatency((at - System.currentTimeMillis()).coerceAtLeast(1_000)).setPersisted(true).build()) } catch (e: RuntimeException) { Log.w("ngpt", "tidy", e) }      // 맡기지 못해도 녹음은 그대로 간다
        }
    }
}
