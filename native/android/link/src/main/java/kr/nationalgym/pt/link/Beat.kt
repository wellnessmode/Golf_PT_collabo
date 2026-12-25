package kr.nationalgym.pt.link

/**
 * 폰이 언제 워치에 말할지만 정한다. 시계를 밖에서 받아 컴퓨터에서 시험한다(LinkTest).
 *   - 상태가 바뀌면 바로, 그대로면 15초마다.
 *   - 끊겨 있으면 3초 · 62초 · 182초에 한 번 더. 워치의 시계는 화면이 꺼지면 함께 잠들어서, 떨려야 할 때에 폰이 깨워 준다.
 *   - 막 켜졌거나 막 이어졌으면 2초 뒤에 한 번 더. 그때의 첫 말에는 소리 크기가 없어서, 15초 동안 막대가 비어 보인다.
 *   - 소리 크기는 앞의 말 뒤로 가장 컸던 것을 보낸다. 말과 말 사이의 조용한 순간이 걸려 '소리 없음'처럼 보이지 않게.
 */
class Beat(private var n: Long) {
    enum class Due { NO, SAME, CHANGED }

    private var last: Word? = null
    private var at = 0L
    private var cutFrom = 0L
    private var lv = 0

    /** w 의 차례와 소리 크기는 보지 않아도 된다. 보낼 때이면 to 에 다 채운 말을 넘긴다 */
    @Synchronized fun tick(w: Word, mono: Long, to: (Word, Due) -> Unit) {
        lv = maxOf(lv, w.lv)
        val was = last
        val due = when {
            was == null && w.s == "off" -> Due.NO                                     // 켠 적이 없으면 할 말도 없다
            !w.same(was) -> { if (w.s == "cut" && (was?.s != "cut" || was.cutAt != w.cutAt)) cutFrom = mono; Due.CHANGED }
            w.s == "off" -> Due.NO
            mono - at >= EVERY -> Due.SAME
            w.s == "rec" && !w.dead && was!!.lv == 0 && lv > 0 && mono - at >= FIRST -> Due.SAME
            w.s == "cut" && Watch.CUT.any { at - cutFrom < it && mono - cutFrom >= it } -> Due.SAME
            else -> Due.NO
        }
        if (due == Due.NO) return
        val x = w.copy(n = ++n, lv = if (w.s == "rec" && !w.dead) lv else 0)
        last = x; at = mono; lv = 0
        to(x, due)
    }

    /** 워치가 물었다. 지금 것을 다시 보낸다 */
    @Synchronized fun again(t: Long): Word? = last?.takeIf { it.s != "off" }?.copy(n = ++n, t = t)

    /** 앞의 녹음기가 말없이 꺼졌다 */
    @Synchronized fun gone(t: Long) = Word(++n, "off", why = "err", t = t)

    companion object { const val EVERY = 15_000L; const val FIRST = 2_000L }
}
