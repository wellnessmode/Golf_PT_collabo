package kr.nationalgym.pt

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.RingtoneManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat

/** 알림의 글과 소리. 글은 native/README.md 의 표 그대로다. 회원 이름은 넣지 않는다 */
class Notes(private val c: Context) {
    private val nm = c.getSystemService(NotificationManager::class.java)
    private var alertId = (nm.activeNotifications.maxOfOrNull { it.id } ?: 0).let { if (it >= ALERTS) it - ALERTS + 1 else 0 }      // 꺼지기 전의 녹음기가 낸 것과 번호가 겹치지 않게
    private val ids = HashMap<String, Int>()

    init {
        // 늘 떠 있는 표시: 소리도 진동도 없다. 중요도를 낮추면 잠금 화면에서 빠지는 폰이 있어 보통으로 둔다.
        nm.createNotificationChannel(NotificationChannel(REC, "녹음 중 표시", NotificationManager.IMPORTANCE_DEFAULT).apply {
            description = "녹음하는 동안 떠 있는 표시"
            setSound(null, null); enableVibration(false); setShowBadge(false); lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        })
        nm.createNotificationChannel(NotificationChannel(ALERT, "녹음 멈춤 알림", NotificationManager.IMPORTANCE_HIGH).apply {
            description = "녹음이 멈추거나 수업 시간이 끝났을 때"
            setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
            enableVibration(true); vibrationPattern = longArrayOf(0, 500, 200, 500); lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        })
    }

    private fun tap(): PendingIntent = PendingIntent.getActivity(
        c, 0, Intent(c, MainActivity::class.java).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )

    private fun build(s: Snap?): Notification {
        val cut = s != null && s.cut != ""
        val now = System.currentTimeMillis()
        val from = when { s == null -> now; cut -> s.cutAt; s.startAt in 1..now -> s.startAt; else -> s.marks.firstOrNull()?.t ?: now }
        return NotificationCompat.Builder(c, REC)
            .setSmallIcon(kr.nationalgym.pt.link.R.drawable.ic_note)
            .setColor(0xFFFF6B00.toInt())
            .setContentTitle(if (cut) "녹음 멈춤" else "PT 수업 녹음 중")
            .setWhen(from).setShowWhen(true).setUsesChronometer(true)          // 시간은 폰이 스스로 흐르게 한다
            .setOngoing(true).setOnlyAlertOnce(true).setSilent(false)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setGroup(REC)                                                     // 묶음 이름을 따로 두지 않으면 폰이 끊김 알림과 한 덩어리로 접어 흐르는 시간이 가려진다
            .setLocalOnly(true)                                                // 워치에는 끊김 알림만 넘긴다(표시는 워치 앱이 따로 보인다)
            .setRequestPromotedOngoing(true)                                   // 안드로이드 16부터: 상태 표시줄과 잠금 화면 위쪽에 크게
            .setContentIntent(tap())
            .build()
    }

    @SuppressLint("InlinedApi")                                                 // 안드로이드 10에는 없는 종류인데 ServiceCompat 이 알아서 뺀다
    fun front(s: RecService) = ServiceCompat.startForeground(s, ONGOING, build(null), ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
    fun ongoing(s: RecService?, snap: Snap) { if (s != null) nm.notify(ONGOING, build(snap)) }

    /** 같은 일로 다시 알릴 때는 앞의 것을 지우고 새로 낸다. 같은 알림을 고치기만 하면 워치가 다시 울리지 않을 수 있다 */
    fun alert(kind: String, nth: Int, s: Snap) {
        val (title, text) = when (kind) {
            Alerts.DEAD -> "소리가 들어오지 않습니다" to "마이크 전원과 연결을 확인하세요."
            Alerts.END -> "수업 시간이 끝났습니다" to "앱을 열어 수업을 종료하세요. 녹음은 아직 켜져 있습니다."
            Alerts.UNTIL -> "녹음을 껐습니다" to "수업이 끝난 지 오래되어 녹음을 껐습니다. 앱을 열어 마무리하세요."
            else -> "녹음이 멈췄습니다" to when (s.cut) {
                "call" -> "통화가 끝나면 이어서 녹음합니다. 이어지지 않으면 앱을 여세요."
                "busy" -> "다른 앱이 마이크를 쓰고 있습니다. 그 앱을 닫거나 이 앱을 여세요."
                "disk" -> "폰의 저장 공간이 모자랍니다. 사진이나 동영상을 지우면 이어집니다."
                else -> "앱을 열고 녹음 표시를 확인하세요."
            }
        }
        clear(kind)
        val id = ALERTS + (alertId++ % 100)
        ids[kind] = id
        nm.notify(id, NotificationCompat.Builder(c, ALERT)
            .setSmallIcon(kr.nationalgym.pt.link.R.drawable.ic_note).setColor(0xFFFF6B00.toInt())
            .setContentTitle(title).setContentText(text).setStyle(NotificationCompat.BigTextStyle().bigText(text))
            // 수업 소리를 잃고 있는 때는 알람으로 알린다. 알람이 아니면 요즘 안드로이드가 스스로 약하게 하거나 소리 없이 두고(1분 안의 두 번째 알림,
            // 폰을 켜거나 비행기 모드를 끈 뒤 2분), 방해 금지에서도 감춘다. 무음 · 진동으로 둔 것은 알람이어도 그대로 따른다.
            .setCategory(if (kind == Alerts.CUT || kind == Alerts.DEAD) NotificationCompat.CATEGORY_ALARM else NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_HIGH).setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setWhen(System.currentTimeMillis()).setShowWhen(true).setAutoCancel(true).setContentIntent(tap()).setGroup("$ALERT-$kind")
            // 워치 앱은 이 표가 붙은 알림만 워치로 넘어오지 않게 한다(wear 의 Hub). 끊김은 워치 앱이 스스로 알리기 때문이다. 워치 앱이 없으면 모두 넘어간다
            .extend(NotificationCompat.WearableExtender().apply { if (kind == Alerts.CUT && s.on) setBridgeTag(kr.nationalgym.pt.link.Link.BRIDGE) })
            .build())
        android.util.Log.i("ngpt", "alert $kind $nth '$title' cut='${s.cut}'")
    }

    fun clear(kind: String) { ids.remove(kind)?.let { nm.cancel(it) } }

    /** 앱을 열었다. 이 앱이 낸 알림을 모두 거둔다(프로세스가 바뀌어 번호를 잊은 것까지) */
    fun clearAll() {
        ids.clear()
        for (n in nm.activeNotifications) if (n.id >= ALERTS && n.id < ALERTS + 100) nm.cancel(n.id)
    }

    companion object {
        const val REC = "rec"; const val ALERT = "alert"
        const val ONGOING = 1; const val ALERTS = 100
    }
}
