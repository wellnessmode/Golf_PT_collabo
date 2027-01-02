package kr.nationalgym.pt

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import kotlin.math.abs

/** 녹음기의 머리: 시계와 마이크를 흉내 내어 통화 · 다른 앱 · 마이크 빠짐 · 시간 지남을 겪게 한다 */
class EngineTest {
    @get:Rule val tmp = TemporaryFolder()
    private val t0 = 1_800_000_000_000L

    private inner class Time : Clock { var w = t0; var m = 5_000_000L; override fun wall() = w; override fun mono() = m; fun go(ms: Long) { w += ms; m += ms } }

    /** 시계에 맞춰 소리가 나오는 가짜 마이크. n번째로 만든 소리의 값은 n 으로 정해진다 */
    private inner class Mic(val t: Time, override val label: String = "폰 내장 마이크", override val ext: Boolean = false) : Source {
        override val id = "m"
        var made = 0L; var from = t.m; var why = ""; var flag = ""; var quiet = false; var fail = false; var gone = false; var stuck = false; var closed = false; var slow = 0L
        var polls = 0
        fun v(i: Long) = if (quiet) 0 else (1 + (i * 7) % 20_000).toInt()
        override fun read(buf: ShortArray): Int {
            if (fail) return -6
            if (stuck) { return 0 }
            val n = minOf(((t.m - from) * 16 * (1_000_000 - slow) / 1_000_000 - made), buf.size.toLong()).toInt()
            for (i in 0 until n) buf[i] = (if (why != "" && (made + i) >= muteFrom) 0 else v(made + i)).toShort()
            made += n; return n
        }
        var muteFrom = 0L
        fun mute(w: String) { muteFrom = (t.m - from) * 16; why = w }
        fun unmute() { why = "" }
        override fun muted(now: Boolean): String { if (now) polls++; return flag }
        override fun moved() = gone
        override fun close() { closed = true }
    }

    private val time = Time()
    private lateinit var store: Store
    private lateinit var eng: Engine
    private val mics = ArrayList<Mic>()
    private var next: () -> Mic = { Mic(time) }
    private var room = 1_000_000_000L
    private val ev = ArrayList<String>()

    @Before fun set() {
        store = Store(File(tmp.root, "rec"))
        eng = Engine(store, time, { next().also { mics.add(it) } }, { room }) { ev.add(if (it.on) (if (it.cut == "") "on" else "cut:" + it.cut) else "off:" + it.end) }
    }

    private var turn = 0
    private fun set2() { ev.clear(); store = Store(File(tmp.root, "rec${++turn}")); eng = Engine(store, time, { next().also { mics.add(it) } }, { room }) { ev.add(if (it.on) "on" else "off") } }
    private fun start(until: Long = 3_600_000L, rid: String = "a") = eng.start(rid, t0, t0 + 3_000_000L, time.w + until, "")
    private fun run(ms: Long, step: Long = 100) { var left = ms; while (left > 0) { val d = minOf(step, left); time.go(d); eng.step(); left -= d } }
    private fun marks() = eng.snap.marks.map { "${it.k}@${it.o}" }

    @Test fun `켜면 시계만큼 쌓인다`() {
        start(); run(65_000)
        val s = eng.snap
        assertTrue(s.on); assertEquals("", s.cut); assertEquals(65_000L * 16, s.total); assertEquals(listOf("start@0"), marks()); assertEquals(t0, s.marks[0].t)
        assertTrue(s.pk > 0.5 && s.lv > 0.9 && s.rms > 0.1); assertEquals(time.w, s.real); assertEquals(listOf("on"), ev); assertFalse(s.dead)
        eng.stop("user"); assertEquals("user", eng.snap.end); assertFalse(eng.snap.on); assertTrue(mics[0].closed); assertEquals(65_000L * 16, eng.snap.total)
    }

    @Test fun `통화가 오면 끊기고 끝나면 이어진다`() {
        start(); run(10_000)
        val m = mics[0]
        m.mute("call"); time.go(250); eng.step()                       // 빈 소리가 먼저 오고
        assertEquals("알림이 오기 전에는 끊김이 아니다", "", eng.snap.cut)
        m.flag = "call"; run(30_000)
        assertEquals("call", eng.snap.cut); assertTrue("끊긴 때는 빈 소리가 시작된 때", abs(eng.snap.cutAt - (t0 + 10_000)) <= 1)
        assertEquals("빈 소리는 남기지 않는다", 160_000, eng.snap.total)
        m.unmute(); m.flag = ""; val back = time.w; run(5_000)
        assertEquals("", eng.snap.cut); assertEquals(160_000L + 5_000 * 16, eng.snap.total)
        assertEquals(listOf("start@0", "back@160000"), marks()); assertTrue(abs(eng.snap.marks[1].t - back) <= 1)
        assertTrue(abs(eng.snap.gap - (back - (t0 + 10_000))) <= 1); assertEquals(listOf("on", "cut:call", "on"), ev); assertEquals(1, mics.size)
    }

    @Test fun `끊긴 까닭이 바뀌면 다시 알린다`() {
        start(); run(2_000); mics[0].mute("x"); mics[0].flag = "busy"; run(2_000); mics[0].flag = "call"; run(2_000); mics[0].flag = "busy"; run(1_000)
        assertEquals(listOf("on", "cut:busy", "cut:call", "cut:busy"), ev); assertEquals(t0 + 2_000, eng.snap.cutAt)
    }

    @Test fun `까닭을 모르면 잠깐 더 묻고 한 번만 알린다`() {
        start(); run(2_000); val m = mics[0]; m.mute("x"); m.flag = "?"; run(300)
        assertEquals("아직 알리지 않는다", listOf("on"), ev); m.flag = "busy"; run(1_000)
        assertEquals(listOf("on", "cut:busy"), ev); assertEquals("끊긴 때는 빈 소리가 시작된 때", t0 + 2_000, eng.snap.cutAt); assertEquals("빈 소리는 남기지 않는다", 32_000, eng.snap.total)
        m.flag = "?"; run(300); assertEquals("풀리는 사이에 까닭이 흔들리지 않는다", "busy", eng.snap.cut); m.flag = ""; m.unmute(); run(1_000)
        assertEquals(listOf("on", "cut:busy", "on"), ev); assertEquals(48_000, eng.snap.total); assertEquals(listOf("start@0", "back@32000"), marks())
    }

    @Test fun `쓰는 앱이 끝내 보이지 않으면 폰이 마이크를 막은 것이다`() {
        start(); run(2_000); mics[0].mute("x"); mics[0].flag = "?"; run(2_000)
        assertEquals(listOf("on", "cut:perm"), ev); assertEquals(t0 + 2_000, eng.snap.cutAt); assertEquals(32_000, eng.snap.total)
    }

    @Test fun `켤 때부터 막혀 있으면 기다리지 않고 말한다`() {
        next = { Mic(time).apply { mute("x"); flag = "?" } }; start(); run(100)
        assertEquals("perm", eng.snap.cut); assertEquals(0, eng.snap.total); assertEquals(emptyList<String>(), marks())
        mics[0].flag = ""; mics[0].unmute(); run(1_000); assertEquals("", eng.snap.cut); assertEquals(1, marks().size); assertEquals("start", eng.snap.marks[0].k)
    }

    @Test fun `막혔다는 말이 늦게 풀려도 들어온 소리는 버리지 않는다`() {
        start(); run(3_000); val m = mics[0]
        m.mute("busy"); m.flag = "busy"; run(3_000); m.unmute(); run(2_000)                  // flag 는 그대로 'busy'
        assertEquals("", eng.snap.cut); assertEquals(5_000L * 16, eng.snap.total); assertEquals(listOf("on", "cut:busy", "on"), ev)
    }

    @Test fun `통화 중에는 소리가 들어와도 남기지 않는다`() {
        start(); run(3_000); mics[0].flag = "call"; run(3_000)                                // 소리는 계속 들어온다
        assertEquals("call", eng.snap.cut); assertTrue(eng.snap.total <= 3_100L * 16)
    }

    @Test fun `완전히 조용한 마이크도 이어서 적고 60초 뒤에 소리 없음을 안다`() {
        next = { Mic(time).apply { quiet = true } }
        start(); run(59_000); assertFalse(eng.snap.dead); run(6_000)
        assertEquals("", eng.snap.cut); assertEquals(65_000L * 16, eng.snap.total); assertTrue(eng.snap.dead); assertEquals(0L, eng.snap.real); assertEquals(0.0, eng.snap.lv, 0.0)
        mics[0].quiet = false; run(1_000); assertFalse(eng.snap.dead); assertEquals(time.w, eng.snap.real)
        assertArrayEquals(ByteArray(65_000 * 32), store.read("a", 0, 65_000 * 16)); assertEquals(listOf("start@0"), marks())
    }

    @Test fun `빈 소리를 물어보는 횟수는 많지 않다`() { start(); run(60_000); assertTrue("${mics[0].polls}", mics[0].polls in 55..65) }

    @Test fun `읽기가 실패하면 다시 잡아 이어 붙인다`() {
        start(); run(10_000); mics[0].fail = true
        var tries = 0; next = { if (++tries < 3) throw SourceError("busy", "") else Mic(time) }
        run(5_000)
        assertEquals("", eng.snap.cut); assertEquals(3, tries); assertEquals(listOf("on", "cut:err", "cut:busy", "on"), ev); assertEquals(2, marks().size)
        val b = eng.snap.marks[1]; assertEquals(160_000, b.o); assertEquals("total 과 시각이 맞는다", time.w, b.t + (eng.snap.total - b.o) / 16)
    }

    @Test fun `마이크가 없는 동안 끝없이 두드리지 않는다`() {
        start(); run(1_000); mics[0].fail = true; var tries = 0; next = { tries++; throw SourceError("busy", "") }
        run(300_000); assertTrue("$tries", tries in 15..30); assertEquals("busy", eng.snap.cut)
        next = { Mic(time) }; eng.kick(true); run(300); assertEquals("앱을 열면 바로 잡는다", "", eng.snap.cut)
    }

    @Test fun `소리가 멈춘 채 오류도 없으면 다시 잡는다`() {
        start(); run(10_000); mics[0].stuck = true; run(4_000)
        assertEquals("", eng.snap.cut); assertEquals(2, mics.size); assertTrue(mics[0].closed); assertEquals(listOf("on", "cut:err", "on"), ev)
        assertTrue("빠진 만큼 시각이 벌어진다 ${eng.snap.gap}", eng.snap.gap in 2_500..3_300)
        val b = eng.snap.marks[1]; assertEquals("끊긴 때는 마지막 소리가 온 때", t0 + 10_000, b.t - eng.snap.gap, 1); assertEquals(time.w, b.t + (eng.snap.total - b.o) / 16)
    }

    @Test fun `마이크가 빠지면 다른 마이크로 잇는다`() {
        next = { Mic(time, "USB 마이크", true) }; start(); run(5_000); assertTrue(eng.snap.ext); assertEquals("USB 마이크", eng.snap.label)
        next = { Mic(time) }; mics[0].gone = true; run(2_000)
        assertEquals("폰 내장 마이크", eng.snap.label); assertFalse(eng.snap.ext); assertEquals("", eng.snap.cut); assertEquals("cut:route", ev[1]); assertEquals("on", ev.last()); assertTrue(eng.snap.gap < 400)
    }

    @Test fun `사용자가 앱을 열면 다른 앱에게서 마이크를 되찾는다`() {
        start(); run(5_000); mics[0].mute("busy"); mics[0].flag = "busy"; run(20_000); assertEquals("busy", eng.snap.cut)
        eng.kick(false); run(1_000); assertEquals("저절로 빼앗지는 않는다", "busy", eng.snap.cut)
        eng.kick(true); run(1_000); assertEquals("", eng.snap.cut); assertEquals(2, mics.size)
    }

    @Test fun `폰이 막아 둔 마이크도 앱을 열면 새로 잡고, 통화 중에는 건드리지 않는다`() {
        start(); run(5_000); mics[0].mute("perm"); mics[0].flag = "perm"; run(20_000); assertEquals("perm", eng.snap.cut)
        eng.kick(false); run(1_000); assertEquals("perm", eng.snap.cut); assertEquals("앱이 뒤에 있으면 그대로 기다린다", 1, mics.size)
        eng.kick(true); run(1_000); assertEquals("", eng.snap.cut); assertEquals(2, mics.size); assertTrue(mics[0].closed); assertEquals(listOf("start", "back"), eng.snap.marks.map { it.k })
        mics[1].mute("call"); mics[1].flag = "call"; run(3_000); assertEquals("call", eng.snap.cut); eng.kick(true); run(1_000); assertEquals("call", eng.snap.cut); assertEquals(2, mics.size)
    }

    @Test fun `끊겨 있을 때 같은 녹음을 다시 켜면 마이크를 되찾는다`() {
        start(); run(5_000); mics[0].mute("busy"); mics[0].flag = "busy"; run(5_000); start(); run(1_000)
        assertEquals("", eng.snap.cut); assertEquals(2, mics.size); assertEquals(listOf("start", "back"), eng.snap.marks.map { it.k })
        start(); run(1_000); assertEquals("이어지고 있으면 건드리지 않는다", 2, mics.size)
    }

    @Test fun `녹음 중에 다른 마이크를 고르면 바꾸고, 이미 쓰고 있는 것을 고르면 끊지 않는다`() {
        start(); run(5_000)
        eng.start("a", t0, t0 + 3_000_000L, time.w + 3_600_000L, "m"); run(1_000)
        assertEquals(1, mics.size); assertEquals(listOf("start"), eng.snap.marks.map { it.k }); assertEquals("", eng.snap.cut)
        eng.start("a", t0, t0 + 3_000_000L, time.w + 3_600_000L, "n"); assertEquals("route", eng.snap.cut); run(1_000)
        assertEquals(2, mics.size); assertEquals(listOf("start", "back"), eng.snap.marks.map { it.k }); assertEquals("", eng.snap.cut)
    }

    @Test fun `정한 시각이 되면 스스로 끈다`() {
        start(until = 30_000); run(40_000)
        assertFalse(eng.snap.on); assertEquals("until", eng.snap.end); assertTrue(eng.snap.total in 29_800L * 16..30_000L * 16); assertTrue(mics[0].closed)
        assertEquals("until", store.get("a")!!.end)
    }

    @Test fun `끊겨 있어도 정한 시각에 끈다`() { start(until = 30_000); run(5_000); mics[0].flag = "call"; run(30_000); assertEquals("until", eng.snap.end) }

    @Test fun `수업을 연장하면 끄는 시각도 밀린다`() {
        start(until = 30_000); run(20_000); eng.plan(t0, t0 + 50_000, t0 + 60_000); run(20_000); assertTrue(eng.snap.on); assertEquals(t0 + 60_000, eng.snap.until)
        run(30_000); assertEquals("until", eng.snap.end)
    }

    @Test fun `끌 시각을 주지 않아도 끝없이 켜 두지 않는다`() { eng.start("a", 0, 0, 0, ""); run(Engine.MAX_MS + 1_000, 1_000); assertEquals("until", eng.snap.end) }

    @Test fun `같은 녹음을 다시 켜도 두 번 열지 않는다`() { start(); run(1_000); start(); run(1_000); assertEquals(1, mics.size); assertEquals(32_000, eng.snap.total) }

    @Test fun `껐다가 같은 녹음을 켜면 뒤에 붙는다`() {
        start(); run(2_000); eng.stop("user"); time.go(60_000); start(); run(2_000)
        assertEquals(listOf("start@0", "start@32000"), marks()); assertEquals(64_000, eng.snap.total); assertEquals(62_000, eng.snap.marks[1].t - eng.snap.marks[0].t)
    }

    @Test fun `마이크를 못 잡으면 만들지 않는다`() {
        next = { throw SourceError("busy", "x") }
        try { start(); fail() } catch (e: SourceError) { assertEquals("busy", e.why) }
        assertFalse(eng.snap.on); assertTrue(store.list().isEmpty()); assertTrue(ev.isEmpty())
    }

    @Test fun `저장 공간이 모자라면 멈췄다가 자리가 나면 잇는다`() {
        start(); run(10_000); room = 10_000_000; run(30_000)
        assertEquals("disk", eng.snap.cut); assertTrue(eng.snap.total <= 16_000L * 16); assertEquals("다시 잡으라고 하지 않는다", 1, mics.size)
        start(); eng.kick(true); run(1_000); assertEquals("눌러도 자리가 없으면 그대로다", "disk", eng.snap.cut); assertEquals(1, mics.size)
        room = 1_000_000_000; run(20_000); assertEquals("", eng.snap.cut); assertEquals(listOf("on", "cut:disk", "on"), ev.distinctRuns()); assertEquals(listOf("start", "back"), eng.snap.marks.map { it.k })
        eng.stop("user"); room = 1_000; try { start(); fail() } catch (e: SourceError) { assertEquals("disk", e.why) }
    }
    private fun List<String>.distinctRuns() = filterIndexed { i, x -> i == 0 || this[i - 1] != x }

    @Test fun `끊겨 있는 사이에 저장 공간이 모자라지면 까닭도 바뀐다`() {
        start(); run(5_000); mics[0].fail = true; next = { throw SourceError("busy", "") }; run(5_000); assertEquals("busy", eng.snap.cut); val at = eng.snap.cutAt
        room = 1_000_000; run(20_000); assertEquals("disk", eng.snap.cut); assertEquals("끊긴 때는 그대로", at, eng.snap.cutAt)
        room = 1_000_000_000; run(20_000); assertEquals("busy", eng.snap.cut); next = { Mic(time) }; run(20_000); assertEquals("", eng.snap.cut)
    }

    @Test fun `쓰다가 실패하면 저장 공간 때문인지 가려서 말한다`() {
        // 조각이 놓일 자리에 폴더를 만들어 두면 파일을 열지 못한다: 저장 공간은 넉넉한데 디스크가 말을 듣지 않는 때다
        val s2 = Store(File(tmp.root, "x"), 16_000); val e2 = Engine(s2, time, { Mic(time) }, { room }) { }
        e2.start("a", t0, t0 + 3_000_000L, time.w + 3_600_000L, ""); val d = File(tmp.root, "x/a/000000016000.pcm"); assertTrue(d.mkdirs())
        repeat(30) { time.go(100); e2.step() }; assertEquals("err", e2.snap.cut); d.delete(); repeat(300) { time.go(100); e2.step() }; assertEquals("", e2.snap.cut)
        assertTrue(Store.full(java.io.IOException("write failed: ENOSPC (No space left on device)"))); assertTrue(Store.full(java.io.IOException("x", java.io.IOException("write failed: EDQUOT (Quota exceeded)")))); assertFalse(Store.full(java.io.IOException("write failed: EIO (I/O error)")))
    }

    @Test fun `다시 잡으라고 하면 끊기지 않았어도 마이크를 새로 연다`() {
        next = { Mic(time).apply { quiet = true } }; start(); run(20_000); assertEquals("", eng.snap.cut); next = { Mic(time) }
        start(); run(1_000); assertEquals("그냥 다시 켜면 그대로", 1, mics.size)
        eng.start("a", t0, t0 + 3_000_000L, time.w + 3_600_000L, "", true); run(1_000)
        assertEquals(2, mics.size); assertTrue(mics[0].closed); assertEquals("", eng.snap.cut); assertTrue(eng.snap.pk > 0.1); assertEquals(listOf("start", "back"), eng.snap.marks.map { it.k }); assertTrue("빠진 시간 ${eng.snap.gap}", eng.snap.gap <= 300)
        val b = eng.snap.marks[1]; assertEquals("시각이 맞는다", time.w, b.t + (eng.snap.total - b.o) / 16)
        mics[1].mute("busy"); mics[1].flag = "busy"; run(3_000); assertEquals("busy", eng.snap.cut); eng.start("a", t0, t0 + 3_000_000L, time.w + 3_600_000L, "", true); run(1_000); assertEquals("끊겨 있을 때도 되찾는다", "", eng.snap.cut); assertEquals(3, mics.size)
    }

    @Test fun `저장 공간이 없어도 수업 시간을 바꿀 수 있다`() {
        start(until = 30_000); run(1_000); File(tmp.root, "rec/a/log").delete(); assertTrue(File(tmp.root, "rec/a/log").mkdirs())         // 적을 수 없는 자리
        eng.plan(t0, t0 + 50_000, t0 + 60_000); run(40_000); assertTrue(eng.snap.on); assertEquals(t0 + 60_000, eng.snap.until)
    }

    @Test fun `10분마다 시각을 맞춘다`() {
        start(); run(1_250_000)
        assertEquals(listOf("start", "sync", "sync"), eng.snap.marks.map { it.k })
        for (m in eng.snap.marks) assertTrue(abs(m.t - (t0 + m.o / 16)) <= 1)
    }

    @Test fun `폰이 멈칫해서 빠진 소리는 빠졌다고 적는다`() {
        start(); run(10_000); mics[0].made += 5_000L * 16; time.go(5_100); eng.step(); run(5_000)
        assertEquals(2, marks().size); val b = eng.snap.marks[1]; assertEquals("back", b.k); assertEquals(5_000L, eng.snap.gap, 100); assertEquals(time.w, b.t + (eng.snap.total - b.o) / 16)
    }

    private fun assertEquals(a: Long, b: Long, d: Long) = assertTrue("$a ~ $b", abs(a - b) <= d)
    private fun assertEquals(w: String, a: Long, b: Long, d: Long) = assertTrue("$w: $a ~ $b", abs(a - b) <= d)

    @Test fun `녹음 실만 멈칫했고 마이크에는 다 쌓여 있으면 빠졌다고 하지 않는다`() {
        // 한 번에 4초씩 읽는다. 쌓인 것을 다 읽기 전에 시계와 견주면 남은 만큼 빠진 것으로 보인다
        for (stall in listOf(3_000L, 6_000L, 12_000L, 25_000L)) {
            set2(); start(); run(10_000); time.go(stall); run(10_000)
            assertEquals("$stall", listOf("start@0"), marks()); assertEquals(0, eng.snap.gap); assertEquals((20_000 + stall) * 16, eng.snap.total); assertEquals("$stall", listOf("on"), ev)
        }
    }

    @Test fun `멈칫한 동안 마이크도 흘렸으면 흘린 만큼만 빠졌다고 적는다`() {
        for (stall in listOf(6_000L, 12_000L)) {
            set2(); start(); run(10_000); time.go(stall); mics.last().made += 2_000 * 16; run(10_000)          // 마이크에 쌓이다가 2초가 넘쳤다
            assertEquals("$stall", 2, marks().size); assertEquals("back", eng.snap.marks[1].k); assertTrue("$stall ${eng.snap.gap}", abs(eng.snap.gap - 2_000) <= 101); assertEquals((18_000 + stall) * 16, eng.snap.total)
        }
    }

    @Test fun `사용자가 폰 시계를 바꾸면 다시 맞춘다`() {
        start(); run(10_000); time.w += 600_000; run(10_000)
        assertEquals(listOf("start", "sync"), eng.snap.marks.map { it.k }); assertEquals(time.w, eng.snap.marks[1].t + (eng.snap.total - eng.snap.marks[1].o) / 16)
        assertEquals("소리는 그대로", 20_000L * 16, eng.snap.total)
    }

    @Test fun `마이크 시계가 조금 느려도 빠졌다고 하지 않는다`() {
        next = { Mic(time).apply { slow = 200 } }              // 100만분의 200 느린 시계
        start(); run(3_000_000); assertEquals(listOf("start", "sync", "sync", "sync", "sync"), eng.snap.marks.map { it.k }); assertEquals(listOf("on"), ev)
    }

    @Test fun `앱이 꺼졌다가 켜지면 지난 녹음을 말해 준다`() {
        start(); run(12_340)
        val s2 = Store(File(tmp.root, "rec")); val e2 = Engine(s2, time, { Mic(time) }, { room }) { }
        e2.recall()
        assertFalse(e2.snap.on); assertEquals("a", e2.snap.rid); assertEquals("err", e2.snap.end); assertEquals(12_300L * 16, e2.snap.total, 1_600); assertEquals(1, e2.snap.marks.size)
        time.go(5_000); e2.start("a", t0, t0 + 3_000_000, time.w + 100_000, ""); time.go(1_000); e2.step()
        assertEquals(listOf("start", "start"), e2.snap.marks.map { it.k }); assertEquals(t0 + 17_340, e2.snap.marks[1].t)
        e2.stop("user"); s2.drop("a"); e2.forget("a"); assertEquals("", e2.snap.rid)
    }

    @Test fun `켜자마자 통화 중이면 첫 소리에 start 를 적는다`() {
        next = { Mic(time).apply { mute("call"); flag = "call" } }; start(); run(5_000); assertEquals("call", eng.snap.cut); assertEquals(0, eng.snap.total); assertTrue(marks().isEmpty())
        mics[0].unmute(); mics[0].flag = ""; run(2_000); assertEquals(listOf("start@0"), marks()); assertEquals("", eng.snap.cut)
    }

    @Test fun `막대 크기는 웹 앱과 같은 식이다`() {
        assertEquals(0.0, Engine.level(0.0), 0.0); assertEquals(1.0, Engine.level(1.0), 1e-9); assertEquals(0.5, Engine.level(0.0316227766), 1e-6); assertEquals(0.0, Engine.level(0.0005), 0.0)
    }
    @Test fun `수업 중에 꽂은 마이크가 켜지지 않으면 폰 마이크로 이어 간다`() {
        val p = MicPick(); val all = arrayListOf(MicItem("phone", "폰 내장 마이크", false, 1))
        eng = Engine(store, time, { want -> p.open({ all }, want, { time.go(it) }) { if (it.ext) throw SourceError("err", "") else Mic(time).also { m -> mics.add(m) } } }, { room }) { ev.add(if (it.cut == "") "on" else "cut:" + it.cut) }
        start(); run(10_000); all.add(0, MicItem("usb:R", "USB 마이크", true, 5)); mics.last().gone = true; run(10_000)
        assertEquals("", eng.snap.cut); assertEquals("폰 내장 마이크", eng.snap.label); assertEquals(listOf("start", "back"), eng.snap.marks.map { it.k }); assertTrue("빠진 시간 ${eng.snap.gap}ms", eng.snap.gap in 1..1_500)
        assertTrue(ev.toString(), ev.count { it == "cut:route" } == 1)
    }
}
