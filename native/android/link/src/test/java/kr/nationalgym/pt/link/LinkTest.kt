package kr.nationalgym.pt.link

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * 폰과 워치를 함께 놓고 시험한다. 폰이 말할 때(Beat)와 워치가 보일 것(Watch) 사이에 늦게 닿는 길을 둔다.
 * 두 시계는 서로 다르다: 벽시계가 몇 분씩 어긋나고, 켜진 뒤로 흐른 시간도 다르다.
 */
class LinkTest {
    private val t0 = 1_766_600_000_000L
    /** 참 시간(ms). 폰과 워치의 시계는 여기에 저마다의 어긋남을 더한 것이다 */
    private var now = 0L
    private var phoneSkew = 0L; private var watchSkew = 0L
    private val phoneWall get() = t0 + now + phoneSkew
    private val watchMono get() = 7_000_000L + now
    private val watchWall get() = t0 + now + watchSkew

    private var beat = Beat(1_000)
    private var watch = Watch({ watchMono }, { watchWall })
    private var item: ByteArray? = null                      // 폰이 놓아 둔 데이터 항목
    private var linked = true
    private var late: () -> Long = { 80 }                    // 말이 가는 데 걸리는 시간
    private val way = ArrayList<Pair<Long, ByteArray>>()
    private val sent = ArrayList<Pair<Long, Word>>()
    private val felt = ArrayList<Pair<Long, Buzz>>()
    private var phone: () -> Word = { Word(0, "off") }
    private var sending = true

    private var at = 0L; private var end = 0L
    private fun rec(min: Int = 50, lv: Int = 3) { at = phoneWall; end = at + min * 60_000L; phone = { Word(0, "rec", at, end, lv = lv, t = phoneWall) } }
    private fun cut(why: String = "busy") { val c = phoneWall; val a = at; val e = end; phone = { Word(0, "cut", a, e, c, why, t = phoneWall) } }
    private fun back(gap: Long) { val b = phoneWall; val a = at; val e = end; phone = { Word(0, "rec", a, e, gap = gap, backAt = b, lv = 2, t = phoneWall) } }
    private fun off(why: String = "user") { phone = { Word(0, "off", why = why, t = phoneWall) } }

    /** ms 만큼 흘려보낸다. 폰의 녹음기는 1초마다, 워치는 말이 닿을 때와 1초마다 본다 */
    private fun go(ms: Long, seen: Boolean = true) {
        val till = now + ms
        while (now < till) {
            now += 50
            if (now % 1_000 == 0L && sending) beat.tick(phone().copy(t = phoneWall), now) { w, d ->
                sent.add(now to w); if (d == Beat.Due.CHANGED) item = w.bytes()
                if (linked) way.add(now + late() to w.bytes())
            }
            for (x in way.filter { it.first <= now }) { way.remove(x); watch.heard(Word.parse(x.second)!!); feel() }
            if (seen && now % 1_000 == 0L) { watch.tick(); feel() }
        }
    }
    private fun feel() { while (true) felt.add(now to (watch.buzz() ?: return)) }
    private fun buzz(b: Buzz) = felt.filter { it.second == b }.map { it.first }
    private fun look(dim: Boolean = false) = watch.look(dim)
    /** 화면의 23:41 이 폰이 재는 시간과 1초 안으로 맞는가. 말이 오는 데 걸린 시간만큼 늦을 수는 있어도 앞서지는 않는다 */
    private fun right(what: String, w: Watch = watch) { val a = w.look().big.split(":"); val e = (phoneWall - at) - (a[0].toLong() * 60_000 + a[1].toLong() * 1_000); assertTrue("$what: ${w.look().big}, ${e}ms 늦음", e in 0..1_200) }
    private fun face() = watch.look().face

    @Test fun `켜서 끊기고 이어지고 끝날 때까지`() {
        assertEquals(Face.NONE, face()); rec(50); go(1_200)
        assertEquals(Face.REC, face()); go(23 * 60_000L + 40_500)
        look().let { assertEquals("23:41", it.big); assertEquals("26분 남음", it.small); assertEquals(0.4737f, it.turn, 0.001f); assertEquals(3, it.bars) }
        look(true).let { assertEquals("23분", it.big); assertEquals("26분 남음", it.small) }
        cut(); val c = now; go(1_200); assertEquals(Face.CUT, face()); assertEquals("1초째", look().mid); assertTrue("3초가 되기 전에는 떨리지 않는다", felt.isEmpty())
        go(71_500); look().let { assertEquals("녹음 멈춤", it.big); assertEquals("1분 12초째", it.mid); assertEquals("폰에서 앱을 여세요", it.small) }
        assertEquals("1분째", look(true).mid); assertEquals("3초와 62초", listOf(3L, 62L), buzz(Buzz.CUT).map { (it - c) / 1_000 })
        back(72_600); go(1_100); look().let { assertEquals(Face.BACK, it.face); assertEquals("다시 녹음 중", it.big); assertEquals("1분 12초 빠짐", it.mid) }
        assertEquals(1, buzz(Buzz.BACK).size); assertEquals("어두운 화면에는 8초짜리를 보이지 않는다", Face.REC, look(true).face)
        go(8_500); assertEquals(Face.REC, face())
        go(end - phoneWall - 5 * 60_000L + 1_000); look().let { assertEquals(Face.END, it.face); assertEquals("5분 남음", it.big); assertTrue(it.mid, it.mid.startsWith("녹음 45:0")) }
        assertEquals("녹음 45분", look(true).mid); assertEquals(1, buzz(Buzz.END).size); go(180_000); assertEquals("한 번만", 1, buzz(Buzz.END).size); assertEquals("2분 남음", look().big)
        go(120_000); assertEquals("끝날 시간", look().big); go(180_000); assertEquals("3분 지남", look().big); assertEquals(1f, look().turn)
        off(); go(1_200); assertEquals(Face.NONE, face()); assertFalse(watch.on()); assertEquals(0, watch.next()); assertEquals(listOf(Buzz.CUT, Buzz.CUT, Buzz.BACK, Buzz.END), felt.map { it.second })
    }

    @Test fun `그대로면 15초마다, 바뀌면 바로 말한다`() {
        rec(); go(61_000); assertEquals(listOf(1L, 16, 31, 46, 61), sent.map { it.first / 1_000 }); assertTrue("차례는 커지기만 한다", sent.map { it.second.n }.zipWithNext().all { it.first < it.second })
        go(4_000); cut(); go(1_000); assertEquals(66, sent.last().first / 1_000); assertEquals("cut", sent.last().second.s)
        go(200_000); val l = sent.map { it.first / 1_000 - 66 }.filter { it >= 0 }; assertTrue("끊긴 동안: 3초 · 62초 · 182초에 한 번 더 $l", l.containsAll(listOf(0L, 3, 62, 182)) && l.zipWithNext().all { it.second - it.first <= 15 } && l.size == 15)
        off(); go(60_000); assertEquals("꺼짐은 한 번", 1, sent.count { it.second.s == "off" }); beat = Beat(1); sent.clear(); go(60_000); assertTrue("켠 적이 없으면 말하지 않는다", sent.isEmpty())
    }

    @Test fun `막 켰을 때 막대가 15초 동안 비어 있지 않다`() {
        rec(lv = 0); go(1_000); val a = at; val e = end; phone = { Word(0, "rec", a, e, lv = 3, t = phoneWall) }; go(40_000)
        assertEquals("첫 말에 소리 크기가 없으면 2초 뒤에 한 번 더", listOf(1L to 0, 3L to 3, 18L to 3, 33L to 3), sent.map { it.first / 1_000 to it.second.lv })
        phone = { Word(0, "rec", a, e, lv = 3, dead = true, t = phoneWall) }; sent.clear(); go(40_000); assertEquals("소리가 없다고 정해진 동안에는 자주 말하지 않는다", 3, sent.size)
    }

    @Test fun `소리 크기는 말과 말 사이의 가장 큰 것이다`() {
        var i = 0; at = phoneWall; end = at + 3_000_000; phone = { Word(0, "rec", at, end, lv = if (i++ % 7 == 3) 4 else 0, t = phoneWall) }
        go(40_000); assertEquals(4, sent.last().second.lv); assertEquals(4, look().bars)
        val a = at; val e = end; phone = { Word(0, "rec", a, e, lv = 4, dead = true, t = phoneWall) }; go(2_000); assertEquals(0, look().bars); assertTrue(look().dead); assertTrue(look().say.contains("소리가 들어오지 않습니다"))
    }

    @Test fun `45초 소식이 없으면 녹음 중이라고 하지 않는다`() {
        rec(); go(100_100); linked = false; val m = sent.last { it.first <= now }.first
        go(m + 44_000 - now); assertEquals(Face.REC, face()); go(2_000); assertEquals(Face.LOST, face()); assertEquals("1분째 소식 없음", look().small); assertEquals("폰을 확인하세요", look().mid)
        assertEquals(1, buzz(Buzz.LOST).size); go(5 * 60_000L); assertEquals("5분째 소식 없음", look().small); assertEquals("한 번만", 1, buzz(Buzz.LOST).size)
        linked = true; go(16_000); assertEquals(Face.REC, face()); right("소식이 다시 온 뒤"); assertEquals("소식이 다시 온 것으로는 떨리지 않는다", 1, felt.size)
        cut(); go(5_000); linked = false; go(60_000); assertEquals("끊긴 뒤에 소식이 없어도", Face.LOST, face()); assertEquals(2, buzz(Buzz.LOST).size)
    }

    @Test fun `화면이 꺼져 있어도 알람이 소식 없음을 알아낸다`() {
        rec(); go(30_100, seen = false); assertEquals("다음 알람은 마지막 말에서 45초 뒤", 45_000.0, (watch.next() - 7_000_000L - sent.last().first).toDouble(), 150.0)
        linked = false; val at = watch.next(); go(at - watchMono - 100, seen = false); assertEquals(Face.REC, watch.tick()); go(200, seen = false); assertEquals(Face.LOST, watch.tick()); assertEquals(Buzz.LOST, watch.buzz()); assertNull(watch.buzz())
    }

    @Test fun `소식이 오래 없으면 스스로 끝낸다`() {
        rec(50); go(40 * 60_000L); linked = false; go(20 * 60_000L); assertEquals("끝날 때가 지났어도 20분은 기다린다", Face.LOST, face()); go(11 * 60_000L); assertEquals(Face.NONE, face())
    }

    @Test fun `두 시계가 몇 분씩 달라도 같은 시간을 보인다`() {
        for (d in listOf(0L, 190_000, -190_000, 86_400_000, -86_400_000)) {
            watch = Watch({ watchMono }, { watchWall }); beat = Beat(phoneWall); watchSkew = d; rec(50); go(10 * 60_000L)
            right("$d"); cut(); go(33_500); assertEquals("$d", "33초째", look().mid); back(33_000); go(1_000); assertEquals("$d", Face.BACK, face()); off(); go(1_100)
        }
    }

    @Test fun `늦게 닿는 말이 섞여도 시간이 흔들리지 않는다`() {
        val l = longArrayOf(80, 4_000, 300, 9_000, 1_500, 60); var i = 0; late = { l[i++ % l.size] }
        rec(50); go(70_000); repeat(60) { go(1_000); right("$it") }
    }

    @Test fun `도중에 폰의 시계를 맞춰도 1분 안에 따라간다`() {
        rec(50); go(5 * 60_000L); phoneSkew = 600_000; go(16_000); right("앞으로 돌리면 바로")
        phoneSkew = -30_000; go(61_000); right("뒤로 돌리면 네 번 안에")
    }

    @Test fun `앞 수업 뒤에 폰의 시계를 고쳤어도 새 녹음의 시간은 처음부터 맞다`() {
        phoneSkew = 189_000; rec(50); go(60_000); off(); go(1_100); phoneSkew = 0; go(10 * 60_000L); rec(50); go(1_100); assertEquals(Face.REC, face()); right("첫 말부터")
    }

    @Test fun `나중에 연 워치 앱은 놓아 둔 상태를 바로 보이고, 폰이 답하지 않으면 확인 안 됨`() {
        rec(50); go(12 * 60_000L); val w = Watch({ watchMono }, { watchWall }); w.open(); assertTrue(w.kept(Word.parse(item)!!, false)); assertEquals("12분 앞에 놓아 둔 것이어도", "12:00", w.look().big)
        watchSkew = -20 * 60_000L; val back = Watch({ watchMono }, { watchWall }); back.open(); back.kept(Word.parse(item)!!, false); assertEquals("워치 시계가 폰보다 늦으면 적은 때부터라도", "0:01", back.look().big); watchSkew = 0
        go(44_000); assertEquals(Face.REC, w.tick()); go(2_000); assertEquals(Face.LOST, w.tick()); assertEquals("마지막 소식은 놓아 둔 때다", "12분째 소식 없음", w.look().small)
        val x = beat.again(phoneWall)!!; assertTrue(w.heard(x)); assertEquals(Face.REC, w.tick()); right("물어서 들은 뒤", w)
    }

    @Test fun `폰의 말이 되살린 워치 앱은 묵은 상태를 먼저 읽어도 소식이 끊겼다고 떨리지 않는다`() {
        rec(50); go(12 * 60_000L); val x = Word.parse(item)!!; val w = Watch({ watchMono }, { watchWall }); w.kept(x, false); assertEquals("12분 앞의 것이지만 말이 곧 닿을 수 있다", Face.REC, w.tick()); assertNull(w.buzz())
        assertEquals("말이 닿지 않으면 45초 뒤에 안다", watchMono + 45_000, w.next()); now += 150; assertTrue(w.heard(beat.again(phoneWall)!!)); assertEquals(Face.REC, w.tick()); assertNull(w.buzz()); assertEquals(watchMono + 45_000, w.next())
        val v = Watch({ watchMono }, { watchWall }); v.kept(x, false); now += 44_900; assertEquals(Face.REC, v.tick()); now += 100; assertEquals(Face.LOST, v.tick()); assertEquals(Buzz.LOST, v.buzz()); assertNull(v.buzz())
    }

    @Test fun `알람이 되살린 워치 앱은 45초를 더 기다리지 않는다`() {
        rec(50); go(12 * 60_000L); val x = Word.parse(item)!!
        for (first in listOf(true, false)) {                  // 놓아 둔 것을 읽는 일과 알람은 어느 쪽이 먼저일지 모른다
            val w = Watch({ watchMono }, { watchWall }); if (first) w.kept(x, false); assertTrue(w.late(watchMono, 3_000)); if (!first) w.kept(x, false)
            assertEquals("폰이 답할 때까지만", Face.REC, w.tick()); now += 3_000; assertEquals(Face.LOST, w.tick()); assertEquals(Buzz.LOST, w.buzz()); assertNull(w.buzz())
        }
        go(1_100); assertFalse("그 사이에 말이 와 있으면 끊긴 것이 아니다", watch.late(watchMono, 3_000)); assertEquals(Face.REC, face())
    }

    @Test fun `화면이 꺼져 있어도 45초에 맞춰 안다`() {
        // 안드로이드 12부터는 정확하지 않은 알람을 기다리는 시간의 4분의 3까지 늦춰 그 끝에 울린다. 그 앞의 판은 제때 울린다. 다른 일로 깨어 있으면 그 사이 아무 때나 울린다.
        // 알람을 거는 데 걸린 시간만큼 그 끝이 몇 ms 당겨지기도 한다. 5초보다 가까운 알람은 시스템이 5초 뒤로 미룬다
        for ((name, at) in listOf<Pair<String, (Long, Long) -> Long>>("늘 끝에" to { _, b -> b }, "늘 제때" to { a, _ -> a }, "그 사이에" to { a, b -> (a + b) / 2 }, "처음만 일찍, 그 뒤로는 끝에" to { a, b -> if (b - a > 12_000) a else b },
            "끝보다 8ms 일찍" to { a, b -> maxOf(a, b - 8) }, "끝보다 4초 일찍" to { a, b -> maxOf(a, b - 4_000) })) {
            now = 0; way.clear(); beat = Beat(1_000); val w = Watch({ watchMono }, { watchWall }); watch = w; linked = true; rec(50); go(10 * 60_000L); val news = w.news(); linked = false; sending = false; var n = 0
            while (true) {
                val due = w.next(); val r = Watch.ring(watchMono, due).coerceAtLeast(watchMono + 5_000); val d = r - watchMono; now += at(r, if (d < 10_000) r else r + d * 3 / 4) - watchMono; n++
                assertEquals("$name $n", Face.REC, w.look().face.takeIf { watchMono < due } ?: Face.REC); if (w.late(due, 3_000)) { now += 3_000; assertEquals(Face.LOST, w.tick()); break }
            }
            assertTrue("$name: 소식에서 ${watchMono - news}ms 뒤, $n 번 깨어남", watchMono - news in 45_000..50_000 && n <= 4); sending = true
        }
    }

    @Test fun `알람이 일찍 울려 되살린 워치 앱도 45초가 되기 전에는 끊겼다고 하지 않는다`() {
        rec(50); go(12 * 60_000L); val x = Word.parse(item)!!; val due = watchMono + 45_000; now += 26_000; val w = Watch({ watchMono }, { watchWall }); assertTrue("되살아났으면 폰에 묻는다", w.late(due, 3_000)); w.kept(x, false)
        now += 3_000; assertEquals(Face.REC, w.tick()); assertEquals("남은 만큼 다시 건다", due, w.next()); now += 16_000; assertTrue(w.late(due, 3_000)); assertEquals(Face.REC, w.tick()); now += 3_000; assertEquals(Face.LOST, w.tick()); assertEquals(Buzz.LOST, w.buzz())
    }

    @Test fun `워치 앱이 도중에 꺼졌다 켜져도 같은 일로 두 번 떨리지 않고 화면도 다시 열지 않는다`() {
        fun again(boot: Int = 7) = Watch({ watchMono }, { watchWall }).also { it.remember(watch.memory(7), boot) }
        rec(50); go(1_100); assertTrue("처음에는 화면을 연다", watch.began()); assertFalse(watch.began()); go(10_000); cut(); go(70_000); assertEquals(2, buzz(Buzz.CUT).size)
        watch = again(); go(15_100); assertEquals(Face.CUT, face()); assertFalse(watch.began()); assertEquals("다시 떨리지 않는다", 2, buzz(Buzz.CUT).size); go(110_000); assertEquals("다음 때에는 떨린다", 3, buzz(Buzz.CUT).size)
        watch = again(); back(195_000); go(1_100); assertEquals("멈췄다고 떨린 적이 있으므로 이어짐도 알린다", 1, buzz(Buzz.BACK).size)
        go(100_000); linked = false; go(60_000); assertEquals(1, buzz(Buzz.LOST).size); val m = now
        watch = again().also { it.open(); it.kept(Word.parse(item)!!, false) }; assertEquals("끊긴 줄 알고 있었으면 다시 열어도 '녹음 중'이라고 하지 않는다", Face.LOST, face()); assertEquals("1분째 소식 없음", look().small); go(120_000); assertEquals(1, buzz(Buzz.LOST).size)
        val w = again(8); w.open(); w.kept(Word.parse(item)!!, false); assertEquals("워치를 껐다 켰으면 흐른 시간이 새로 시작되므로 45초를 기다려 본다", Face.REC, w.look().face); assertTrue(m > 0)
        linked = true; go(16_000); assertEquals(Face.REC, face()); watch = again().also { it.open(); it.kept(Word.parse(item)!!, false) }; assertEquals("소식이 돌아온 뒤에는 기다려 본다", Face.REC, face())
        off(); go(1_100); assertEquals(Face.NONE, face()); go(5_000); rec(50); go(1_100); assertTrue("다음 녹음에는 다시 연다", watch.began()); for (x in listOf(null, "", "1,2", "a,b,c,d,e,f")) again().remember(x, 1)
    }

    @Test fun `다시 그릴 때까지 쉬는 시간`() {
        assertEquals(0, watch.wait()); rec(50); go(1_100); val a = watch.look().big; val n = watch.wait(); assertTrue("$n", n in 1..1_000); now += n - 1; assertEquals(a, watch.look().big); now += 1; assertEquals(Watch.clock((phoneWall - at) / 1_000 * 1_000), "0:0" + (a.last().digitToInt() + 1)); assertEquals("0:0" + (a.last().digitToInt() + 1), watch.look().big)
        linked = false; go(80_000); assertEquals(Face.LOST, face()); assertTrue(watch.wait() in 1..60_000)
    }

    @Test fun `어제의 상태는 보이지 않는다`() {
        rec(50); go(60_000); sending = false; go(3 * 3_600_000L); val w = Watch({ watchMono }, { watchWall }); w.open(); w.kept(Word.parse(item)!!, false); assertEquals(Face.NONE, w.look().face); assertEquals(0, w.next()); assertNull(w.buzz())
    }

    @Test fun `차례가 뒤바뀐 말은 버리고, 녹음기가 새로 켜지면 받아들인다`() {
        rec(); go(1_100); val a = sent.last().second; cut(); go(1_100); assertFalse("앞서 보낸 것", watch.heard(a)); assertEquals(Face.CUT, face()); assertFalse(watch.kept(a, true))
        beat = Beat(a.n - 5_000_000); go(15_100); assertEquals("차례가 크게 뒤로 가도", Face.CUT, face()); val n = sent.last().second.n; assertTrue(n < a.n); off("err"); go(1_100); assertEquals(Face.NONE, face())
    }

    @Test fun `통화 때문에 멈춘 것을 따로 안다`() {
        rec(); go(60_000); assertFalse(watch.calling()); cut("call"); go(4_000); assertTrue(watch.calling())
        back(4_000); go(1_100); assertFalse(watch.calling()); cut("busy"); go(4_000); assertFalse(watch.calling())
    }

    @Test fun `잠깐 끊긴 것과 늦게 안 것`() {
        rec(); go(10_000); cut(); go(2_000); back(2_000); go(1_100); assertEquals(Face.BACK, face()); assertTrue("3초 안에 이어지면 떨리지 않는다", felt.isEmpty()); go(10_000)
        back(300); go(1_100); assertEquals("마이크를 바꿔 잡은 것은 보이지 않는다", Face.REC, face())
        linked = false; go(1_000); cut(); go(100_000); linked = true; felt.clear(); go(16_000); assertEquals("늦게 알았으면 밀린 것까지 한 번", listOf(Buzz.CUT), felt.map { it.second }); go(90_000); assertEquals(2, felt.size)
    }

    @Test fun `이어지자마자 끄고 새로 켜면 앞 수업의 빠진 시간을 보이지 않는다`() {
        rec(); go(20_000); cut(); go(9_000); back(9_000); go(1_100); assertEquals(Face.BACK, face()); off(); go(1_100); assertEquals(Face.NONE, face()); rec(); go(1_100); assertEquals(Face.REC, face()); assertEquals("0:01", look().big)
    }

    @Test fun `끝나기 4분 앞에서야 켜면 새삼 떨리지 않고, 연장하면 다시 떨린다`() {
        rec(4); go(20_000); assertEquals(Face.END, face()); assertTrue(felt.isEmpty()); end += 10 * 60_000L; rec(9); go(4 * 60_000L + 2_000); assertEquals(1, buzz(Buzz.END).size)
    }

    @Test fun `글로 적었다가 읽어도 그대로이고, 이상한 글은 버린다`() {
        val w = Word(9, "cut", 1, 2, 3, "busy", 4, 5, 3, true, 6); assertEquals(w, Word.parse(w.bytes())); assertTrue(String(w.bytes()).contains("\"v\":1"))
        for (b in listOf("", "{", "[]", "{}", "{\"s\":\"x\"}", "글", "{\"s\":\"rec\"" + " ".repeat(5_000) + "}")) assertNull(b, Word.parse(b.toByteArray())); assertNull(Word.parse(null))
        assertEquals("모르는 이름이 더 있거나 빠져 있어도", Word(3, "rec"), Word.parse("{\"v\":2,\"n\":3,\"s\":\"rec\",\"new\":[1]}".toByteArray())); assertEquals(5, Word.parse("{\"s\":\"rec\",\"lv\":99}".toByteArray())!!.lv)
    }

    @Test fun `글`() {
        assertEquals("0:00", Watch.clock(0)); assertEquals("75:09", Watch.clock(4_509_900)); assertEquals("26분 남음", Watch.rest(1_579_000)); assertEquals("1분 남음", Watch.rest(100)); assertEquals("5분 남음", Watch.rest(300_000)); assertEquals("끝날 시간", Watch.rest(0)); assertEquals("1분 지남", Watch.rest(-60_000))
        assertEquals("12초째", Watch.age(12_999, false)); assertEquals("방금 멈춤", Watch.age(59_000, true)); assertEquals("62분 3초째", Watch.age(3_723_000, false)); val w = Watch({ 0 }, { 0 }); w.heard(Word(1, "rec", 0, 0, t = 0)); assertEquals("끝날 때를 모르면", "", w.look().small); assertEquals(0f, w.look().turn)
    }
}
