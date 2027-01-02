package kr.nationalgym.pt.rival

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.util.Log
import android.widget.TextView
import kotlin.math.abs

/** 마이크를 쓰는 다른 앱. 이쪽에 진짜 소리가 오는지, 빈 소리만 오는지(막혔는지) 1초마다 적는다 */
object Rival {
    @Volatile private var rec: AudioRecord? = null

    fun on(how: String): Boolean {
        off()
        val src = when (how) { "mic" -> MediaRecorder.AudioSource.MIC; "cam" -> MediaRecorder.AudioSource.CAMCORDER; "comm" -> MediaRecorder.AudioSource.VOICE_COMMUNICATION; else -> return false }
        val r = AudioRecord(src, 16_000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, 64_000)
        r.startRecording(); rec = r
        Log.i("rival", "on $how state=${r.recordingState}")
        Thread {
            val b = ShortArray(1_600); var n = 0; var top = 0
            while (rec === r) {
                val k = r.read(b, 0, b.size); if (k <= 0) break
                for (j in 0 until k) { val v = abs(b[j].toInt()); if (v > top) top = v }
                n += k
                if (n >= 16_000) { Log.i("rival", "$how peak=$top muted=${r.activeRecordingConfiguration?.isClientSilenced}"); n = 0; top = 0 }
            }
        }.start()
        return true
    }

    fun off() { val r = rec ?: return; rec = null; try { r.stop() } catch (e: IllegalStateException) { }; r.release(); Log.i("rival", "off") }
}

/**
 * 켤 때 --es src 로 고른다.
 *   none      녹음하지 않고 화면만 덮는다
 *   mic       보통 녹음 앱(카카오톡 음성 메시지 따위)
 *   cam       동영상 찍기(CAMCORDER)
 *   comm      인터넷 전화(VOICE_COMMUNICATION)
 *   cam-stay  동영상 찍기. 화면에서 사라져도 마이크를 놓지 않는다
 * 화면에서 사라지거나(cam-stay 는 빼고) --es src off 를 받으면 마이크를 놓는다.
 */
class RivalActivity : Activity() {
    private lateinit var tv: TextView
    private var stay = false

    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        tv = TextView(this).apply { textSize = 24f; setPadding(60, 300, 60, 60) }
        setContentView(tv)
        go(intent)
    }
    override fun onNewIntent(i: Intent) { super.onNewIntent(i); go(i) }
    override fun onStop() { super.onStop(); if (!stay) Rival.off() }

    private fun go(i: Intent) {
        val how = i.getStringExtra("src") ?: "none"
        tv.text = "시험용 녹음 앱: $how"
        stay = how == "cam-stay"
        if (stay) { startForegroundService(Intent(this, RivalService::class.java)); return }
        stopService(Intent(this, RivalService::class.java))
        Rival.off()
        if (how == "off") finish() else Rival.on(how)
    }
}

/** 화면에서 사라져도 마이크를 쥐고 있는 앱을 흉내 낸다 */
class RivalService : Service() {
    override fun onStartCommand(i: Intent?, f: Int, id: Int): Int {
        getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel("r", "r", NotificationManager.IMPORTANCE_LOW))
        val n = Notification.Builder(this, "r").setSmallIcon(android.R.drawable.ic_btn_speak_now).setContentTitle("시험용 녹음 앱").build()
        if (Build.VERSION.SDK_INT >= 30) startForeground(9, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE) else startForeground(9, n)
        Rival.on("cam")
        return START_NOT_STICKY
    }
    override fun onDestroy() { Rival.off(); super.onDestroy() }
    override fun onBind(i: Intent?): IBinder? = null
}
