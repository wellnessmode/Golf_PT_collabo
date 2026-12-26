package kr.nationalgym.pt.link

/** 워치에 보일 것 하나. 그리는 일은 FaceView 가 한다 */
data class Look(
    val face: Face,
    val big: String = "", val mid: String = "", val small: String = "",
    val turn: Float = 0f,            // 둘레 고리가 찬 만큼 0~1
    val bars: Int = 0,               // 소리 막대 0~5
    val dead: Boolean = false,       // 소리가 들어오지 않는다
    val say: String = ""             // 화면을 읽어 주는 말. 1초마다 바뀌지 않게 분까지만 말한다
)
enum class Face { NONE, REC, CUT, BACK, END, LOST }
enum class Buzz { CUT, BACK, END, LOST }

/**
 * 워치가 지금 무엇을 보일지, 언제 떨릴지 정한다. 안드로이드를 모른다(LinkTest).
 *
 * 시계: 폰과 워치의 시계는 서로 다를 수 있고, 어느 쪽이든 갑자기 바뀔 수 있다. 그래서 워치의 벽시계로 폰의 때를 재지 않는다.
 * 말이 닿을 때마다 (폰이 보낸 때 − 워치가 켜진 뒤로 흐른 시간)을 적어 두고, 가까운 네 번 가운데 가장 큰 것을 쓴다.
 * 오는 데 걸린 시간만큼 작아질 뿐 커지는 일은 없어서, 가장 큰 것이 참에 가장 가깝다. 폰의 시계를 뒤로 돌려도 네 번(1분)이면 따라간다.
 * 2분보다 오래된 것은 쓰지 않는다. 앞 수업 뒤에 폰의 시계를 고쳤으면 그 어긋남이 새 수업에 남기 때문이다.
 */
class Watch(private val mono: () -> Long, private val wall: () -> Long) {
    private var w: Word? = null
    private var live = false                                 // 지금 켜진 뒤로 폰의 말을 직접 들었는가
    private var heard = 0L                                   // 마지막 소식을 들은 때(mono)
    private val offs = ArrayDeque<Pair<Long, Long>>()        // 들은 때(mono), 폰의 시각 − mono
    private var off = 0L                                     // 폰의 시각 − mono
    private var backTill = 0L
    private val due = ArrayDeque<Buzz>()
    private var cutBuzz = 0; private var cutKey = 0L         // 이 끊김에 몇 번 떨렸나
    private var endKey = 0L; private var lostKey = 0L        // lostKey: 이 소식을 끝으로 끊겼다고 떨린 적이 있다
    private var beganKey = 0L                                // 화면을 스스로 연 녹음(시작한 때)

    /** 폰의 말이 닿았다. 새로 받아들였으면 true */
    @Synchronized fun heard(x: Word): Boolean {
        val old = w; val m = mono()
        // 같은 때에 보낸 말들은 차례가 뒤바뀌어 닿기도 한다. 차례가 크게 뒤로 갔으면 폰의 녹음기가 새로 켜진 것이다(시계를 뒤로 돌린 폰)
        if (live && old != null && x.n <= old.n && old.n - x.n < 1_000) return false
        if (!live) offs.clear()
        live = true
        offs.addLast(m to x.t - m); while (offs.size > 4 || m - offs.first().first > 2 * MIN) offs.removeFirst()
        off = offs.maxOf { it.second }
        take(x, m)
        return true
    }

    /** 폰이 놓아 둔 마지막 상태(데이터 항목). fresh 는 방금 바뀌었다는 소식, 아니면 앱을 켜며 읽은 것 */
    @Synchronized fun kept(x: Word, fresh: Boolean): Boolean {
        val old = w; val m = mono()
        if (old != null && x.n <= old.n) return false
        // 놓아 둔 지 얼마나 된 것인지 모른다. 폰의 말을 직접 듣기 전까지는 두 시계가 같다고 본다. 다만 적은 때보다 앞일 수는 없다
        if (!live) { off = maxOf(wall() - m, x.t - m); if (hold == 0L) hold = m + LOST }
        take(x, if (fresh) m else maxOf(minOf(m, x.t - off), lostKey))
        return true
    }

    private fun take(x: Word, news: Long) {
        val old = w; val m = mono()
        w = x; heard = news
        if (news > lostKey) lostKey = 0
        if (x.s != "rec" || x.gap < 1_000) backTill = 0
        if (x.s == "off") { due.clear(); return }
        // 이어졌다는 소식이 조금 늦게 닿아도 그때부터 8초를 보인다. 1초도 안 빠진 것(마이크를 바꿔 잡은 때)은 보이지 않는다
        if (x.s == "rec" && x.gap >= 1_000 && x.backAt > 0 && x.backAt != old?.backAt && now() - x.backAt < (if (old == null) BACK else 30_000)) {
            backTill = m + BACK
            if (cutBuzz > 0) due.addLast(Buzz.BACK)          // 멈췄다고 떨린 적이 있을 때만. 잠깐 끊긴 것은 화면으로만 알린다
        }
        if (x.s == "rec") cutBuzz = 0
        tick()
    }

    private fun now() = mono() + off
    private fun left(x: Word) = x.end - now()

    private fun face(): Face {
        val x = w ?: return Face.NONE; val m = mono()
        return when {
            x.s == "off" || m >= over(x) -> Face.NONE
            m >= lostAt() -> Face.LOST
            x.s == "cut" -> Face.CUT
            m < backTill -> Face.BACK
            x.end > 0 && left(x) <= END -> Face.END
            else -> Face.REC
        }
    }

    // 앱이 막 켜져 놓아 둔 것부터 읽었으면, 묵었어도 먼저 보이고 '확인 안 됨'은 이때(mono)까지 미룬다. 앱을 켠 것이 폰의 말이면 그 말이 곧 닿으므로,
    // 묵은 것만 보고 소식이 끊겼다고 떨리면 틀린 말이 된다. 이미 끊긴 줄 알고 있으면 미루지 않는다
    private var hold = 0L
    private fun lostAt() = if (live || heard == lostKey) heard + LOST else maxOf(heard + LOST, hold)
    /** 사람이 화면을 열었다. 폰에 묻고 45초를 기다려 본다 */
    @Synchronized fun open() { hold = mono() + LOST }
    /**
     * 소식이 없다는 알람이 울렸다. due 는 그 알람을 건 때, 곧 소식이 45초 없게 되는 때다(알람은 그보다 일찍 울리기도 한다).
     * 그 사이에 소식이 와 있거나 아직 멀었으면 false 다. 아니면 폰에 묻고, due 까지 그리고 적어도 wait 만큼 기다려 본다.
     * wait 안에 due 가 되면 다시 걸지 않는다. 알람은 due 보다 몇 ms 일찍 울리기도 하는데, 시스템이 가까운 알람을 5초 뒤로 미루기 때문이다
     */
    @Synchronized fun late(due: Long, wait: Long): Boolean { val m = mono(); if (live && m + wait < lostAt()) return false; hold = maxOf(due, m + wait); return true }

    /** 소식이 끊긴 채로 언제까지 붙들고 있을지. 예정 끝에서 20분(폰이 스스로 끄는 때)이 지나고도 30분 동안 소식이 없으면 끝난 수업이다 */
    private fun over(x: Word) = maxOf(heard + GIVE_UP, if (x.end > 0) x.end - off + 20 * MIN else 0)

    /** 때가 되어 떨릴 것이 있는지 본다. 말이 닿을 때, 화면이 보이는 동안 1초마다, 알람이 울릴 때 부른다 */
    @Synchronized fun tick(): Face {
        val f = face(); val x = w ?: return f
        if (f == Face.NONE) beganKey = 0
        if (f == Face.CUT) {
            if (cutKey != x.cutAt) { cutKey = x.cutAt; cutBuzz = 0 }
            val age = now() - x.cutAt; val k = CUT.count { age >= it }
            if (k > cutBuzz) { cutBuzz = k; due.addLast(Buzz.CUT) }                    // 늦게 알았으면 밀린 것까지 한 번만
        }
        // 끝나기 5분 전. 4분 아래로 남아서야 알게 된 것은 새삼 떨리지 않는다
        if ((f == Face.END || f == Face.BACK && x.end > 0 && left(x) <= END) && endKey != x.end) { endKey = x.end; if (left(x) > END - MIN) due.addLast(Buzz.END) }
        if (f == Face.LOST) { if (lostKey != heard) { lostKey = heard; due.addLast(Buzz.LOST) } }
        return f
    }

    @Synchronized fun buzz(): Buzz? = due.removeFirstOrNull()

    /** 새 녹음이 시작되었는가. 녹음 하나에 한 번만 true 다. 이때 워치 화면을 스스로 연다 */
    @Synchronized fun began(): Boolean {
        val x = w ?: return false
        if (face() == Face.NONE || beganKey != 0L && kotlin.math.abs(x.at - beganKey) < 10 * MIN) return false       // 수업 시각을 조금 고친 것은 같은 녹음이다
        beganKey = x.at.coerceAtLeast(1); return true
    }

    /** 앱이 꺼졌다가 다시 켜져도 같은 일로 두 번 떨리거나 화면을 두 번 열지 않게 적어 두는 것. boot: 워치를 몇 번째 켰는가(흐른 시간은 켤 때마다 0부터다) */
    @Synchronized fun memory(boot: Int) = "$cutKey,$cutBuzz,$endKey,$lostKey,$beganKey,$boot"
    @Synchronized fun remember(s: String?, boot: Int) {
        val a = s?.split(',')?.mapNotNull { it.toLongOrNull() } ?: return
        if (a.size != 6) return
        cutKey = a[0]; cutBuzz = a[1].toInt(); endKey = a[2]; beganKey = a[4]
        if (a[5] == boot.toLong()) lostKey = a[3]
    }

    /** 폰의 말이 없어도 스스로 달라져야 하는 때(mono). 알람을 여기에 건다. 없으면 0 */
    @Synchronized fun next(): Long { val x = w ?: return 0; return when (face()) { Face.NONE -> 0; Face.LOST -> over(x); else -> lostAt() } }

    /** 화면의 글이 다음에 바뀔 때까지(ms). 화면이 보이는 동안 이만큼 쉬고 다시 그린다. 저절로 바뀔 것이 없으면 0 */
    @Synchronized fun wait(): Long {
        val x = w ?: return 0
        return when (face()) { Face.NONE -> 0; Face.LOST -> MIN - (mono() - heard) % MIN; else -> 1_000 - Math.floorMod(now() - (if (x.s == "cut") x.cutAt else x.at), 1_000L) }
    }

    /** 시작한 때와 끊긴 때를 워치가 켜진 뒤로 흐른 시간으로. 알림의 흐르는 시간에 쓴다 */
    @Synchronized fun from(): Long { val x = w ?: return 0; return if (x.s == "cut") x.cutAt - off else x.at - off }
    /** 끝날 때(폰의 시각). 모르면 0 */
    @Synchronized fun end() = w?.end ?: 0
    /** 마지막 소식을 들은 때(mono) */
    @Synchronized fun news() = heard
    @Synchronized fun on() = face() != Face.NONE
    /** 폰이 통화하느라 멈췄는가 */
    @Synchronized fun calling() = w?.let { it.s == "cut" && it.why == "call" } == true

    /** 지금 보일 것. dim 은 어두운 화면(1분에 한 번만 그린다): 초를 보이지 않는다 */
    @Synchronized fun look(dim: Boolean = false): Look {
        val x = w; val f = face().let { if (dim && it == Face.BACK) Face.REC else it }       // 어두운 화면은 1분에 한 번만 그려서 8초짜리를 보일 수 없다
        if (x == null || f == Face.NONE) return Look(Face.NONE, "녹음 없음", "폰에서 녹음을 켜면", "여기에 보입니다", say = "녹음 없음. 폰에서 녹음을 켜면 여기에 보입니다.")
        val now = now(); val gone = (now - x.at).coerceAtLeast(0); val left = left(x)
        val turn = if (x.end > x.at) (gone.toFloat() / (x.end - x.at)).coerceIn(0f, 1f) else 0f
        val rest = if (x.end <= 0) "" else rest(left)
        val mins = "${gone / MIN}분"
        return when (f) {
            Face.CUT -> { val a = age(now - x.cutAt, dim); Look(f, "녹음 멈춤", a, "폰에서 앱을 여세요", say = "녹음 멈춤. ${age(now - x.cutAt, true)}. 폰에서 앱을 여세요.") }
            Face.BACK -> { val a = time(x.gap); Look(f, "다시 녹음 중", "$a 빠짐", turn = turn, say = "다시 녹음 중. $a 빠짐.") }
            Face.LOST -> { val a = ((mono() - heard) / MIN).coerceAtLeast(1); Look(f, "확인 안 됨", "폰을 확인하세요", "${a}분째 소식 없음", say = "확인 안 됨. 폰을 확인하세요. ${a}분째 소식 없음.") }
            Face.END -> Look(f, rest, if (dim) "녹음 $mins" else "녹음 ${clock(gone)}", turn = turn, bars = x.lv, dead = x.dead, say = "녹음 중. $rest. 녹음 $mins.")
            else -> Look(f, if (dim) mins else clock(gone), "", rest, turn, x.lv, x.dead, "녹음 중. $mins 지남." + (if (rest == "") "" else " $rest.") + if (x.dead) " 소리가 들어오지 않습니다." else "")
        }
    }

    companion object {
        /**
         * due 에 울리게 하려면 알람을 언제에 걸어야 하는가(지금은 m). 정확한 알람은 사람이 따로 허락해야 해서 쓰지 않는다.
         * 정확하지 않은 알람은 기다리는 시간의 4분의 3까지 늦춰질 수 있고, 안드로이드 12부터는 거의 늘 그 끝에 울린다. 그래서 그 끝이 due 가 되게 당긴다.
         * 일찍 울리면 남은 만큼 다시 건다. 10초 안의 것은 시스템이 늦추지 않으므로 그대로 걸고, 1분보다 먼 것은 조금 늦어도 된다
         */
        fun ring(m: Long, due: Long): Long { val d = due - m; return if (d in 10_000..MIN) m + d * 4 / 7 else due }

        const val MIN = 60_000L
        const val LOST = 45_000L                             // 이만큼 소식이 없으면 '확인 안 됨'
        const val BACK = 8_000L                              // '다시 녹음 중'을 보이는 동안
        const val END = 5 * MIN
        const val GIVE_UP = 30 * MIN
        /** 멈췄다고 떨리는 때: 끊긴 때부터 3초 · 62초 · 182초. 폰의 알림(Alerts)과 같다 */
        val CUT = longArrayOf(3_000, 62_000, 182_000)

        /** 23:41. 한 시간이 넘어도 분으로 센다 */
        fun clock(ms: Long): String { val s = ms / 1_000; return "${s / 60}:${(s % 60).toString().padStart(2, '0')}" }
        /** 1분 12초 */
        fun time(ms: Long): String { val s = (ms / 1_000).coerceAtLeast(0); return if (s < 60) "${s}초" else "${s / 60}분 ${s % 60}초" }
        /** 1분 12초째. 어두운 화면에서는 1분째 */
        fun age(ms: Long, dim: Boolean): String = if (!dim) time(ms) + "째" else if (ms < MIN) "방금 멈춤" else "${ms / MIN}분째"
        /** 26분 남음. 가까운 분으로 맞춘다. 끝날 때가 지나면 얼마나 지났는지 */
        fun rest(ms: Long): String = if (ms > 0) "${((ms + 30_000) / MIN).coerceAtLeast(1)}분 남음" else if (ms > -MIN) "끝날 시간" else "${-ms / MIN}분 지남"
    }
}
