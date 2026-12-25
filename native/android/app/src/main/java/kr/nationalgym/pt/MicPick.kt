package kr.nationalgym.pt

/** 폰에 이어진 마이크 하나. key 는 꽂을 때마다 폰이 새로 붙이는 번호 */
class MicItem(val id: String, val label: String, val ext: Boolean, val key: Int = 0)

/**
 * 어느 마이크로 녹음할지 고른다. 고른 것이 있으면 그것, 없으면 바깥 마이크부터.
 * 꽂혀 있는데 켜지지 않거나 아무것도 주지 않는 마이크에 매달리면 수업 소리를 통째로 놓친다.
 * 그런 것은 뺐다 꽂을 때까지(key 가 바뀔 때까지) 건너뛰고 다음 것을, 끝에는 폰 마이크를 쓴다.
 */
class MicPick {
    private val fails = HashMap<Int, Int>()

    /** all 의 마지막은 언제나 폰 마이크다 */
    @Synchronized fun pick(all: List<MicItem>, want: String): MicItem {
        val ok = all.filter { !it.ext || (fails[it.key] ?: 0) < TRIES }
        return ok.firstOrNull { it.id == want } ?: ok[0]
    }

    /** 켜지지 않았거나 켜자마자 끊겼다. dead 면 켜져 있는데도 아무것도 주지 않았다 */
    @Synchronized fun failed(i: MicItem, dead: Boolean = false) { if (i.ext) fails[i.key] = if (dead) TRIES else (fails[i.key] ?: 0) + 1 }
    @Synchronized fun works(i: MicItem) { fails.remove(i.key) }
    @Synchronized fun forget() { fails.clear() }

    /** 될 때까지 차례로 켜 본다. 통화나 허용 때문이거나 폰 마이크까지 안 되면 그 마이크 탓이 아니므로 없던 일로 한다 */
    fun <T> open(list: () -> List<MicItem>, want: String, pause: (Long) -> Unit, f: (MicItem) -> T): T {
        val bad = ArrayList<MicItem>()
        while (true) {
            val all = list(); val i = if (bad.size > TRIES) all.last() else pick(all, want)      // 줄이 헐거워 자꾸 새로 꽂히는 마이크에 붙들리지 않게 한다
            try { return f(i) } catch (e: SourceError) {
                if (!i.ext || e.why == "call" || e.why == "perm") { bad.forEach { works(it) }; throw e }
                bad.add(i); failed(i); pause(250)                   // 갓 꽂은 마이크는 조금 뒤에야 켜지기도 한다
            }
        }
    }

    companion object { const val TRIES = 3 }
}
