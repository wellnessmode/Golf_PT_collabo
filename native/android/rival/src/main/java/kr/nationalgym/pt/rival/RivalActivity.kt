package kr.nationalgym.pt.rival

import android.app.Activity
import android.content.Intent
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Bundle
import android.util.Log
import android.widget.TextView

/**
 * 다른 앱이 마이크를 쓰는 일을 흉내 낸다. 켤 때 --es src 로 고른다.
 *   none  녹음하지 않고 화면만 덮는다
 *   mic   보통 녹음 앱(카카오톡 음성 메시지 따위)
 *   cam   동영상 찍기(CAMCORDER)
 *   comm  인터넷 전화(VOICE_COMMUNICATION)
 * 화면에서 사라지거나 --es src off 를 받으면 마이크를 놓는다.
 */
class RivalActivity : Activity() {
    @Volatile private var rec: AudioRecord? = null
    private lateinit var tv: TextView

    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        tv = TextView(this).apply { textSize = 24f; setPadding(60, 300, 60, 60) }
        setContentView(tv)
        go(intent)
    }
    override fun onNewIntent(i: Intent) { super.onNewIntent(i); go(i) }
    override fun onStop() { super.onStop(); off() }

    private fun go(i: Intent) {
        off()
        val how = i.getStringExtra("src") ?: "none"
        tv.text = "시험용 녹음 앱: $how"
        if (how == "off") { finish(); return }
        val src = when (how) { "mic" -> MediaRecorder.AudioSource.MIC; "cam" -> MediaRecorder.AudioSource.CAMCORDER; "comm" -> MediaRecorder.AudioSource.VOICE_COMMUNICATION; else -> return }
        val r = AudioRecord(src, 16_000, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, 64_000)
        r.startRecording(); rec = r
        Log.i("rival", "on $how state=${r.recordingState}")
        Thread {
            // 이쪽에 진짜 소리가 오는지, 빈 소리만 오는지(막혔는지) 1초마다 적는다
            val b = ShortArray(1_600); var n = 0; var top = 0
            while (rec === r) {
                val k = r.read(b, 0, b.size); if (k <= 0) break
                for (j in 0 until k) { val v = kotlin.math.abs(b[j].toInt()); if (v > top) top = v }
                n += k
                if (n >= 16_000) { Log.i("rival", "$how peak=$top muted=${r.activeRecordingConfiguration?.isClientSilenced}"); n = 0; top = 0 }
            }
        }.start()
    }
    private fun off() { val r = rec ?: return; rec = null; try { r.stop() } catch (e: IllegalStateException) { }; r.release(); Log.i("rival", "off") }
}
