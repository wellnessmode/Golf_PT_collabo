package kr.nationalgym.pt

/**
 * 언제 알림을 낼지만 정한다(글과 소리는 Notes). 시계를 밖에서 받아 컴퓨터에서 시험한다(AlertsTest).
 *   - 앱이 화면에 보이는 동안에는 내지 않는다. 웹 화면이 띄운다.
 *   - 끊김은 3초 넘게 이어질 때, 그리고 1분과 3분 뒤에 한 번씩 더. 모두 세 번까지.
 */
class Alerts(private val show: (kind: String, nth: Int, s: Snap) -> Unit, private val hide: (kind: String) -> Unit) {
    private var cutFrom = -1L
    private var cutN = 0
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
            val age = mono - cutFrom
            if (!visible && cutN < WHEN.size && age >= WHEN[cutN]) {
                cutN++
                val nth = cutN
                while (cutN < WHEN.size && WHEN[cutN] < age + 30_000L) cutN++   // 앱을 보다가 나온 경우: 두 번을 잇달아 울리지 않는다
                put(CUT, nth, s)
            }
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
        val WHEN = longArrayOf(3_000L, 60_000L, 180_000L)
    }
}
