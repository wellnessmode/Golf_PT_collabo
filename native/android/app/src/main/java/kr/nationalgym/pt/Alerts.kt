package kr.nationalgym.pt

/**
 * 언제 알림을 낼지만 정한다(글과 소리는 Notes). 시계를 밖에서 받아 컴퓨터에서 시험한다(AlertsTest).
 *   - 앱이 화면에 보이는 동안에는 내지 않는다. 웹 화면이 띄운다.
 *   - 끊김은 3초 넘게 이어질 때, 그리고 1분과 3분 뒤에 한 번씩 더. 모두 세 번까지.
 *   - 다시 알리는 때는 앞의 알림부터 잰다. 요즘 안드로이드는 같은 앱의 알림이 1분 안에 또 오면 소리와 진동을
 *     스스로 약하게 하므로(알림 잦아들기, 처음부터 켜져 있다) 1분을 조금 넘겨서 낸다.
 */
class Alerts(private val show: (kind: String, nth: Int, s: Snap) -> Unit, private val hide: (kind: String) -> Unit) {
    private var cutFrom = -1L                                        // 끊긴 때(끊기지 않았으면 -1)
    private var cutN = 0
    private var cutAt = 0L                                           // 끊김을 마지막으로 알린 때
    private var dead = false
    private var endDone = 0L
    private var wasOn = false
    private val shown = HashSet<String>()

    @Synchronized fun tick(s: Snap, mono: Long, visible: Boolean) {
        if (visible) clear()

        if (s.on && !wasOn) {
            clear(); cutFrom = -1; cutN = 0; dead = false
            endDone = if (s.endAt > 0 && s.now >= s.endAt) s.endAt else 0L      // 끝날 시각이 지난 뒤에 켰으면 새삼 알리지 않는다
        }

        if (s.on && s.cut != "") {
            if (cutFrom < 0) { cutFrom = mono; cutN = 0 }
            if (!visible && cutN < WAIT.size && mono - (if (cutN == 0) cutFrom else cutAt) >= WAIT[cutN]) { cutAt = mono; put(CUT, ++cutN, s) }
        } else if (cutFrom >= 0) { cutFrom = -1; cutN = 0; off(CUT) }

        if (s.on && s.dead) { if (!dead && !visible) { dead = true; put(DEAD, 1, s) } }
        else if (dead) { dead = false; off(DEAD) }

        if (s.on && s.endAt > 0 && s.now >= s.endAt) {
            if (endDone != s.endAt) { endDone = s.endAt; if (!visible) put(END, 1, s) }
        } else off(END)

        if (wasOn && !s.on) {
            off(CUT); off(DEAD); off(END)
            if (!visible) when (s.end) { "until" -> put(UNTIL, 1, s); "err", "perm" -> put(CUT, 1, s) }
        }
        wasOn = s.on
    }

    private fun put(k: String, nth: Int, s: Snap) { shown.add(k); show(k, nth, s) }
    private fun off(k: String) { if (shown.remove(k)) hide(k) }
    private fun clear() { for (k in shown.toList()) off(k) }

    companion object {
        const val CUT = "cut"; const val DEAD = "dead"; const val END = "end"; const val UNTIL = "until"
        val WAIT = longArrayOf(3_000L, 62_000L, 120_000L)            // 첫 번째는 끊긴 때부터, 다음은 앞의 알림부터
    }
}
