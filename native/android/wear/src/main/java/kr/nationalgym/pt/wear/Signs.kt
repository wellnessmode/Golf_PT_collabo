package kr.nationalgym.pt.wear

import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.os.Build
import android.os.SystemClock
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.text.format.DateFormat
import androidx.core.app.NotificationCompat
import androidx.wear.ongoing.OngoingActivity
import androidx.wear.ongoing.Status
import kr.nationalgym.pt.link.Buzz
import kr.nationalgym.pt.link.Face
import kr.nationalgym.pt.link.Watch
import java.util.Date

/**
 * 앱 화면 밖에 보이는 것과 떨림.
 *   - 표시: 녹음하는 동안 시계 화면 아래에 뜨는 작은 그림(Ongoing Activity). 한 번 누르면 앱이 열린다.
 *   - 알림: 앱이 보이지 않을 때 끊김 · 소식 없음 · 5분 남음을 글로 알린다. 시계 화면에는 작은 점으로만 보이므로, 끊기면 앱 화면도 연다(Hub).
 *   - 떨림은 알림에 맡기지 않고 스스로 한다. 알림을 허용하지 않은 워치에서도 떨리고, 어느 워치에서나 같은 모양이다.
 */
class Signs(private val c: Context) {
    private val nm = c.getSystemService(NotificationManager::class.java)
    private var shown = ""; private var since = 0L

    init {
        // 소리도 떨림도 없는 자리들이다(떨림은 shake 가 한다)
        fun channel(id: String, name: String, about: String, high: Boolean) = nm.createNotificationChannel(NotificationChannel(id, name, if (high) NotificationManager.IMPORTANCE_HIGH else NotificationManager.IMPORTANCE_DEFAULT)
            .apply { description = about; setSound(null, null); enableVibration(false); setShowBadge(false) })
        channel(SIGN, "녹음 중 표시", "녹음하는 동안 시계 화면에 뜨는 작은 표시입니다.", false)
        channel(ALERT, "녹음 알림", "녹음이 멈추거나 폰 소식이 끊기거나 수업이 5분 남으면 알립니다.", true)
    }

    @SuppressLint("WearRecents")
    private fun tap() = PendingIntent.getActivity(c, 0, Intent(c, WatchActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    // 묶음을 저마다 달리 둔다. 그대로 두면 시스템이 둘을 한 장으로 묶고 묶음 머리를 하나 더 만든다
    private fun base(id: Int, channel: String, title: String, text: String) = NotificationCompat.Builder(c, channel).setSmallIcon(kr.nationalgym.pt.link.R.drawable.ic_note).setColor(0xFFFF6B00.toInt()).setGroup("$channel$id")
        .setContentTitle(title).setContentText(text).setContentIntent(tap()).setVisibility(NotificationCompat.VISIBILITY_PUBLIC).setLocalOnly(true)

    fun again() { shown = "" }
    /** 사람이 앱을 열어 지금 상태를 본다. 글로 알린 것은 거둔다 */
    fun seen() { for (i in listOf(CUT_ID, LOST_ID, END_ID)) nm.cancel(i) }
    /** 표시를 상태에 맞춘다. 흐르는 시간은 시스템이 세므로 상태가 바뀔 때만 다시 붙인다 */
    fun show(f: Face, w: Watch) {
        if (f == Face.NONE) { if (shown != "off") { shown = "off"; for (i in listOf(SIGN_ID, CUT_ID, LOST_ID, END_ID)) nm.cancel(i) }; return }
        val from = w.from(); val end = w.end()
        val (title, text) = when (f) {
            Face.CUT -> "녹음 멈춤" to "폰에서 앱을 여세요"
            Face.LOST -> "확인 안 됨" to "폰을 확인하세요"
            else -> "녹음 중" to if (end > 0) "${DateFormat.getTimeFormat(c).format(Date(end))}까지" else "폰에서 녹음하고 있습니다"
        }
        if (shown == "$title $text" && Math.abs(from - since) < 3_000) return
        shown = "$title $text"; since = from
        if (f != Face.CUT) nm.cancel(CUT_ID)
        if (f != Face.LOST) nm.cancel(LOST_ID)
        Hub.quietly("sign") {
            val b = base(SIGN_ID, SIGN, title, text).setOngoing(true).setOnlyAlertOnce(true).setCategory(NotificationCompat.CATEGORY_STOPWATCH)
            val s = Status.Builder().addPart("s", Status.TextPart(title))
            // 확인되지 않은 동안에는 녹음 시간을 세어 보이지 않는다
            if (f == Face.LOST) s.addTemplate("#s#")
            else { b.setUsesChronometer(true).setShowWhen(true).setWhen(System.currentTimeMillis() - SystemClock.elapsedRealtime() + from); s.addTemplate("#s# #t#").addPart("t", Status.StopwatchPart(from)) }
            OngoingActivity.Builder(c, SIGN_ID, b).setStaticIcon(kr.nationalgym.pt.link.R.drawable.ic_note).setTouchIntent(tap()).setTitle(title).setStatus(s.build()).build().apply(c)
            nm.notify(SIGN_ID, b.build())
        }
    }

    /** 떨린다. 앱이 보이지 않으면(near=false) 글로도 알린다 */
    fun buzz(b: Buzz, near: Boolean) {
        android.util.Log.i(Hub.TAG, "buzz $b${if (near) "" else " + 알림"}")
        Hub.quietly("buzz") { shake(b) }
        if (near) return
        fun post(id: Int, title: String, text: String, ms: Long = 0) = Hub.quietly("alert") {
            nm.notify(id, base(id, ALERT, title, text).setPriority(NotificationCompat.PRIORITY_HIGH).setCategory(NotificationCompat.CATEGORY_REMINDER).setAutoCancel(true).setWhen(System.currentTimeMillis()).setShowWhen(true).apply { if (ms > 0) setTimeoutAfter(ms) }.build())
        }
        when (b) {
            Buzz.CUT -> post(CUT_ID, "녹음이 멈췄습니다", "폰에서 앱을 여세요.")
            Buzz.LOST -> post(LOST_ID, "폰 소식이 없습니다", "녹음이 이어지는지 폰을 확인하세요.")
            Buzz.END -> post(END_ID, "수업이 5분 남았습니다", "녹음은 계속됩니다.", 60_000)
            Buzz.BACK -> {}
        }
    }

    private fun shake(b: Buzz) {
        val v = if (Build.VERSION.SDK_INT >= 31) c.getSystemService(VibratorManager::class.java).defaultVibrator else @Suppress("DEPRECATION") c.getSystemService(Vibrator::class.java)
        val e = when (b) {
            Buzz.CUT -> VibrationEffect.createWaveform(longArrayOf(0, 450, 200, 450), intArrayOf(0, 255, 0, 255), -1)          // 강하게 두 번
            Buzz.LOST -> VibrationEffect.createOneShot(350, VibrationEffect.DEFAULT_AMPLITUDE)
            else -> VibrationEffect.createOneShot(130, VibrationEffect.DEFAULT_AMPLITUDE)                                          // 짧게 한 번
        }
        // 모두 알람으로 떨린다. 화면이 꺼져 있을 때 되는 것은 알람과 알림 두 가지뿐인데, 요즘 워치(Wear OS 5 · 6)는 알림의 떨림을 시스템이 맡아 앱이 낸 것을 버린다.
        // 그래서 방해 금지나 무음으로 둔 워치에서도 떨린다. 수업 하나에 많아야 몇 번이다
        if (Build.VERSION.SDK_INT >= 33) v.vibrate(e, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM))
        else @Suppress("DEPRECATION") v.vibrate(e, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
    }

    companion object { const val SIGN = "sign"; const val ALERT = "alert"; const val SIGN_ID = 1; const val CUT_ID = 2; const val LOST_ID = 3; const val END_ID = 4 }
}
