package kr.nationalgym.pt.wear

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.wear.ambient.AmbientLifecycleObserver
import kr.nationalgym.pt.link.Face

/** 워치 앱의 화면 하나. 무엇을 보일지는 Hub 가, 그리는 일은 FaceView 가 한다 */
class WatchActivity : ComponentActivity(), Screen {
    private lateinit var face: FaceView
    private var dim = false; private var safe = false; private var low = false
    private var live = false                                 // 녹음을 보인 적이 있다. 녹음이 끝나면 화면도 닫는다
    override var seen = false; private set

    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        face = FaceView(this); setContentView(face)
        // 항상 켜진 화면(어두운 화면): 앱이 그대로 보이게 하고, 1분에 한 번만 다시 그린다
        lifecycle.addObserver(AmbientLifecycleObserver(this, object : AmbientLifecycleObserver.AmbientLifecycleCallback {
            override fun onEnterAmbient(ambientDetails: AmbientLifecycleObserver.AmbientDetails) { dim = true; safe = ambientDetails.burnInProtectionRequired; low = ambientDetails.deviceHasLowBitAmbient; redraw() }
            override fun onUpdateAmbient() = redraw()
            override fun onExitAmbient() { dim = false; redraw() }
        }))
        if (saved == null) ask(intent)
        hub.screen = this
    }
    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); ask(intent) }

    // 알림 허용(안드로이드 13부터). 사람이 손으로 열었을 때만 묻는다. 녹음이 시작되거나 멈춰 스스로 열린 화면에서 물으면 그 물음이 '녹음 중'을 가린다.
    // 묻는 창이 닫히고 허용되었으면 시계 화면의 표시를 바로 띄운다
    private var asked = false
    private fun ask(i: Intent) {
        if (allowed() || i.action == Intent.ACTION_VIEW || i.getBooleanExtra(SELF, false)) return
        asked = true; requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
    }
    private fun allowed() = Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
    override fun onResume() { super.onResume(); if (asked && allowed()) { asked = false; hub.allowed() } }

    private val clock = object : BroadcastReceiver() { override fun onReceive(c: Context, i: Intent) = redraw() }
    override fun onStart() {
        super.onStart()
        seen = true; hub.screen = this; hub.open()
        registerReceiver(clock, IntentFilter(Intent.ACTION_TIME_TICK).apply { addAction(Intent.ACTION_TIME_CHANGED); addAction(Intent.ACTION_TIMEZONE_CHANGED) })
        redraw()
    }
    override fun onStop() { super.onStop(); seen = false; unregisterReceiver(clock); face.removeCallbacks(next) }
    override fun onDestroy() { super.onDestroy(); if (hub.screen === this) hub.screen = null }

    private val next = Runnable { redraw() }
    override fun redraw() {
        face.removeCallbacks(next)
        if (!seen) return
        val l = hub.look(dim)
        if (l.face != Face.NONE) live = true
        face.show(l, dim, safe, low)
        if (!dim) hub.wait().let { if (it > 0) face.postDelayed(next, it) }
    }
    override fun close() { if (live) finishAndRemoveTask() else redraw() }

    companion object { const val SELF = "self" }             // 앱이 스스로 연 화면이라는 표(Hub.show)
}
