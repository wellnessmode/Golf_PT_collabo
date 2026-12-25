package kr.nationalgym.pt

import java.io.IOException
import kotlin.math.abs
import kotlin.math.log10
import kotlin.math.sqrt

/** 소리가 나오는 곳. 진짜 마이크(MicSource)이거나 시험용이다 */
interface Source {
    val id: String
    val label: String
    val ext: Boolean
    /** 지금 들어와 있는 만큼만 읽는다(기다리지 않는다). 0 이면 아직 없음, 0 보다 작으면 못 쓰게 됨 */
    fun read(buf: ShortArray): Int
    /** 폰이 이 앱의 마이크 소리를 막고 있으면 그 까닭('call' 'busy' 'perm', 아직 모르면 '?'), 아니면 ''. now 면 지금 바로 다시 묻는다 */
    fun muted(now: Boolean): String
    /** 쓰던 마이크가 빠졌거나 더 나은 마이크가 꽂혀서 다시 잡아야 하면 true */
    fun moved(): Boolean
    fun close()
}

class SourceError(val why: String, msg: String) : Exception(msg)

interface Clock {
    /** 1970년 기준 ms(사용자가 폰 시계를 바꾸면 같이 바뀐다) */
    fun wall(): Long
    /** 폰이 켜진 뒤 흐른 ms(바뀌지 않는다) */
    fun mono(): Long
}

/** 어느 순간의 녹음 상태. 다리의 S 와 같은 이름을 쓴다 */
class Snap(
    val on: Boolean = false, val rid: String = "", val cut: String = "", val cutAt: Long = 0, val end: String = "",
    val total: Long = 0, val kept: Long = 0, val marks: List<Mark> = emptyList(), val label: String = "", val ext: Boolean = false,
    val lv: Double = 0.0, val pk: Double = 0.0, val rms: Double = 0.0, val real: Long = 0, val now: Long = 0,
    // 아래는 알림과 워치가 쓴다
    val startAt: Long = 0, val endAt: Long = 0, val until: Long = 0,
    val dead: Boolean = false, val gap: Long = 0, val backAt: Long = 0, val mic: String = ""
)

/**
 * 녹음기의 머리. 소리를 읽어 보관함에 쓰고, 끊김과 이어짐을 판단한다.
 * 한 실(thread)에서만 부른다. 시계와 마이크를 밖에서 받아서, 컴퓨터에서 통화·마이크 빠짐·시간 지남을 그대로 흉내 내어 시험한다(EngineTest).
 */
class Engine(
    private val store: Store,
    private val clock: Clock,
    private val open: (mic: String) -> Source,
    private val room: () -> Long,                       // 남은 저장 공간(바이트)
    private val changed: (Snap) -> Unit                 // 켜짐·꺼짐·끊김·이어짐·마이크 바뀜
) {
    @Volatile var snap = Snap(); private set
    /** start 뒤에 마이크에서 소리가 한 번이라도 왔는가 */
    @Volatile var heard = false; private set

    private var on = false
    private var rid = ""
    private var mic = ""
    private var end = ""
    private var startAt = 0L; private var endAt = 0L; private var until = 0L
    private var src: Source? = null
    private var label = ""; private var ext = false

    private var cut = ""; private var cutAt = 0L
    private var byMute = false                          // 마이크는 잡고 있는데 폰이 소리를 막은 끊김
    private var openMute = 0L                           // 막힘이 풀린 뒤 빈 소리만 온 때(mono)
    private var gap = 0L; private var backAt = 0L

    private var retryAt = 0L; private var backoff = 0L
    private var dataAt = 0L                             // 마지막으로 소리가 온 때(mono)
    private var openedAt = 0L
    private var muteAt = 0L                             // 마지막으로 막힘을 물은 때(mono)
    private var unsureAt = 0L                           // 막혔는데 까닭을 모르기 시작한 때(mono)
    private var syncAt = 0L; private var roomAt = 0L

    private var refO = 0L; private var refMono = 0L; private var refWall = 0L       // 마지막 표시(시각 맞춤의 기준)

    // 완전한 0 만 이어지면 잠깐 쥐고 있다가 쓴다. 폰이 소리를 막기 시작하면 0 이 먼저 오고 알림은 조금 뒤에 오기 때문이다.
    private var held = 0; private var heldT = 0L; private var zeroOk = false

    private val win = ArrayDeque<DoubleArray>()         // 마지막 0.25초: 길이, 가장 큰 값, 제곱의 합
    private var pk = 0.0; private var rms = 0.0; private var real = 0L; private var liveFrom = 0L
    private val buf = ShortArray(Store.RATE * 4)
    private val zeros = ShortArray(Store.RATE)

    /**
     * 켠다. 마이크를 잡지 못하면 SourceError. 이미 같은 녹음이 켜져 있으면 시각과 마이크만 바꾸고, 끊겨 있으면 바로 다시 잡아 본다.
     * again 이면 끊기지 않았어도 마이크를 닫았다가 다시 연다(이어지고 있는데 빈 소리만 들어올 때).
     */
    fun start(rid: String, startAt: Long, endAt: Long, until: Long, mic: String, again: Boolean = false) {
        val now = clock.wall()
        val stopAt = if (until > now) until else now + MAX_MS
        if (on && this.rid == rid) {
            plan(startAt, endAt, stopAt)
            val same = mic == this.mic || mic != "" && mic == src?.id       // 새로 고른 것이 이미 쓰고 있는 마이크면 끊지 않는다
            this.mic = mic
            if (!same || again && cut == "") swap() else kick(true)
            return
        }
        if (on) finish("user")
        if (room() < ROOM_START) throw SourceError("disk", "저장 공간이 부족합니다")
        val s = open(mic)
        try {
            store.open(rid, startAt, endAt, stopAt)
        } catch (e: Exception) { s.close(); throw SourceError(if (e is IOException && Store.full(e)) "disk" else "err", "저장 공간을 쓰지 못합니다") }
        this.rid = rid; this.mic = mic; this.startAt = startAt; this.endAt = endAt; this.until = stopAt
        on = true; end = ""; cut = ""; cutAt = 0; byMute = false; gap = 0; backAt = 0
        pk = 0.0; rms = 0.0; win.clear(); real = 0
        refMono = 0; first = true; heard = false
        val m = clock.mono()
        syncAt = m; roomAt = m; liveFrom = m
        take(s, m)
        tell()
    }

    private var first = false                           // start 뒤 첫 소리를 기다리는 중

    private fun take(s: Source, m: Long) {
        src = s; label = s.label; ext = s.ext
        openedAt = m; dataAt = m; muteAt = 0; unsureAt = 0; held = 0; zeroOk = false; openMute = 0
    }

    fun plan(startAt: Long, endAt: Long, until: Long) {
        if (!on) return
        val now = clock.wall()
        this.startAt = startAt; this.endAt = endAt; this.until = if (until > now) until else this.until
        try { store.plan(this.startAt, this.endAt, this.until) } catch (e: IOException) { }      // 적지 못해도 켜져 있는 동안에는 새 시각을 따른다
        tell()
    }

    fun stop(why: String) { if (on) finish(why) }

    private fun finish(why: String) {
        if (held > 0 && cut == "" && !byMute) flushHeld()
        src?.close(); src = null
        val now = clock.wall()
        try { store.end(now, why) } catch (e: IOException) { }
        on = false; end = why; cut = ""; cutAt = 0; pk = 0.0; rms = 0.0
        tell()
    }

    /** 다시 잡을 만한 일이 생겼다(앱을 엶, 통화가 끝남, 마이크를 꽂음). 끊겨 있으면 바로 다시 잡는다 */
    fun kick(takeBack: Boolean) {
        if (!on || cut == "") return
        if (src == null) { retryAt = 0; backoff = 0; return }
        // 사용자가 이 앱을 열었으면 마이크를 새로 연다. 나중에 켠 쪽이 마이크를 가지므로 다른 앱이 쥐고 있던 것을 되찾고,
        // 폰이 막아 둔 것(perm)도 앱이 화면에 있을 때 다시 허락받는다. 안드로이드 14는 막을 까닭이 없어진 뒤에도 옛 마이크를 막아 둔 채로 두는 때가 있다.
        if (takeBack && byMute && cut != "call") { src?.close(); src = null; retryAt = 0; backoff = 0 }
    }

    private fun swap() {
        src?.close(); src = null
        lost("route", clock.wall())
        retryAt = 0; backoff = 0
    }

    private fun lost(why: String, at: Long, mute: Boolean = false) {
        if (cut == "") {
            if (held > 0 && !mute) flushHeld()
            cut = why; cutAt = at; byMute = mute
            pk = 0.0; rms = 0.0; win.clear()
            tell()
        } else {
            val same = cut == why
            byMute = mute
            if (!same) { cut = why; tell() }
        }
        held = 0; zeroOk = false; openMute = 0
    }

    private fun flushHeld() {
        while (held > 0) { val n = minOf(held, zeros.size); store.append(zeros, 0, n); held -= n }
        held = 0
    }

    private fun retryLater(m: Long) {
        backoff = if (backoff == 0L) 500L else minOf(backoff * 2, 15_000L)
        retryAt = m + backoff
    }

    /** 한 걸음. 다음에 부를 때까지 쉬어도 되는 ms 를 돌려준다 */
    fun step(): Long {
        if (!on) return 60_000L
        val now = clock.wall(); val m = clock.mono()
        if (now >= until) { finish("until"); return 0 }
        try {
            work(now, m)
        } catch (e: IOException) {
            // 저장 공간이 모자라거나 디스크가 말을 듣지 않는다. 소리를 쓸 수 없으니 끊긴 것이다.
            src?.close(); src = null
            held = 0
            lost(if (Store.full(e) || room() < ROOM_MIN) "disk" else "err", now)
            retryLater(m)
        }
        publish(now)
        return if (src == null) (retryAt - m).coerceIn(50L, 500L) else STEP_MS
    }

    private fun work(now: Long, m: Long) {
        if (m - roomAt >= 5_000L) {
            roomAt = m
            if (src != null && room() < ROOM_MIN) { src?.close(); src = null; lost("disk", now); retryLater(m) }
        }
        var s = src
        if (s == null) {
            if (m < retryAt) return
            if (room() < ROOM_MIN) { lost("disk", now); retryLater(m); return }
            try { s = open(mic) } catch (e: SourceError) { lost(e.why, now); retryLater(m); return }
            val was = label
            take(s, m)
            if (was != label) tell()
            return
        }
        val n = s.read(buf)
        val lastAt = now - (m - dataAt)                 // 마지막으로 소리가 온 때. 끊긴 때는 알아차린 때가 아니라 이때다
        if (n < 0) { val why = if (s.moved()) "route" else "err"; s.close(); src = null; lost(why, lastAt); retryLater(m); return }
        if (n > 0) { dataAt = m; got(s, n, now, m); heard = true }
        else {
            val why = mutedBy(s, m, false)
            if (why != "" && (cut != why || !byMute)) lost(why, now, true)
            if (m - dataAt > STALL_MS) { s.close(); src = null; lost(if (byMute) cut else "err", lastAt); retryLater(m); return }
        }
        if (src != null && !byMute && s.moved()) { s.close(); src = null; lost("route", now - (m - dataAt)); retryAt = 0; backoff = 0; return }
        if (cut == "" && m - syncAt >= 1_000L) { syncAt = m; store.sync() }
        if (s.label != label || s.ext != ext) { label = s.label; ext = s.ext; tell() }
    }

    /** 폰이 소리를 막고 있는가. 빈 소리(0)가 보이면 바로 묻고, 아니면 1초에 한 번만 묻는다 */
    private fun mutedBy(s: Source, m: Long, zerosSeen: Boolean): String {
        val ask = zerosSeen || m - muteAt >= 1_000L
        if (ask) muteAt = m
        val why = s.muted(ask)
        if (why != "?") { unsureAt = 0; return why }
        // 마이크를 가져간 앱은 폰의 목록에 0.1초쯤 늦게 나타난다. 까닭을 모르면 잠깐 더 물어보고, 그래도 아무도 없으면 폰이 마이크를 막은 것이다.
        if (unsureAt == 0L) unsureAt = m
        return if (first || m - unsureAt >= UNSURE_MS) "perm" else cut
    }

    private fun got(s: Source, n: Int, now: Long, m: Long) {
        var a = 0
        var z = 0                                       // 뒤쪽에 붙은 완전한 0 의 수
        while (z < n && buf[n - 1 - z].toInt() == 0) z++
        var why = mutedBy(s, m, z >= ZERO_RUN)
        // 막힌 소리는 완전한 0 이다. 0 이 아닌 소리로 끝났으면 이미 풀렸거나 아직 막히지 않은 것이다(알림은 조금 늦거나 이르다).
        // 통화 중에는 소리가 들어오더라도 남기지 않는다.
        if (why != "" && why != "call" && z < ZERO_RUN) why = ""
        if (why != "") {
            if (cut == "") {
                // 막히기 직전까지 들어온 진짜 소리는 남기고, 그 뒤의 0 은 버린다. 끊긴 때는 0 이 시작된 때다.
                val good = if (first) 0 else n - z
                if (good > 0) { flushHeld(); store.append(buf, 0, good) }
                lost(why, if (good == 0 && held > 0) heldT else now - z / Store.PER_MS, true)
            } else if (cut != why || !byMute) lost(why, cutAt, true)
            return
        }
        if (cut != "") {
            // 이어지는 중. 막혀 있던 동안의 0 이 앞에 섞여 있으면 떼어 낸다.
            while (a < n && buf[a].toInt() == 0) a++
            if (byMute && a == n) { if (openMute == 0L) openMute = m; if (m - openMute < 1_000L) return; a = 0 }
            if (!byMute) a = 0
            val t = now - (n - a) / Store.PER_MS
            store.mark(t, if (first) "start" else "back"); ref(m - (n - a) / Store.PER_MS, t)
            first = false
            gap = maxOf(0L, t - cutAt); backAt = now
            cut = ""; cutAt = 0; byMute = false; openMute = 0; backoff = 0; liveFrom = m
            measure(a, n, now)
            write(a, n, z.coerceAtMost(n - a), now)
            tell()
            return
        }
        if (first) {
            first = false
            val t = now - n / Store.PER_MS
            store.mark(t, "start"); ref(m - n / Store.PER_MS, t)
        } else if (n < buf.size) {
            // 시계로 잰 만큼 소리가 들어오지 않았으면 그 사이가 빠진 것이다(폰이 멈칫했거나 소리 장치가 흘렸다).
            // buf 를 가득 채웠으면 마이크에 아직 쌓인 것이 있다. 마저 읽기 전에 견주면 빠지지 않은 소리를 빠졌다고 적는다.
            val due = (m - refMono) * Store.PER_MS - (store.total() + held + n - refO)
            val turned = abs((now - refWall) - (m - refMono)) > 1_000L
            if (due > Store.RATE || due < -Store.RATE || turned) {
                flushHeld()
                val t = now - n / Store.PER_MS
                val hole = due > Store.RATE
                store.mark(t, if (hole) "back" else "sync")
                if (hole) { gap = due / Store.PER_MS; backAt = now }
                ref(m - n / Store.PER_MS, t)
                tell()
            } else if (m - refMono >= SYNC_MS && held == 0) {
                val t = now - n / Store.PER_MS
                store.mark(t, "sync"); ref(m - n / Store.PER_MS, t)
            }
        }
        measure(0, n, now)
        write(0, n, z, now)
        if (m - openedAt > 10_000L) backoff = 0
    }

    private fun ref(mono: Long, wall: Long) { refO = store.total(); refMono = mono; refWall = wall }

    private fun write(from: Int, n: Int, z: Int, now: Long) {
        if (zeroOk) {
            if (z >= n - from) { store.append(buf, from, n - from); return }
            zeroOk = false
        }
        val keep = if (z >= ZERO_RUN) z else 0          // 짧은 0 은 그냥 소리다
        val good = n - from - keep
        if (good > 0) { flushHeld(); store.append(buf, from, good) }
        if (keep > 0) {
            if (held == 0) heldT = now - keep / Store.PER_MS
            held += keep
            // 1초가 지나도 막혔다는 말이 없으면 정말로 0 이 나오는 마이크다. 그대로 적고, 소리가 날 때까지 바로바로 적는다.
            if (held >= Store.RATE) { flushHeld(); zeroOk = true }
        }
    }

    private fun measure(from: Int, n: Int, now: Long) {
        var p = 0; var q = 0.0
        for (i in from until n) { val v = buf[i].toInt(); val w = if (v < 0) -v else v; if (w > p) p = w; q += v.toDouble() * v }
        win.addLast(doubleArrayOf((n - from).toDouble(), p.toDouble(), q))
        var len = 0.0
        for (w in win) len += w[0]
        while (win.size > 1 && len - win.first()[0] >= Store.RATE / 4) len -= win.removeFirst()[0]
        pk = win.maxOf { it[1] } / 32768.0
        rms = sqrt(win.sumOf { it[2] } / maxOf(1.0, len)) / 32768.0
        if (p / 32768.0 > REAL) { real = now; liveFrom = clock.mono() }
    }

    private fun make(now: Long): Snap {
        val i = if (rid == "") null else store.get(rid)
        return Snap(
            on, rid, cut, cutAt, end, i?.total ?: 0, i?.kept ?: 0, i?.marks ?: emptyList(), label, ext,
            level(pk), pk, rms, real, now, startAt, endAt, until,
            on && cut == "" && clock.mono() - liveFrom >= DEAD_MS, gap, backAt, src?.id ?: ""
        )
    }

    private fun publish(now: Long) { snap = make(now) }
    /** 꺼져 있을 때도 지금 값으로 답한다 */
    fun look(): Snap { snap = make(clock.wall()); return snap }
    private fun tell() { snap = make(clock.wall()); changed(snap) }

    /** 앱이 다시 켜졌을 때: 지난번에 켜져 있던 채로 꺼진 녹음이 있으면 마지막 녹음으로 보여 준다 */
    fun recall() {
        val r = store.lost() ?: return
        store.endLost(r.rid, "err")
        rid = r.rid; end = "err"; startAt = r.startAt; endAt = r.endAt; until = r.until
        snap = make(clock.wall())
    }

    /** 지운 녹음이 마지막 녹음이었으면 상태에서도 뺀다 */
    fun forget(rid: String) { if (!on && this.rid == rid) { this.rid = ""; end = ""; snap = make(clock.wall()) } }

    companion object {
        const val STEP_MS = 100L
        const val SYNC_MS = 600_000L
        const val STALL_MS = 2_500L
        const val UNSURE_MS = 500L                      // 빈 소리를 쥐고 있는 시간(1초)보다 짧아야 한다
        const val DEAD_MS = 60_000L
        const val MAX_MS = 3L * 3600 * 1000             // 끌 시각을 받지 못했을 때
        const val REAL = 0.0005
        const val ZERO_RUN = 160                        // 0.01초
        const val ROOM_START = 80L * 1024 * 1024
        const val ROOM_MIN = 30L * 1024 * 1024

        /** 막대용 크기. 웹 앱(pt/js/rec.js)이 쓰는 것과 같은 식 */
        fun level(pk: Double): Double = if (pk <= 0.0) 0.0 else ((20 * log10(pk) + 60) / 60).coerceIn(0.0, 1.0)
    }
}
