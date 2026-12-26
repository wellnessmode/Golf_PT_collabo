package kr.nationalgym.pt

import kr.nationalgym.pt.link.Beat
import kr.nationalgym.pt.link.Buzz
import kr.nationalgym.pt.link.Face
import kr.nationalgym.pt.link.Watch
import kr.nationalgym.pt.link.Word
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

/** 진짜 녹음기 머리(Engine)에서 워치 화면(Watch)까지 한 줄로 이어 본다. 워치의 시계는 폰보다 7분 빠르다 */
class SayingTest {
    @get:Rule val tmp = TemporaryFolder()
    private val t0 = 1_800_000_000_000L
    private var now = 0L
    private val clock = object : Clock { override fun wall() = t0 + now; override fun mono() = 5_000_000L + now }
    private var why = ""; private var quiet = false; private var made = 0L
    private inner class Mic : Source {
        override val id = "m"; override val label = "폰 내장 마이크"; override val ext = false
        private val from = now; private var out = 0L
        override fun read(buf: ShortArray): Int { val n = minOf((now - from) * 16 - out, buf.size.toLong()).toInt(); for (i in 0 until n) buf[i] = if (why != "" || quiet) 0 else (1 + (made + i) * 7 % 20_000).toShort(); out += n; made += n; return n }
        override fun muted(now: Boolean) = why
        override fun moved() = false
        override fun close() {}
    }
    private lateinit var eng: Engine
    private val saying = Saying(); private val beat = Beat(1); private val watch = Watch({ 77_000_000L + now }, { t0 + now + 420_000 })
    private val sent = ArrayList<Word>(); private val felt = ArrayList<Buzz>(); private var text = ""

    private fun say() = beat.tick(saying.of(eng.snap, clock.wall()), clock.mono()) { w, _ -> sent.add(w); text = String(w.bytes()); watch.heard(Word.parse(w.bytes())!!); while (true) felt.add(watch.buzz() ?: break) }
    @Before fun set() { eng = Engine(Store(File(tmp.root, "rec")), clock, { Mic() }, { 1_000_000_000L }) { say() } }
    private fun run(ms: Long) { val till = now + ms; while (now < till) { now += 100; eng.step(); if (now % 1_000 == 0L) { say(); watch.tick(); while (true) felt.add(watch.buzz() ?: break) } } }
    private fun look() = watch.look()

    @Test fun `녹음기에서 워치 화면까지`() {
        say(); assertTrue("켠 적이 없으면 보내지 않는다", sent.isEmpty())
        eng.start("rid-0001", t0 - 60_000, t0 + 3_000_000, t0 + 4_200_000, ""); run(5_000)
        assertEquals("수업이 시작된 때부터 센다", "1:05", look().big); assertEquals("50분 남음", look().small); assertTrue("켜고 몇 초 안에 막대가 찬다", look().bars in 1..5); assertEquals(3_060_000L, sent.last().end - sent.last().at)
        run(60_000); why = "call"; run(75_000); assertEquals(Face.CUT, look().face); assertTrue(look().mid, look().mid.startsWith("1분 1")); assertEquals("call", sent.last().why); assertEquals(listOf(Buzz.CUT, Buzz.CUT), felt)
        why = ""; run(1_200); assertEquals(Face.BACK, look().face); assertTrue(look().mid, look().mid.startsWith("1분 1") && look().mid.endsWith("초 빠짐")); assertEquals(Buzz.BACK, felt.last()); run(9_000); assertEquals(Face.REC, look().face)
        quiet = true; run(62_000); assertTrue("빈 소리만 1분 들어오면 바로", look().dead); quiet = false; run(1_200); assertFalse(look().dead)
        eng.stop("user"); say(); assertEquals(Face.NONE, look().face); assertEquals("user", sent.last().why); assertFalse("녹음의 이름은 나가지 않는다", text.contains("rid-0001"))
    }

    @Test fun `시작한 때와 소리 크기`() {
        fun w(s: Snap) = Saying().of(s, 9)
        assertEquals("수업 시작 전에 켰으면 켠 때부터", 500L, w(Snap(on = true, startAt = 2_000, now = 1_000, marks = listOf(Mark(0, 500, "start")))).at)
        assertEquals(700L, w(Snap(on = true, startAt = 700, now = 1_000, marks = listOf(Mark(0, 900, "start")))).at)
        assertEquals("표시가 아직 없으면 지금", 1_000L, w(Snap(on = true, now = 1_000)).at)
        assertEquals(listOf(0, 1, 1, 3, 5, 5), listOf(0.0, 0.01, 0.2, 0.5, 0.81, 1.0).map { w(Snap(on = true, now = 1, lv = it)).lv })
        val s = Saying(); s.of(Snap(on = true, rid = "a", now = 1_000), 0); assertEquals("정해지면 바꾸지 않는다", 1_000L, s.of(Snap(on = true, rid = "a", now = 5_000), 0).at); assertEquals(6_000L, s.of(Snap(on = true, rid = "b", now = 6_000), 0).at)
    }
}
