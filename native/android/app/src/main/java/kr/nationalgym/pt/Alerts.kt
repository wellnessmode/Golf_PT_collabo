package kr.nationalgym.pt

/**
 * 언제 어떤 글로 알릴지만 정한다(폰에 띄우고 울리는 일은 Notes). 시계를 밖에서 받아 컴퓨터에서 시험한다(AlertsTest).
 *   - 앱이 화면에 보이는 동안에는 내지 않는다. 웹 화면이 띄운다.
 *   - 끊김과 소리 없음은 3초 넘게 이어질 때, 그리고 1분과 3분 뒤에 한 번씩 더. 모두 세 번까지.
 *   - 다시 알리는 때는 앞의 알림부터 잰다. 요즘 안드로이드는 같은 앱의 알림이 1분 안에 또 오면 소리와 진동을
 *     스스로 약하게 하므로(알림 잦아들기, 처음부터 켜져 있다) 1분을 조금 넘겨서 낸다.
 */
class Alerts(private val show: (kind: String, nth: Int, s: Snap) -> Unit, private val hide: (kind: String) -> Unit) {
    /** 풀릴 때까지 다시 알리는 일 */
    private inner class Nag(private val kind: String) {
        private var from = -1L                                       // 시작한 때(아니면 -1)
        private var n = 0
        private var at = 0L                                          // 마지막으로 알린 때
        fun tick(yes: Boolean, s: Snap, mono: Long, visible: Boolean) {
            if (!yes) { if (from >= 0) { reset(); off(kind) }; return }
            if (from < 0) from = mono
            if (!visible && n < WAIT.size && mono - (if (n == 0) from else at) >= WAIT[n]) { at = mono; put(kind, ++n, s) }
        }
        fun reset() { from = -1; n = 0 }
    }
    private val cut = Nag(CUT)
    private val dead = Nag(DEAD)
    private var endDone = 0L
    private var wasOn = false
    private val shown = HashSet<String>()

    @Synchronized fun tick(s: Snap, mono: Long, visible: Boolean) {
        if (visible) clear()

        if (s.on && !wasOn) {
            clear(); cut.reset(); dead.reset()
            endDone = if (s.endAt > 0 && s.now >= s.endAt) s.endAt else 0L      // 끝날 시각이 지난 뒤에 켰으면 새삼 알리지 않는다
        }

        cut.tick(s.on && s.cut != "", s, mono, visible)
        dead.tick(s.on && s.dead, s, mono, visible)                  // 가장 흔한 까닭은 무선 마이크의 송신기가 꺼진 것이다. 한 번만 알리면 놓친 수업은 끝까지 빈 소리다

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
        const val CUT = "cut"; const val DEAD = "dead"; const val END = "end"; const val UNTIL = "until"; const val MISS = "miss"
        val WAIT = longArrayOf(3_000L, 62_000L, 120_000L)            // 첫 번째는 끊긴 때부터, 다음은 앞의 알림부터

        /** 제목과 글. native/README.md 의 표 그대로다. 회원 이름은 넣지 않는다 */
        fun words(kind: String, s: Snap): Pair<String, String> = when (kind) {
            DEAD -> "소리가 들어오지 않습니다" to "마이크 전원과 연결을 확인하세요."
            END -> "수업 시간이 끝났습니다" to if (s.cut == "") "앱을 열어 수업을 종료하세요. 녹음은 아직 켜져 있습니다." else "앱을 열어 수업을 종료하세요."
            UNTIL -> "녹음을 껐습니다" to "수업이 끝난 지 오래되어 녹음을 껐습니다. 앱을 열어 마무리하세요."
            MISS -> "녹음이 켜지지 않았습니다" to "앱을 여세요. 열면 녹음을 시작합니다."
            else -> "녹음이 멈췄습니다" to when (s.cut) {
                "call" -> "통화가 끝나면 이어서 녹음합니다. 이어지지 않으면 앱을 여세요."
                "busy" -> "다른 앱이 마이크를 쓰고 있습니다. 그 앱을 닫거나 이 앱을 여세요."
                "disk" -> "폰의 저장 공간이 모자랍니다. 사진이나 동영상을 지우면 이어집니다."
                else -> "앱을 열고 녹음 표시를 확인하세요."
            }
        }
    }
}
