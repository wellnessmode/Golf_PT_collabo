package kr.nationalgym.pt

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

/** 어느 마이크로 녹음할지: 꽂혀 있는데 듣지 못하는 마이크에 매달리지 않는다 */
class MicPickTest {
    private val phone = MicItem("phone", "폰 내장 마이크", false, 1)
    private fun usb(key: Int) = MicItem("usb:R", "USB 마이크", true, key)
    private val wired = MicItem("wired", "유선 마이크", true, 7)
    private val p = MicPick()

    @Test fun `바깥 마이크가 먼저이고, 고른 것이 있으면 그것을 쓴다`() {
        assertEquals("usb:R", p.pick(listOf(usb(5), wired, phone), "").id)
        assertEquals("phone", p.pick(listOf(usb(5), wired, phone), "phone").id)
        assertEquals("고른 것이 빠져 있으면 있는 것으로", "phone", p.pick(listOf(phone), "usb:R").id)
    }

    @Test fun `켜지지 않는 바깥 마이크는 세 번 만에 넘어가고, 뺐다 꽂으면 다시 써 본다`() {
        val tried = ArrayList<Int>(); var waited = 0L
        fun open(all: List<MicItem>, want: String = "") = p.open({ all }, want, { waited += it }) { tried.add(it.key); if (it.id == "usb:R") throw SourceError("busy", "") else it.id }
        assertEquals("phone", open(listOf(usb(5), phone))); assertEquals(listOf(5, 5, 5, 1), tried); assertEquals(750L, waited)
        tried.clear(); assertEquals("골라 두었어도 매달리지 않는다", "phone", open(listOf(usb(5), phone), "usb:R")); assertEquals(listOf(1), tried)
        tried.clear(); assertEquals("다른 바깥 마이크가 있으면 그것", "wired", open(listOf(usb(6), wired, phone))); assertEquals(listOf(6, 6, 6, 7), tried)
        tried.clear(); assertEquals("phone", open(listOf(usb(8), phone))); assertEquals("다시 꽂은 것(새 번호)은 써 본다", 8, tried[0])
    }

    @Test fun `통화나 허용 때문에 켜지지 않는 것은 마이크 탓이 아니다`() {
        for (why in listOf("call", "perm")) repeat(5) { assertEquals(why, assertThrows(SourceError::class.java) { p.open({ listOf(usb(5), phone) }, "", { }) { throw SourceError(why, "") } }.why) }
        assertEquals("usb:R", p.pick(listOf(usb(5), phone), "").id)
        assertEquals("폰 마이크가 켜지지 않으면 그대로 알린다", "err", assertThrows(SourceError::class.java) { p.open({ listOf(phone) }, "", { }) { throw SourceError("err", "") } }.why)
    }

    @Test fun `폰 마이크까지 켜지지 않으면 바깥 마이크 탓으로 돌리지 않는다`() {
        val all = listOf(usb(5), phone); var down = true; val tried = ArrayList<Int>()
        fun open() = p.open({ all }, "", { }) { tried.add(it.key); if (down) throw SourceError("busy", "") else it.id }
        assertEquals("busy", assertThrows(SourceError::class.java) { open() }.why); assertEquals(listOf(5, 5, 5, 1), tried)
        down = false; assertEquals("usb:R", open())
    }

    @Test fun `줄이 헐거워 켤 때마다 새로 꽂힌 것이 되어도 붙들리지 않는다`() {
        var n = 100; var waited = 0L
        assertEquals("phone", p.open({ listOf(usb(n++), phone) }, "", { waited += it }) { if (it.ext) throw SourceError("err", "") else it.id }); assertEquals(1_000L, waited)
    }

    @Test fun `켜져 있는데 아무것도 주지 않으면 바로 넘어가고, 잘 되던 것은 한두 번 끊겨도 계속 쓴다`() {
        p.failed(usb(5)); p.failed(usb(5)); assertEquals("usb:R", p.pick(listOf(usb(5), phone), "").id)
        p.works(usb(5)); p.failed(usb(5)); p.failed(usb(5)); assertEquals("usb:R", p.pick(listOf(usb(5), phone), "").id)
        p.failed(usb(6), true); assertEquals("phone", p.pick(listOf(usb(6), phone), "").id)
        p.failed(phone, true); assertEquals("폰 마이크는 건너뛰지 않는다", "phone", p.pick(listOf(phone), "").id)
        p.forget(); assertEquals("사람이 다시 켜거나 고르면 다시 써 본다", "usb:R", p.pick(listOf(usb(6), phone), "").id)
    }
}
