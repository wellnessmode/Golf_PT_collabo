package kr.nationalgym.pt

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class AlertsTest {
    private val log = ArrayList<String>()
    private var m = 0L
    private val a = Alerts({ k, n, _ -> log.add("${m / 1000}s $k$n") }, { k -> log.add("${m / 1000}s -$k") })
    private val w0 = 1_800_000_000_000L
    private fun s(on: Boolean = true, cut: String = "", end: String = "", endAt: Long = 0, dead: Boolean = false) = Snap(on = on, rid = "a", cut = cut, end = end, endAt = endAt, dead = dead, now = w0 + m)
    private fun go(sec: Int, visible: Boolean = false, f: () -> Snap) { repeat(sec * 2) { m += 500; a.tick(f(), m, visible) } }

    @Test fun `끊김은 3초, 1분, 3분에 모두 세 번`() {
        go(10) { s() }; go(600) { s(cut = "call") }; go(5) { s() }
        assertEquals(listOf("13s cut1", "75s cut2", "195s cut3", "610s -cut"), log)
    }

    @Test fun `잠깐 끊긴 것은 알리지 않는다`() { go(5) { s() }; go(2) { s(cut = "route") }; go(60) { s() }; assertTrue(log.isEmpty()) }

    @Test fun `화면에 보이는 동안에는 내지 않고 나가면 곧 알린다`() {
        go(1, true) { s() }; go(50, true) { s(cut = "busy") }; assertTrue(log.isEmpty())
        go(300) { s(cut = "busy") }
        assertEquals("앱을 나온 뒤 곧 한 번, 그 뒤로 1분과 3분 뒤", listOf("51s cut1", "113s cut2", "233s cut3"), log)
    }

    @Test fun `다시 알리는 사이는 언제나 1분이 넘는다`() {
        // 앱을 열었다 닫았다 해도(폰이 약하게 울리는 때를 피한다)
        val at = ArrayList<Long>(); val b = Alerts({ _, _, _ -> at.add(m) }, { })
        repeat(1200) { i -> m += 500; b.tick(s(cut = "busy"), m, i % 40 < 13) }
        assertEquals(3, at.size); for (i in 1 until at.size) assertTrue(at[i] - at[i - 1] > 60_000)
    }

    @Test fun `앱을 열면 지운다`() { go(1) { s() }; go(5) { s(cut = "call") }; go(1, true) { s(cut = "call") }; assertEquals(listOf("4s cut1", "6s -cut"), log) }

    @Test fun `다시 끊기면 처음부터 센다`() { go(1) { s() }; go(5) { s(cut = "call") }; go(5) { s() }; go(5) { s(cut = "busy") }; assertEquals(3, log.size); assertTrue(log[2].endsWith("cut1")) }

    @Test fun `소리 없음은 한 번만, 소리가 나면 지운다`() { go(1) { s() }; go(100) { s(dead = true) }; go(2) { s() }; go(3) { s(dead = true) }; assertEquals(listOf("1s dead1", "101s -dead", "103s dead1"), log) }

    @Test fun `끝날 시각은 한 번만, 연장하면 다시`() {
        val e1 = w0 + 10_000; val e2 = w0 + 60_000
        go(30) { s(endAt = e1) }; go(60) { s(endAt = e2) }
        assertEquals(listOf("10s end1", "30s -end", "60s end1"), log)
    }

    @Test fun `이미 끝날 시각이 지난 수업을 켜면 새삼 알리지 않는다`() { m = 20_000; go(30) { s(endAt = w0 + 10_000) }; assertTrue(log.isEmpty()) }
    @Test fun `화면을 보고 있을 때 끝났으면 나가도 알리지 않는다`() { go(20, true) { s(endAt = w0 + 10_000) }; go(20) { s(endAt = w0 + 10_000) }; assertTrue(log.isEmpty()) }

    @Test fun `스스로 껐을 때 알린다`() {
        go(1) { s() }; go(5) { s(cut = "call") }; go(3) { s(on = false, end = "until") }
        assertEquals(listOf("4s cut1", "6s -cut", "6s until1"), log)
        go(1, true) { s(on = false, end = "until") }; assertEquals("9s -until", log.last())
    }

    @Test fun `사용자가 끄면 조용하다`() { go(5) { s() }; go(5) { s(on = false, end = "user") }; assertTrue(log.isEmpty()) }
}
